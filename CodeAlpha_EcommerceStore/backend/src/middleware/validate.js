const { AppError } = require('./errorHandler');

function requireNonEmptyString(value, fieldName, minLen = 1, maxLen = 500) {
  if (typeof value !== 'string') {
    throw new AppError(`${fieldName} must be a string.`, 400);
  }
  const trimmed = value.trim();
  if (trimmed.length < minLen || trimmed.length > maxLen) {
    throw new AppError(`${fieldName} must be between ${minLen} and ${maxLen} characters.`, 400);
  }
  return trimmed;
}

function requirePositiveInt(value, fieldName, max = 100000) {
  const num = Number(value);
  if (!Number.isInteger(num) || num < 1 || num > max) {
    throw new AppError(`${fieldName} must be a whole number between 1 and ${max}.`, 400);
  }
  return num;
}

function requireNonNegativeInt(value, fieldName, max = 100000) {
  const num = Number(value);
  if (!Number.isInteger(num) || num < 0 || num > max) {
    throw new AppError(`${fieldName} must be a whole number between 0 and ${max}.`, 400);
  }
  return num;
}

function requirePrice(value, fieldName) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0 || num > 1000000) {
    throw new AppError(`${fieldName} must be a valid non-negative price.`, 400);
  }
  return Math.round(num * 100) / 100;
}

function requireEmail(value) {
  const email = requireNonEmptyString(value, 'Email', 3, 254).toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    throw new AppError('Please provide a valid email address.', 400);
  }
  return email;
}

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

module.exports = {
  requireNonEmptyString,
  requirePositiveInt,
  requireNonNegativeInt,
  requirePrice,
  requireEmail,
  asyncHandler
};
