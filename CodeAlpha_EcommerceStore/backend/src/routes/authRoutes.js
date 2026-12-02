const express = require('express');
const bcrypt = require('bcryptjs');
const { getDb } = require('../db/connection');
const env = require('../config/env');
const { signAuthToken, getCookieOptions } = require('../utils/jwt');
const { requireAuth } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');
const { requireEmail, requireNonEmptyString, asyncHandler } = require('../middleware/validate');

const router = express.Router();

router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const name = requireNonEmptyString(req.body.name, 'Name', 2, 80);
    const email = requireEmail(req.body.email);
    const password = requireNonEmptyString(req.body.password, 'Password', 6, 128);

    const db = getDb();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      throw new AppError('An account with this email already exists.', 409);
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = db
      .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
      .run(name, email, passwordHash, 'customer');

    const user = db
      .prepare('SELECT id, name, email, role, created_at FROM users WHERE id = ?')
      .get(Number(result.lastInsertRowid));

    const token = signAuthToken(user);
    res.cookie(env.cookieName, token, getCookieOptions());
    res.status(201).json({ success: true, data: { user } });
  })
);

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const email = requireEmail(req.body.email);
    const password = requireNonEmptyString(req.body.password, 'Password', 1, 128);

    const db = getDb();
    const row = db
      .prepare('SELECT id, name, email, password_hash, role, created_at FROM users WHERE email = ?')
      .get(email);

    if (!row) {
      throw new AppError('Invalid email or password.', 401);
    }

    const isValid = await bcrypt.compare(password, row.password_hash);
    if (!isValid) {
      throw new AppError('Invalid email or password.', 401);
    }

    const user = {
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
      created_at: row.created_at
    };

    const token = signAuthToken(user);
    res.cookie(env.cookieName, token, getCookieOptions());
    res.json({ success: true, data: { user } });
  })
);

router.post('/logout', (req, res) => {
  res.clearCookie(env.cookieName, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    path: '/'
  });
  res.json({ success: true, data: { message: 'Signed out successfully.' } });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ success: true, data: { user: req.user } });
});

router.put(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const name = requireNonEmptyString(req.body.name, 'Name', 2, 80);
    const db = getDb();
    db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, req.user.id);
    const user = db
      .prepare('SELECT id, name, email, role, created_at FROM users WHERE id = ?')
      .get(req.user.id);
    res.json({ success: true, data: { user } });
  })
);

module.exports = router;
