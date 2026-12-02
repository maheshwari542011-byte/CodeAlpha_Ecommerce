const path = require('node:path');
const crypto = require('node:crypto');
const dotenv = require('dotenv');

const rootEnvPath = path.resolve(__dirname, '../../../.env');
const backendEnvPath = path.resolve(__dirname, '../../.env');

dotenv.config({ path: rootEnvPath });
dotenv.config({ path: backendEnvPath });

const nodeEnv = process.env.NODE_ENV || 'development';

let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret === 'replace_with_a_strong_random_secret_min_32_chars') {
  if (nodeEnv === 'production') {
    throw new Error('JWT_SECRET must be explicitly configured in production.');
  }
  // Ephemeral fallback for zero-friction local dev when .env has not been customized
  jwtSecret = crypto.createHash('sha256').update(`dev-ephemeral-${process.cwd()}`).digest('hex');
}

const rawDbPath = process.env.DB_PATH || './data/ecommerce.db';
const resolvedDbPath =
  rawDbPath === ':memory:'
    ? ':memory:'
    : path.isAbsolute(rawDbPath)
      ? rawDbPath
      : path.resolve(__dirname, '../..', rawDbPath);

module.exports = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv,
  dbPath: resolvedDbPath,
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  cookieName: process.env.COOKIE_NAME || 'novacart_token',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5000',
  freeShippingThreshold: Number(process.env.FREE_SHIPPING_THRESHOLD ?? 100),
  standardShippingFee: Number(process.env.STANDARD_SHIPPING_FEE ?? 9.99),
  taxRate: Number(process.env.TAX_RATE ?? 0.08),
  autoSeed: (process.env.AUTO_SEED || 'true').toLowerCase() !== 'false'
};
