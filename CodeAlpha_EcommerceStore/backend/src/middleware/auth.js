const env = require('../config/env');
const { getDb } = require('../db/connection');
const { verifyAuthToken } = require('../utils/jwt');
const { AppError } = require('./errorHandler');

function extractToken(req) {
  if (req.cookies && req.cookies[env.cookieName]) {
    return req.cookies[env.cookieName];
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

function resolveUser(token) {
  if (!token) return null;
  try {
    const payload = verifyAuthToken(token);
    const db = getDb();
    const user = db
      .prepare('SELECT id, name, email, role, created_at FROM users WHERE id = ?')
      .get(Number(payload.sub));
    return user || null;
  } catch {
    return null;
  }
}

function optionalAuth(req, res, next) {
  const token = extractToken(req);
  req.user = resolveUser(token);
  next();
}

function requireAuth(req, res, next) {
  const token = extractToken(req);
  const user = resolveUser(token);
  if (!user) {
    return next(new AppError('Authentication required. Please sign in to continue.', 401));
  }
  req.user = user;
  next();
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }
    if (req.user.role !== role) {
      return next(new AppError(`Access denied. ${role} role required.`, 403));
    }
    next();
  };
}

module.exports = {
  optionalAuth,
  requireAuth,
  requireRole
};
