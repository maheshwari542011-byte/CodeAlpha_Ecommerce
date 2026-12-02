const express = require('express');
const { getDb, withTransaction } = require('../db/connection');
const { requireAuth } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');
const { requireNonEmptyString, requirePositiveInt, asyncHandler } = require('../middleware/validate');

const router = express.Router();

function serializeAddress(row) {
  return {
    id: row.id,
    label: row.label,
    fullName: row.full_name,
    phone: row.phone,
    line1: row.line1,
    line2: row.line2,
    city: row.city,
    state: row.state,
    postalCode: row.postal_code,
    country: row.country,
    isDefault: Boolean(row.is_default),
    createdAt: row.created_at
  };
}

function listAddresses(db, userId) {
  return db
    .prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC')
    .all(userId)
    .map(serializeAddress);
}

router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const db = getDb();
    res.json({ success: true, data: { addresses: listAddresses(db, req.user.id) } });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const label = requireNonEmptyString(req.body.label || 'Home', 'Address label', 2, 40);
    const fullName = requireNonEmptyString(req.body.fullName, 'Full name', 2, 100);
    const phone = requireNonEmptyString(req.body.phone, 'Phone number', 7, 25);
    const line1 = requireNonEmptyString(req.body.line1, 'Address line 1', 3, 200);
    const line2 = String(req.body.line2 || '').trim().slice(0, 200);
    const city = requireNonEmptyString(req.body.city, 'City', 2, 80);
    const state = requireNonEmptyString(req.body.state, 'State', 2, 80);
    const postalCode = requireNonEmptyString(req.body.postalCode, 'Postal code', 3, 20);
    const country = String(req.body.country || 'India').trim().slice(0, 60) || 'India';
    const isDefault = Boolean(req.body.isDefault);

    const addresses = withTransaction((db) => {
      const existingCount = db
        .prepare('SELECT COUNT(*) AS cnt FROM addresses WHERE user_id = ?')
        .get(req.user.id).cnt;

      const makeDefault = isDefault || existingCount === 0 ? 1 : 0;
      if (makeDefault) {
        db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(req.user.id);
      }

      db.prepare(
        `INSERT INTO addresses (user_id, label, full_name, phone, line1, line2, city, state, postal_code, country, is_default)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(req.user.id, label, fullName, phone, line1, line2, city, state, postalCode, country, makeDefault);

      return listAddresses(db, req.user.id);
    });

    res.status(201).json({ success: true, data: { addresses } });
  })
);

router.patch(
  '/:id/default',
  asyncHandler(async (req, res) => {
    const id = requirePositiveInt(req.params.id, 'Address ID');

    const addresses = withTransaction((db) => {
      const existing = db
        .prepare('SELECT id FROM addresses WHERE id = ? AND user_id = ?')
        .get(id, req.user.id);
      if (!existing) {
        throw new AppError('Address not found.', 404);
      }
      db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(req.user.id);
      db.prepare('UPDATE addresses SET is_default = 1 WHERE id = ? AND user_id = ?').run(id, req.user.id);
      return listAddresses(db, req.user.id);
    });

    res.json({ success: true, data: { addresses } });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = requirePositiveInt(req.params.id, 'Address ID');
    const addresses = withTransaction((db) => {
      const resDel = db
        .prepare('DELETE FROM addresses WHERE id = ? AND user_id = ?')
        .run(id, req.user.id);
      if (resDel.changes === 0) {
        throw new AppError('Address not found.', 404);
      }
      const remaining = db
        .prepare('SELECT id, is_default FROM addresses WHERE user_id = ? ORDER BY id DESC')
        .all(req.user.id);
      if (remaining.length > 0 && !remaining.some((a) => a.is_default === 1)) {
        db.prepare('UPDATE addresses SET is_default = 1 WHERE id = ?').run(remaining[0].id);
      }
      return listAddresses(db, req.user.id);
    });

    res.json({ success: true, data: { addresses } });
  })
);

module.exports = router;
