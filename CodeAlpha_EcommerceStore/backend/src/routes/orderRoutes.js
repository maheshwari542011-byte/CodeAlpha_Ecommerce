const express = require('express');
const crypto = require('node:crypto');
const { getDb, withTransaction } = require('../db/connection');
const { requireAuth } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');
const { requireNonEmptyString, requirePositiveInt, asyncHandler } = require('../middleware/validate');
const { calculateCartSummary, round2, safeJsonParse } = require('../services/pricingService');

const router = express.Router();

function serializeOrder(orderRow, itemsRows) {
  return {
    id: orderRow.id,
    orderNumber: orderRow.order_number,
    userId: orderRow.user_id,
    status: orderRow.status,
    paymentMethod: orderRow.payment_method,
    paymentStatus: orderRow.payment_status,
    paymentReference: orderRow.payment_reference,
    shippingAddress: safeJsonParse(orderRow.shipping_address_json, {}),
    subtotal: Number(orderRow.subtotal),
    shippingFee: Number(orderRow.shipping_fee),
    tax: Number(orderRow.tax),
    grandTotal: Number(orderRow.grand_total),
    timeline: safeJsonParse(orderRow.timeline_json, []),
    createdAt: orderRow.created_at,
    updatedAt: orderRow.updated_at,
    items: itemsRows.map((i) => ({
      id: i.id,
      productId: i.product_id,
      productName: i.product_name,
      productImage: i.product_image,
      unitPrice: Number(i.unit_price),
      quantity: Number(i.quantity),
      lineTotal: Number(i.line_total)
    }))
  };
}

function getOrdersForUser(db, userId) {
  const orderRows = db
    .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC, id DESC')
    .all(userId);
  if (orderRows.length === 0) return [];

  const orderIds = orderRows.map((o) => o.id);
  const placeholders = orderIds.map(() => '?').join(', ');
  const itemRows = db
    .prepare(`SELECT * FROM order_items WHERE order_id IN (${placeholders}) ORDER BY id ASC`)
    .all(...orderIds);

  return orderRows.map((o) =>
    serializeOrder(
      o,
      itemRows.filter((item) => item.order_id === o.id)
    )
  );
}

router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const orders = getOrdersForUser(db, req.user.id);
    res.json({ success: true, data: { orders } });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const orderId = requirePositiveInt(req.params.id, 'Order ID');
    const db = getDb();
    const orderRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    if (!orderRow || (orderRow.user_id !== req.user.id && req.user.role !== 'admin')) {
      throw new AppError('Order not found.', 404);
    }
    const items = db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC').all(orderId);
    res.json({ success: true, data: { order: serializeOrder(orderRow, items) } });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const paymentMethod = req.body.paymentMethod;
    if (!['UPI', 'Card', 'COD'].includes(paymentMethod)) {
      throw new AppError('Payment method must be UPI, Card, or COD.', 400);
    }

    const paymentDetails = req.body.paymentDetails || {};
    let paymentReference = '';
    if (paymentMethod === 'UPI') {
      const upiId = requireNonEmptyString(paymentDetails.upiId || '', 'UPI ID', 3, 80);
      if (!upiId.includes('@')) {
        throw new AppError('Please enter a valid UPI ID (e.g. name@upi).', 400);
      }
      paymentReference = `UPI (${upiId})`;
    } else if (paymentMethod === 'Card') {
      const rawCard = String(paymentDetails.cardNumber || '').replace(/\s+/g, '');
      if (rawCard.length < 4) {
        throw new AppError('Please provide test card digits.', 400);
      }
      paymentReference = `Card ending •••• ${rawCard.slice(-4)}`;
    } else {
      paymentReference = 'Pay upon delivery';
    }

    const order = withTransaction((db) => {
      let shippingAddress;
      if (req.body.addressId) {
        const addressId = requirePositiveInt(req.body.addressId, 'Address ID');
        const savedAddr = db
          .prepare('SELECT * FROM addresses WHERE id = ? AND user_id = ?')
          .get(addressId, req.user.id);
        if (!savedAddr) {
          throw new AppError('Selected shipping address was not found.', 404);
        }
        shippingAddress = {
          label: savedAddr.label,
          fullName: savedAddr.full_name,
          phone: savedAddr.phone,
          line1: savedAddr.line1,
          line2: savedAddr.line2,
          city: savedAddr.city,
          state: savedAddr.state,
          postalCode: savedAddr.postal_code,
          country: savedAddr.country
        };
      } else {
        const addr = req.body.shippingAddress || {};
        shippingAddress = {
          label: (addr.label || 'Shipping').trim().slice(0, 40) || 'Shipping',
          fullName: requireNonEmptyString(addr.fullName, 'Full name', 2, 100),
          phone: requireNonEmptyString(addr.phone, 'Phone number', 7, 25),
          line1: requireNonEmptyString(addr.line1, 'Address line 1', 3, 200),
          line2: String(addr.line2 || '').trim().slice(0, 200),
          city: requireNonEmptyString(addr.city, 'City', 2, 80),
          state: requireNonEmptyString(addr.state, 'State', 2, 80),
          postalCode: requireNonEmptyString(addr.postalCode, 'Postal code', 3, 20),
          country: String(addr.country || 'India').trim().slice(0, 60) || 'India'
        };

        if (req.body.saveAddress) {
          const existingCount = db
            .prepare('SELECT COUNT(*) AS cnt FROM addresses WHERE user_id = ?')
            .get(req.user.id).cnt;
          db.prepare(
            `INSERT INTO addresses (user_id, label, full_name, phone, line1, line2, city, state, postal_code, country, is_default)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            req.user.id,
            shippingAddress.label,
            shippingAddress.fullName,
            shippingAddress.phone,
            shippingAddress.line1,
            shippingAddress.line2,
            shippingAddress.city,
            shippingAddress.state,
            shippingAddress.postalCode,
            shippingAddress.country,
            existingCount === 0 ? 1 : 0
          );
        }
      }

      const cartRows = db
        .prepare(
          `SELECT ci.product_id, ci.quantity, p.name, p.price, p.stock, p.images_json
           FROM cart_items ci
           JOIN products p ON p.id = ci.product_id
           WHERE ci.user_id = ? AND ci.status = 'active'`
        )
        .all(req.user.id);

      if (cartRows.length === 0) {
        throw new AppError('Your shopping cart is empty.', 400);
      }

      for (const item of cartRows) {
        if (item.stock < item.quantity) {
          throw new AppError(
            `Insufficient stock for "${item.name}". Available: ${item.stock}, requested: ${item.quantity}.`,
            409
          );
        }
      }

      const summary = calculateCartSummary(
        cartRows.map((r) => ({ price: r.price, quantity: r.quantity }))
      );

      const nowIso = new Date().toISOString();
      const orderNumber = `NC-${new Date().getFullYear()}-${crypto.randomInt(10000, 99999)}`;
      const paymentStatus = paymentMethod === 'COD' ? 'Pending on Delivery' : 'Paid (Simulated)';
      const timeline = [
        {
          status: 'Confirmed',
          timestamp: nowIso,
          note: `Order placed via ${paymentMethod} (${paymentStatus}).`
        }
      ];

      const orderRes = db
        .prepare(
          `INSERT INTO orders
           (order_number, user_id, status, payment_method, payment_status, payment_reference, shipping_address_json, subtotal, shipping_fee, tax, grand_total, timeline_json)
           VALUES (?, ?, 'Confirmed', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          orderNumber,
          req.user.id,
          paymentMethod,
          paymentStatus,
          paymentReference,
          JSON.stringify(shippingAddress),
          summary.subtotal,
          summary.shippingFee,
          summary.tax,
          summary.grandTotal,
          JSON.stringify(timeline)
        );

      const orderId = Number(orderRes.lastInsertRowid);
      const insertOrderItem = db.prepare(
        `INSERT INTO order_items (order_id, product_id, product_name, product_image, unit_price, quantity, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      const decrementStock = db.prepare(
        "UPDATE products SET stock = stock - ?, updated_at = datetime('now') WHERE id = ?"
      );

      for (const item of cartRows) {
        const images = safeJsonParse(item.images_json, []);
        const lineTotal = round2(Number(item.price) * Number(item.quantity));
        insertOrderItem.run(
          orderId,
          item.product_id,
          item.name,
          images[0] || '',
          Number(item.price),
          item.quantity,
          lineTotal
        );
        decrementStock.run(item.quantity, item.product_id);
      }

      db.prepare("DELETE FROM cart_items WHERE user_id = ? AND status = 'active'").run(req.user.id);

      const createdOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
      const createdItems = db
        .prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC')
        .all(orderId);

      return serializeOrder(createdOrder, createdItems);
    });

    res.status(201).json({ success: true, data: { order } });
  })
);

router.post(
  '/:id/cancel',
  asyncHandler(async (req, res) => {
    const orderId = requirePositiveInt(req.params.id, 'Order ID');

    const order = withTransaction((db) => {
      const existing = db
        .prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?')
        .get(orderId, req.user.id);

      if (!existing) {
        throw new AppError('Order not found.', 404);
      }

      if (!['Confirmed', 'Packed'].includes(existing.status)) {
        throw new AppError(
          `Orders in "${existing.status}" status can no longer be cancelled.`,
          400
        );
      }

      const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);
      const restoreStock = db.prepare(
        "UPDATE products SET stock = stock + ?, updated_at = datetime('now') WHERE id = ?"
      );
      for (const item of items) {
        restoreStock.run(item.quantity, item.product_id);
      }

      const timeline = safeJsonParse(existing.timeline_json, []);
      timeline.push({
        status: 'Cancelled',
        timestamp: new Date().toISOString(),
        note: 'Cancelled by customer; inventory stock restored.'
      });

      const nextPaymentStatus =
        existing.payment_status === 'Paid (Simulated)'
          ? 'Refunded (Simulated)'
          : 'Cancelled';

      db.prepare(
        "UPDATE orders SET status = 'Cancelled', payment_status = ?, timeline_json = ?, updated_at = datetime('now') WHERE id = ?"
      ).run(nextPaymentStatus, JSON.stringify(timeline), orderId);

      const updatedOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
      return serializeOrder(updatedOrder, items);
    });

    res.json({ success: true, data: { order } });
  })
);

module.exports = router;
