const env = require('../config/env');

function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function safeJsonParse(str, fallback) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function serializeProduct(row) {
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    brand: row.brand,
    category: row.category,
    price: Number(row.price),
    originalPrice: row.original_price !== null && row.original_price !== undefined ? Number(row.original_price) : null,
    stock: Number(row.stock),
    ratingAvg: Number(row.rating_avg || 0),
    reviewCount: Number(row.review_count || 0),
    shortDescription: row.short_description,
    description: row.description,
    images: safeJsonParse(row.images_json, []),
    specs: safeJsonParse(row.specs_json, {}),
    tags: safeJsonParse(row.tags_json, []),
    useCases: safeJsonParse(row.use_cases_json, []),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function calculateCartSummary(items) {
  const subtotal = round2(
    items.reduce((sum, item) => sum + Number(item.price) * Number(item.quantity), 0)
  );
  const itemCount = items.reduce((sum, item) => sum + Number(item.quantity), 0);
  const threshold = env.freeShippingThreshold;
  const qualifiesForFreeShipping = subtotal >= threshold && subtotal > 0;
  const shippingFee = subtotal === 0 ? 0 : qualifiesForFreeShipping ? 0 : round2(env.standardShippingFee);
  const amountToFreeShipping = subtotal === 0 ? threshold : qualifiesForFreeShipping ? 0 : round2(threshold - subtotal);
  const freeShippingProgress =
    subtotal === 0 ? 0 : Math.min(100, Math.round((subtotal / threshold) * 100));
  const tax = round2(subtotal * env.taxRate);
  const grandTotal = round2(subtotal + shippingFee + tax);

  return {
    itemCount,
    subtotal,
    shippingFee,
    tax,
    taxRate: env.taxRate,
    grandTotal,
    freeShippingThreshold: threshold,
    qualifiesForFreeShipping,
    amountToFreeShipping,
    freeShippingProgress
  };
}

module.exports = {
  round2,
  safeJsonParse,
  serializeProduct,
  calculateCartSummary
};
