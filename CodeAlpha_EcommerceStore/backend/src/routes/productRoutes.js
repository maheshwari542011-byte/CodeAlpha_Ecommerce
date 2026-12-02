const express = require('express');
const { getDb, withTransaction } = require('../db/connection');
const { requireAuth } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');
const { requireNonEmptyString, requirePositiveInt, asyncHandler } = require('../middleware/validate');
const { serializeProduct } = require('../services/pricingService');
const { parseIntentQuery, scoreAndExplainProduct } = require('../services/intentSearchService');

const router = express.Router();

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const {
      q = '',
      category = '',
      minPrice,
      maxPrice,
      minRating,
      inStock,
      sort = 'relevance'
    } = req.query;

    const rows = db.prepare('SELECT * FROM products ORDER BY id ASC').all();
    let products = rows.map(serializeProduct);

    const categories = Array.from(new Set(products.map((p) => p.category))).sort();

    if (category && category.toLowerCase() !== 'all') {
      products = products.filter((p) => p.category.toLowerCase() === String(category).toLowerCase());
    }

    const explicitFilters = {
      minPrice: minPrice !== undefined && minPrice !== '' ? Number(minPrice) : null,
      maxPrice: maxPrice !== undefined && maxPrice !== '' ? Number(maxPrice) : null,
      minRating: minRating !== undefined && minRating !== '' ? Number(minRating) : null,
      inStock: inStock === 'true' || inStock === '1'
    };

    const intent = parseIntentQuery(String(q || ''));
    let results;

    if (intent.hasIntent) {
      results = products
        .map((product) => scoreAndExplainProduct(product, intent, explicitFilters))
        .filter(Boolean)
        .map((entry) => ({
          ...entry.product,
          matchScore: entry.score,
          matchReasons: entry.matchReasons
        }));
    } else {
      results = products
        .filter((p) => {
          if (explicitFilters.minPrice !== null && p.price < explicitFilters.minPrice) return false;
          if (explicitFilters.maxPrice !== null && p.price > explicitFilters.maxPrice) return false;
          if (explicitFilters.minRating !== null && p.ratingAvg < explicitFilters.minRating) return false;
          if (explicitFilters.inStock && p.stock <= 0) return false;
          return true;
        })
        .map((p) => ({
          ...p,
          matchScore: 0,
          matchReasons: []
        }));
    }

    switch (sort) {
      case 'price_asc':
        results.sort((a, b) => a.price - b.price);
        break;
      case 'price_desc':
        results.sort((a, b) => b.price - a.price);
        break;
      case 'rating':
        results.sort((a, b) => b.ratingAvg - a.ratingAvg || b.reviewCount - a.reviewCount);
        break;
      case 'newest':
        results.sort((a, b) => b.id - a.id);
        break;
      case 'relevance':
      default:
        if (intent.hasIntent) {
          results.sort((a, b) => b.matchScore - a.matchScore || b.ratingAvg - a.ratingAvg);
        } else {
          results.sort((a, b) => b.ratingAvg - a.ratingAvg || a.id - b.id);
        }
        break;
    }

    res.json({
      success: true,
      data: {
        products: results,
        categories,
        total: results.length,
        intent
      }
    });
  })
);

router.get(
  '/compare',
  asyncHandler(async (req, res) => {
    const idsParam = String(req.query.ids || '');
    const ids = idsParam
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0)
      .slice(0, 3);

    if (ids.length === 0) {
      return res.json({ success: true, data: { products: [], specKeys: [] } });
    }

    const db = getDb();
    const placeholders = ids.map(() => '?').join(', ');
    const rows = db.prepare(`SELECT * FROM products WHERE id IN (${placeholders})`).all(...ids);
    const products = ids
      .map((id) => rows.find((r) => r.id === id))
      .filter(Boolean)
      .map(serializeProduct);

    const specKeys = Array.from(
      new Set(products.flatMap((p) => Object.keys(p.specs || {})))
    );

    res.json({ success: true, data: { products, specKeys } });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = requirePositiveInt(req.params.id, 'Product ID');
    const db = getDb();
    const row = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    if (!row) {
      throw new AppError('Product not found.', 404);
    }

    const reviews = db
      .prepare('SELECT id, product_id, user_id, author_name, rating, title, comment, created_at FROM reviews WHERE product_id = ? ORDER BY created_at DESC, id DESC')
      .all(id);

    res.json({
      success: true,
      data: {
        product: serializeProduct(row),
        reviews
      }
    });
  })
);

router.post(
  '/:id/reviews',
  requireAuth,
  asyncHandler(async (req, res) => {
    const productId = requirePositiveInt(req.params.id, 'Product ID');
    const rating = requirePositiveInt(req.body.rating, 'Rating', 5);
    const title = requireNonEmptyString(req.body.title, 'Review title', 3, 120);
    const comment = requireNonEmptyString(req.body.comment, 'Review comment', 5, 1000);

    const result = withTransaction((db) => {
      const product = db.prepare('SELECT id FROM products WHERE id = ?').get(productId);
      if (!product) {
        throw new AppError('Product not found.', 404);
      }

      const existing = db
        .prepare('SELECT id FROM reviews WHERE product_id = ? AND user_id = ?')
        .get(productId, req.user.id);

      if (existing) {
        db.prepare(
          'UPDATE reviews SET rating = ?, title = ?, comment = ?, author_name = ?, created_at = datetime(\'now\') WHERE id = ?'
        ).run(rating, title, comment, req.user.name, existing.id);
      } else {
        db.prepare(
          'INSERT INTO reviews (product_id, user_id, author_name, rating, title, comment) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(productId, req.user.id, req.user.name, rating, title, comment);
      }

      const stats = db
        .prepare('SELECT COUNT(*) AS cnt, AVG(rating) AS avg_rating FROM reviews WHERE product_id = ?')
        .get(productId);

      const ratingAvg = Math.round(Number(stats.avg_rating || 0) * 10) / 10;
      const reviewCount = Number(stats.cnt || 0);

      db.prepare('UPDATE products SET rating_avg = ?, review_count = ?, updated_at = datetime(\'now\') WHERE id = ?')
        .run(ratingAvg, reviewCount, productId);

      const updatedProduct = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
      const reviews = db
        .prepare('SELECT id, product_id, user_id, author_name, rating, title, comment, created_at FROM reviews WHERE product_id = ? ORDER BY created_at DESC, id DESC')
        .all(productId);

      return {
        product: serializeProduct(updatedProduct),
        reviews
      };
    });

    res.status(201).json({ success: true, data: result });
  })
);

module.exports = router;
