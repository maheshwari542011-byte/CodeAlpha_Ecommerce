const express = require('express');
const { getDb, withTransaction } = require('../db/connection');
const { requireAuth } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');
const { requirePositiveInt, asyncHandler } = require('../middleware/validate');
const { serializeProduct } = require('../services/pricingService');

const router = express.Router();

function loadWishlist(db, userId) {
  const rows = db
    .prepare(
      `SELECT p.*
       FROM wishlist_items wi
       JOIN products p ON p.id = wi.product_id
       WHERE wi.user_id = ?
       ORDER BY wi.created_at DESC, wi.id DESC`
    )
    .all(userId);
  return rows.map(serializeProduct);
}

router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const db = getDb();
    res.json({ success: true, data: { items: loadWishlist(db, req.user.id) } });
  })
);

router.post(
  '/:productId/toggle',
  asyncHandler(async (req, res) => {
    const productId = requirePositiveInt(req.params.productId, 'Product ID');
    const db = getDb();
    const product = db.prepare('SELECT id FROM products WHERE id = ?').get(productId);
    if (!product) {
      throw new AppError('Product not found.', 404);
    }

    const existing = db
      .prepare('SELECT id FROM wishlist_items WHERE user_id = ? AND product_id = ?')
      .get(req.user.id, productId);

    let saved;
    if (existing) {
      db.prepare('DELETE FROM wishlist_items WHERE id = ?').run(existing.id);
      saved = false;
    } else {
      db.prepare('INSERT INTO wishlist_items (user_id, product_id) VALUES (?, ?)').run(
        req.user.id,
        productId
      );
      saved = true;
    }

    res.json({
      success: true,
      data: { saved, items: loadWishlist(db, req.user.id) }
    });
  })
);

router.post(
  '/:productId/move-to-cart',
  asyncHandler(async (req, res) => {
    const productId = requirePositiveInt(req.params.productId, 'Product ID');

    const items = withTransaction((db) => {
      const product = db.prepare('SELECT id, stock, name FROM products WHERE id = ?').get(productId);
      if (!product) {
        throw new AppError('Product not found.', 404);
      }
      if (product.stock < 1) {
        throw new AppError(`${product.name} is currently out of stock.`, 400);
      }

      const activeCartItem = db
        .prepare("SELECT id, quantity FROM cart_items WHERE user_id = ? AND product_id = ? AND status = 'active'")
        .get(req.user.id, productId);

      if (activeCartItem) {
        const nextQty = Math.min(product.stock, activeCartItem.quantity + 1);
        db.prepare("UPDATE cart_items SET quantity = ?, updated_at = datetime('now') WHERE id = ?").run(
          nextQty,
          activeCartItem.id
        );
      } else {
        db.prepare(
          "INSERT INTO cart_items (user_id, product_id, quantity, status) VALUES (?, ?, 1, 'active')"
        ).run(req.user.id, productId);
      }

      db.prepare('DELETE FROM wishlist_items WHERE user_id = ? AND product_id = ?').run(
        req.user.id,
        productId
      );

      return loadWishlist(db, req.user.id);
    });

    res.json({ success: true, data: { items } });
  })
);

module.exports = router;
