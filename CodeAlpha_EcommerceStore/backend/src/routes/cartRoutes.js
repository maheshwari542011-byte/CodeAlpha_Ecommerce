const express = require('express');
const { getDb, withTransaction } = require('../db/connection');
const { requireAuth } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');
const { requirePositiveInt, asyncHandler } = require('../middleware/validate');
const { calculateCartSummary, safeJsonParse } = require('../services/pricingService');

const router = express.Router();

function loadUserCart(db, userId) {
  const rows = db
    .prepare(
      `SELECT ci.id, ci.product_id, ci.quantity, ci.status, ci.updated_at,
              p.name, p.brand, p.category, p.price, p.original_price, p.stock, p.images_json
       FROM cart_items ci
       JOIN products p ON p.id = ci.product_id
       WHERE ci.user_id = ?
       ORDER BY ci.updated_at DESC, ci.id DESC`
    )
    .all(userId);

  const formatted = rows.map((r) => {
    const images = safeJsonParse(r.images_json, []);
    return {
      id: r.id,
      productId: r.product_id,
      quantity: r.quantity,
      status: r.status,
      name: r.name,
      brand: r.brand,
      category: r.category,
      price: Number(r.price),
      originalPrice: r.original_price !== null ? Number(r.original_price) : null,
      stock: Number(r.stock),
      image: images[0] || ''
    };
  });

  const activeItems = formatted.filter((i) => i.status === 'active');
  const savedItems = formatted.filter((i) => i.status === 'saved');

  return {
    items: activeItems,
    savedItems,
    summary: calculateCartSummary(activeItems)
  };
}

router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const db = getDb();
    res.json({ success: true, data: loadUserCart(db, req.user.id) });
  })
);

router.post(
  '/items',
  asyncHandler(async (req, res) => {
    const productId = requirePositiveInt(req.body.productId, 'Product ID');
    const quantity = req.body.quantity !== undefined ? requirePositiveInt(req.body.quantity, 'Quantity', 99) : 1;

    const data = withTransaction((db) => {
      const product = db.prepare('SELECT id, stock, name FROM products WHERE id = ?').get(productId);
      if (!product) {
        throw new AppError('Product not found.', 404);
      }
      if (product.stock < 1) {
        throw new AppError(`${product.name} is currently out of stock.`, 400);
      }

      const existing = db
        .prepare("SELECT id, quantity FROM cart_items WHERE user_id = ? AND product_id = ? AND status = 'active'")
        .get(req.user.id, productId);

      const targetQty = Math.min(product.stock, (existing ? existing.quantity : 0) + quantity);
      if (existing) {
        db.prepare("UPDATE cart_items SET quantity = ?, updated_at = datetime('now') WHERE id = ?").run(
          targetQty,
          existing.id
        );
      } else {
        db.prepare(
          "INSERT INTO cart_items (user_id, product_id, quantity, status) VALUES (?, ?, ?, 'active')"
        ).run(req.user.id, productId, targetQty);
      }

      return loadUserCart(db, req.user.id);
    });

    res.status(201).json({ success: true, data });
  })
);

router.patch(
  '/items/:productId',
  asyncHandler(async (req, res) => {
    const productId = requirePositiveInt(req.params.productId, 'Product ID');
    const quantity = requirePositiveInt(req.body.quantity, 'Quantity', 99);

    const data = withTransaction((db) => {
      const product = db.prepare('SELECT id, stock, name FROM products WHERE id = ?').get(productId);
      if (!product) {
        throw new AppError('Product not found.', 404);
      }
      if (quantity > product.stock) {
        throw new AppError(`Only ${product.stock} unit(s) of ${product.name} available in stock.`, 400);
      }

      const resUpdate = db
        .prepare("UPDATE cart_items SET quantity = ?, updated_at = datetime('now') WHERE user_id = ? AND product_id = ? AND status = 'active'")
        .run(quantity, req.user.id, productId);

      if (resUpdate.changes === 0) {
        throw new AppError('Cart item not found.', 404);
      }

      return loadUserCart(db, req.user.id);
    });

    res.json({ success: true, data });
  })
);

router.post(
  '/items/:productId/save-for-later',
  asyncHandler(async (req, res) => {
    const productId = requirePositiveInt(req.params.productId, 'Product ID');

    const data = withTransaction((db) => {
      const activeItem = db
        .prepare("SELECT id, quantity FROM cart_items WHERE user_id = ? AND product_id = ? AND status = 'active'")
        .get(req.user.id, productId);

      if (!activeItem) {
        throw new AppError('Active cart item not found.', 404);
      }

      const savedItem = db
        .prepare("SELECT id FROM cart_items WHERE user_id = ? AND product_id = ? AND status = 'saved'")
        .get(req.user.id, productId);

      if (savedItem) {
        db.prepare('DELETE FROM cart_items WHERE id = ?').run(activeItem.id);
      } else {
        db.prepare("UPDATE cart_items SET status = 'saved', quantity = 1, updated_at = datetime('now') WHERE id = ?").run(
          activeItem.id
        );
      }

      return loadUserCart(db, req.user.id);
    });

    res.json({ success: true, data });
  })
);

router.post(
  '/items/:productId/move-to-cart',
  asyncHandler(async (req, res) => {
    const productId = requirePositiveInt(req.params.productId, 'Product ID');

    const data = withTransaction((db) => {
      const product = db.prepare('SELECT id, stock, name FROM products WHERE id = ?').get(productId);
      if (!product || product.stock < 1) {
        throw new AppError('Product is currently out of stock.', 400);
      }

      const savedItem = db
        .prepare("SELECT id FROM cart_items WHERE user_id = ? AND product_id = ? AND status = 'saved'")
        .get(req.user.id, productId);

      if (!savedItem) {
        throw new AppError('Saved item not found.', 404);
      }

      const activeItem = db
        .prepare("SELECT id, quantity FROM cart_items WHERE user_id = ? AND product_id = ? AND status = 'active'")
        .get(req.user.id, productId);

      if (activeItem) {
        const nextQty = Math.min(product.stock, activeItem.quantity + 1);
        db.prepare("UPDATE cart_items SET quantity = ?, updated_at = datetime('now') WHERE id = ?").run(
          nextQty,
          activeItem.id
        );
        db.prepare('DELETE FROM cart_items WHERE id = ?').run(savedItem.id);
      } else {
        db.prepare("UPDATE cart_items SET status = 'active', quantity = 1, updated_at = datetime('now') WHERE id = ?").run(
          savedItem.id
        );
      }

      return loadUserCart(db, req.user.id);
    });

    res.json({ success: true, data });
  })
);

router.delete(
  '/items/:productId',
  asyncHandler(async (req, res) => {
    const productId = requirePositiveInt(req.params.productId, 'Product ID');
    const status = req.query.status === 'saved' ? 'saved' : 'active';

    const db = getDb();
    db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ? AND status = ?').run(
      req.user.id,
      productId,
      status
    );

    res.json({ success: true, data: loadUserCart(db, req.user.id) });
  })
);

router.post(
  '/merge',
  asyncHandler(async (req, res) => {
    const activeItems = Array.isArray(req.body.items) ? req.body.items : [];
    const savedItems = Array.isArray(req.body.savedItems) ? req.body.savedItems : [];

    const data = withTransaction((db) => {
      for (const item of activeItems) {
        const pid = Number(item.productId);
        const qty = Math.max(1, Math.min(99, Number(item.quantity) || 1));
        if (!Number.isInteger(pid) || pid <= 0) continue;

        const product = db.prepare('SELECT id, stock FROM products WHERE id = ?').get(pid);
        if (!product || product.stock < 1) continue;

        const existing = db
          .prepare("SELECT id, quantity FROM cart_items WHERE user_id = ? AND product_id = ? AND status = 'active'")
          .get(req.user.id, pid);

        if (existing) {
          const mergedQty = Math.min(product.stock, Math.max(existing.quantity, qty));
          db.prepare("UPDATE cart_items SET quantity = ?, updated_at = datetime('now') WHERE id = ?").run(
            mergedQty,
            existing.id
          );
        } else {
          db.prepare(
            "INSERT INTO cart_items (user_id, product_id, quantity, status) VALUES (?, ?, ?, 'active')"
          ).run(req.user.id, pid, Math.min(product.stock, qty));
        }
      }

      for (const item of savedItems) {
        const pid = Number(item.productId);
        if (!Number.isInteger(pid) || pid <= 0) continue;
        const product = db.prepare('SELECT id FROM products WHERE id = ?').get(pid);
        if (!product) continue;

        const exists = db
          .prepare('SELECT id FROM cart_items WHERE user_id = ? AND product_id = ?')
          .get(req.user.id, pid);
        if (!exists) {
          db.prepare(
            "INSERT INTO cart_items (user_id, product_id, quantity, status) VALUES (?, ?, 1, 'saved')"
          ).run(req.user.id, pid);
        }
      }

      return loadUserCart(db, req.user.id);
    });

    res.json({ success: true, data });
  })
);

module.exports = router;
