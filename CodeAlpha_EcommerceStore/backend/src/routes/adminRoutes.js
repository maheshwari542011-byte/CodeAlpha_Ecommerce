const express = require('express');
const { getDb, withTransaction } = require('../db/connection');
const { requireAuth, requireRole } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');
const {
  requireNonEmptyString,
  requireNonNegativeInt,
  requirePositiveInt,
  requirePrice,
  asyncHandler
} = require('../middleware/validate');
const { serializeProduct, safeJsonParse, round2 } = require('../services/pricingService');

const router = express.Router();

const ORDER_STATUSES = ['Confirmed', 'Packed', 'Shipped', 'Delivered', 'Cancelled'];

function slugify(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

router.use(requireAuth, requireRole('admin'));

router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const revenueRow = db
      .prepare("SELECT COALESCE(SUM(grand_total), 0) AS total_revenue, COUNT(*) AS active_orders FROM orders WHERE status != 'Cancelled'")
      .get();
    const totalOrders = db.prepare('SELECT COUNT(*) AS cnt FROM orders').get().cnt;
    const totalProducts = db.prepare('SELECT COUNT(*) AS cnt FROM products').get().cnt;
    const lowStockProducts = db
      .prepare('SELECT id, name, stock, category FROM products WHERE stock <= 5 ORDER BY stock ASC')
      .all();
    const pendingFulfillment = db
      .prepare("SELECT COUNT(*) AS cnt FROM orders WHERE status IN ('Confirmed', 'Packed', 'Shipped')")
      .get().cnt;

    res.json({
      success: true,
      data: {
        stats: {
          totalRevenue: round2(revenueRow.total_revenue),
          activeOrders: revenueRow.active_orders,
          totalOrders,
          totalProducts,
          pendingFulfillment,
          lowStockCount: lowStockProducts.length
        },
        lowStockProducts
      }
    });
  })
);

router.post(
  '/products',
  asyncHandler(async (req, res) => {
    const name = requireNonEmptyString(req.body.name, 'Product name', 2, 140);
    const brand = requireNonEmptyString(req.body.brand || 'NovaCraft', 'Brand', 2, 60);
    const category = requireNonEmptyString(req.body.category, 'Category', 2, 60);
    const price = requirePrice(req.body.price, 'Price');
    const originalPrice =
      req.body.originalPrice !== undefined && req.body.originalPrice !== null && req.body.originalPrice !== ''
        ? requirePrice(req.body.originalPrice, 'Original price')
        : null;
    const stock = requireNonNegativeInt(req.body.stock, 'Stock');
    const shortDescription = requireNonEmptyString(
      req.body.shortDescription || req.body.description,
      'Short description',
      5,
      240
    );
    const description = requireNonEmptyString(
      req.body.description || req.body.shortDescription,
      'Description',
      10,
      2000
    );

    const images =
      Array.isArray(req.body.images) && req.body.images.length > 0
        ? req.body.images.slice(0, 5)
        : [
            '/assets/products/custom-front.svg',
            '/assets/products/custom-angle.svg',
            '/assets/products/custom-detail.svg'
          ];
    const specs =
      req.body.specs && typeof req.body.specs === 'object' && !Array.isArray(req.body.specs)
        ? req.body.specs
        : { Category: category, Brand: brand, Warranty: '1 Year' };
    const tags = Array.isArray(req.body.tags) ? req.body.tags.map(String) : [];
    const useCases = Array.isArray(req.body.useCases) ? req.body.useCases.map(String) : [];

    const baseSlug = slugify(name) || `product-${Date.now()}`;
    const db = getDb();
    const existingSlug = db.prepare('SELECT id FROM products WHERE slug = ?').get(baseSlug);
    const finalSlug = existingSlug ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

    const resInsert = db
      .prepare(
        `INSERT INTO products
         (slug, name, brand, category, price, original_price, stock, short_description, description, images_json, specs_json, tags_json, use_cases_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        finalSlug,
        name,
        brand,
        category,
        price,
        originalPrice,
        stock,
        shortDescription,
        description,
        JSON.stringify(images),
        JSON.stringify(specs),
        JSON.stringify(tags),
        JSON.stringify(useCases)
      );

    const created = db
      .prepare('SELECT * FROM products WHERE id = ?')
      .get(Number(resInsert.lastInsertRowid));

    res.status(201).json({ success: true, data: { product: serializeProduct(created) } });
  })
);

router.put(
  '/products/:id',
  asyncHandler(async (req, res) => {
    const id = requirePositiveInt(req.params.id, 'Product ID');
    const db = getDb();
    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    if (!existing) {
      throw new AppError('Product not found.', 404);
    }

    const name = req.body.name !== undefined ? requireNonEmptyString(req.body.name, 'Product name', 2, 140) : existing.name;
    const brand = req.body.brand !== undefined ? requireNonEmptyString(req.body.brand, 'Brand', 2, 60) : existing.brand;
    const category =
      req.body.category !== undefined ? requireNonEmptyString(req.body.category, 'Category', 2, 60) : existing.category;
    const price = req.body.price !== undefined ? requirePrice(req.body.price, 'Price') : existing.price;
    const originalPrice =
      req.body.originalPrice !== undefined
        ? req.body.originalPrice === null || req.body.originalPrice === ''
          ? null
          : requirePrice(req.body.originalPrice, 'Original price')
        : existing.original_price;
    const stock = req.body.stock !== undefined ? requireNonNegativeInt(req.body.stock, 'Stock') : existing.stock;
    const shortDescription =
      req.body.shortDescription !== undefined
        ? requireNonEmptyString(req.body.shortDescription, 'Short description', 5, 240)
        : existing.short_description;
    const description =
      req.body.description !== undefined
        ? requireNonEmptyString(req.body.description, 'Description', 10, 2000)
        : existing.description;

    const specsJson =
      req.body.specs && typeof req.body.specs === 'object'
        ? JSON.stringify(req.body.specs)
        : existing.specs_json;
    const tagsJson = Array.isArray(req.body.tags)
      ? JSON.stringify(req.body.tags.map(String))
      : existing.tags_json;
    const useCasesJson = Array.isArray(req.body.useCases)
      ? JSON.stringify(req.body.useCases.map(String))
      : existing.use_cases_json;

    db.prepare(
      `UPDATE products
       SET name = ?, brand = ?, category = ?, price = ?, original_price = ?, stock = ?,
           short_description = ?, description = ?, specs_json = ?, tags_json = ?, use_cases_json = ?,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      name,
      brand,
      category,
      price,
      originalPrice,
      stock,
      shortDescription,
      description,
      specsJson,
      tagsJson,
      useCasesJson,
      id
    );

    const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    res.json({ success: true, data: { product: serializeProduct(updated) } });
  })
);

router.patch(
  '/products/:id/stock',
  asyncHandler(async (req, res) => {
    const id = requirePositiveInt(req.params.id, 'Product ID');
    const db = getDb();
    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    if (!existing) {
      throw new AppError('Product not found.', 404);
    }

    let nextStock;
    if (req.body.stock !== undefined) {
      nextStock = requireNonNegativeInt(req.body.stock, 'Stock');
    } else if (req.body.delta !== undefined) {
      const delta = Number(req.body.delta);
      if (!Number.isInteger(delta)) {
        throw new AppError('Stock delta must be an integer.', 400);
      }
      nextStock = Math.max(0, existing.stock + delta);
    } else {
      throw new AppError('Provide stock or delta.', 400);
    }

    db.prepare("UPDATE products SET stock = ?, updated_at = datetime('now') WHERE id = ?").run(
      nextStock,
      id
    );
    const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    res.json({ success: true, data: { product: serializeProduct(updated) } });
  })
);

router.delete(
  '/products/:id',
  asyncHandler(async (req, res) => {
    const id = requirePositiveInt(req.params.id, 'Product ID');
    const db = getDb();
    const orderRef = db.prepare('SELECT id FROM order_items WHERE product_id = ? LIMIT 1').get(id);
    if (orderRef) {
      throw new AppError(
        'This product appears in historical orders. Set its stock to 0 instead of deleting it.',
        409
      );
    }

    const delRes = db.prepare('DELETE FROM products WHERE id = ?').run(id);
    if (delRes.changes === 0) {
      throw new AppError('Product not found.', 404);
    }
    res.json({ success: true, data: { deletedId: id } });
  })
);

router.get(
  '/orders',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const orders = db
      .prepare(
        `SELECT o.*, u.name AS customer_name, u.email AS customer_email
         FROM orders o
         JOIN users u ON u.id = o.user_id
         ORDER BY o.created_at DESC, o.id DESC`
      )
      .all();

    const orderIds = orders.map((o) => o.id);
    let itemRows = [];
    if (orderIds.length > 0) {
      const placeholders = orderIds.map(() => '?').join(', ');
      itemRows = db
        .prepare(`SELECT * FROM order_items WHERE order_id IN (${placeholders}) ORDER BY id ASC`)
        .all(...orderIds);
    }

    const formatted = orders.map((o) => ({
      id: o.id,
      orderNumber: o.order_number,
      customerName: o.customer_name,
      customerEmail: o.customer_email,
      status: o.status,
      paymentMethod: o.payment_method,
      paymentStatus: o.payment_status,
      grandTotal: Number(o.grand_total),
      shippingAddress: safeJsonParse(o.shipping_address_json, {}),
      timeline: safeJsonParse(o.timeline_json, []),
      createdAt: o.created_at,
      items: itemRows
        .filter((i) => i.order_id === o.id)
        .map((i) => ({
          productId: i.product_id,
          productName: i.product_name,
          quantity: i.quantity,
          unitPrice: Number(i.unit_price),
          lineTotal: Number(i.line_total)
        }))
    }));

    res.json({ success: true, data: { orders: formatted } });
  })
);

router.patch(
  '/orders/:id/status',
  asyncHandler(async (req, res) => {
    const id = requirePositiveInt(req.params.id, 'Order ID');
    const nextStatus = req.body.status;
    if (!ORDER_STATUSES.includes(nextStatus)) {
      throw new AppError(`Invalid order status. Allowed: ${ORDER_STATUSES.join(', ')}`, 400);
    }

    const updatedOrder = withTransaction((db) => {
      const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
      if (!existing) {
        throw new AppError('Order not found.', 404);
      }
      if (existing.status === 'Cancelled') {
        throw new AppError('Cancelled orders cannot be re-opened.', 400);
      }

      if (nextStatus === 'Cancelled') {
        const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(id);
        const restore = db.prepare("UPDATE products SET stock = stock + ?, updated_at = datetime('now') WHERE id = ?");
        for (const item of items) {
          restore.run(item.quantity, item.product_id);
        }
      }

      const timeline = safeJsonParse(existing.timeline_json, []);
      timeline.push({
        status: nextStatus,
        timestamp: new Date().toISOString(),
        note: `Updated to ${nextStatus} by store admin.`
      });

      const nextPaymentStatus =
        nextStatus === 'Delivered' && existing.payment_method === 'COD'
          ? 'Paid (Cash on Delivery)'
          : nextStatus === 'Cancelled' && existing.payment_status === 'Paid (Simulated)'
            ? 'Refunded (Simulated)'
            : existing.payment_status;

      db.prepare(
        "UPDATE orders SET status = ?, payment_status = ?, timeline_json = ?, updated_at = datetime('now') WHERE id = ?"
      ).run(nextStatus, nextPaymentStatus, JSON.stringify(timeline), id);

      return db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    });

    res.json({
      success: true,
      data: {
        order: {
          id: updatedOrder.id,
          orderNumber: updatedOrder.order_number,
          status: updatedOrder.status,
          paymentStatus: updatedOrder.payment_status,
          timeline: safeJsonParse(updatedOrder.timeline_json, [])
        }
      }
    });
  })
);

module.exports = router;
