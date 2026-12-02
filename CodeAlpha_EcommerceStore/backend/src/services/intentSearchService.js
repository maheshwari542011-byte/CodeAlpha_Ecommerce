const STOP_WORDS = new Set([
  'a', 'an', 'the', 'for', 'with', 'and', 'or', 'to', 'of', 'in', 'on', 'at', 'by',
  'under', 'below', 'less', 'than', 'max', 'within', 'up', 'over', 'above', 'more',
  'around', 'about', 'near', 'between', 'best', 'top', 'good', 'great', 'rated',
  'find', 'me', 'show', 'need', 'want', 'looking', 'buy', 'product', 'products', 'item', 'items'
]);

const USE_CASE_SYNONYMS = {
  travel: ['travel', 'flight', 'commute', 'trip', 'portable', 'packable', 'carry-on'],
  coding: ['coding', 'programming', 'developer', 'dev', 'software', 'typing'],
  wfh: ['wfh', 'remote', 'office', 'desk', 'zoom', 'meeting', 'work', 'productivity'],
  gaming: ['gaming', 'gamer', 'esports', 'fps', 'low-latency'],
  fitness: ['fitness', 'gym', 'workout', 'running', 'health', 'sport', 'hydration'],
  creative: ['creative', 'design', 'photo', 'photography', 'video', 'streaming', 'creator'],
  gift: ['gift', 'present', 'minimalist']
};

const ATTRIBUTE_SYNONYMS = {
  wireless: ['wireless', 'bluetooth', 'cordless'],
  'noise-cancelling': ['anc', 'noise cancelling', 'noise-cancelling', 'quiet'],
  ergonomic: ['ergonomic', 'comfort', 'posture', 'wrist'],
  'usb-c': ['usb-c', 'usbc', 'type-c', 'thunderbolt'],
  mechanical: ['mechanical', 'tactile', 'hot-swap', 'switches'],
  compact: ['compact', 'mini', 'portable', 'lightweight', '65%', '75%']
};

function parseIntentQuery(rawQuery) {
  const query = (rawQuery || '').trim();
  const lower = query.toLowerCase();

  let detectedMinPrice = null;
  let detectedMaxPrice = null;
  let detectedMinRating = null;
  let detectedInStock = false;
  let preferTopRated = false;
  let preferBudget = false;

  // Between X and Y
  const betweenMatch = lower.match(/between\s+\$?(\d+(?:\.\d+)?)\s+(?:and|to|-)\s+\$?(\d+(?:\.\d+)?)/);
  if (betweenMatch) {
    detectedMinPrice = Number(betweenMatch[1]);
    detectedMaxPrice = Number(betweenMatch[2]);
  }

  // Under / below / <= X
  const maxMatch = lower.match(/(?:under|below|less\s+than|max|up\s+to|within|<=?)\s*\$?(\d+(?:\.\d+)?)/);
  if (maxMatch) {
    detectedMaxPrice = Number(maxMatch[1]);
  }

  // Over / above / >= X
  const minMatch = lower.match(/(?:over|above|more\s+than|at\s+least|min|>=?)\s*\$?(\d+(?:\.\d+)?)/);
  if (minMatch) {
    detectedMinPrice = Number(minMatch[1]);
  }

  // Around X
  const aroundMatch = lower.match(/(?:around|about|near)\s*\$?(\d+(?:\.\d+)?)/);
  if (aroundMatch && detectedMinPrice === null && detectedMaxPrice === null) {
    const target = Number(aroundMatch[1]);
    detectedMinPrice = Math.round(target * 0.7);
    detectedMaxPrice = Math.round(target * 1.3);
  }

  if (/\b(budget|cheap|affordable|inexpensive)\b/.test(lower)) {
    preferBudget = true;
    if (detectedMaxPrice === null) {
      detectedMaxPrice = 85;
    }
  }

  if (/\b(top\s*rated|best|highest\s*rated|popular|4\.5\+|5\s*star)\b/.test(lower)) {
    preferTopRated = true;
    detectedMinRating = 4.5;
  }

  if (/\b(in\s*stock|available|ready\s*to\s*ship)\b/.test(lower)) {
    detectedInStock = true;
  }

  const detectedUseCases = [];
  for (const [canonical, terms] of Object.entries(USE_CASE_SYNONYMS)) {
    if (terms.some((term) => lower.includes(term))) {
      detectedUseCases.push(canonical);
    }
  }

  const detectedAttributes = [];
  for (const [canonical, terms] of Object.entries(ATTRIBUTE_SYNONYMS)) {
    if (terms.some((term) => lower.includes(term))) {
      detectedAttributes.push(canonical);
    }
  }

  // Clean remaining meaningful keywords
  const stripped = lower
    .replace(/between\s+\$?\d+(?:\.\d+)?\s+(?:and|to|-)\s+\$?\d+(?:\.\d+)?/g, ' ')
    .replace(/(?:under|below|less\s+than|max|up\s+to|within|over|above|more\s+than|at\s+least|min|around|about|near|<=?|>=?)\s*\$?\d+(?:\.\d+)?/g, ' ')
    .replace(/\$?\d+(?:\.\d+)?/g, ' ')
    .replace(/[^a-z0-9-\s]/g, ' ');

  const keywords = Array.from(
    new Set(
      stripped
        .split(/\s+/)
        .map((token) => token.trim())
        .filter((token) => token.length >= 2 && !STOP_WORDS.has(token))
    )
  );

  const summaryChips = [];
  if (detectedMaxPrice !== null) summaryChips.push(`Max $${detectedMaxPrice}`);
  if (detectedMinPrice !== null) summaryChips.push(`Min $${detectedMinPrice}`);
  if (detectedMinRating !== null) summaryChips.push(`${detectedMinRating}★+ Rated`);
  if (detectedInStock) summaryChips.push('In Stock Only');
  detectedUseCases.forEach((uc) => summaryChips.push(`Use: ${uc.toUpperCase()}`));
  detectedAttributes.forEach((attr) => summaryChips.push(`Feature: ${attr}`));

  return {
    originalQuery: query,
    hasIntent: Boolean(query),
    detectedMinPrice,
    detectedMaxPrice,
    detectedMinRating,
    detectedInStock,
    preferTopRated,
    preferBudget,
    detectedUseCases,
    detectedAttributes,
    keywords,
    summaryChips
  };
}

function scoreAndExplainProduct(product, intent, explicitFilters = {}) {
  const reasons = [];
  let score = 0;

  const effectiveMaxPrice = explicitFilters.maxPrice ?? intent.detectedMaxPrice;
  const effectiveMinPrice = explicitFilters.minPrice ?? intent.detectedMinPrice;
  const effectiveMinRating = explicitFilters.minRating ?? intent.detectedMinRating;
  const effectiveInStock = explicitFilters.inStock || intent.detectedInStock;

  if (effectiveMaxPrice !== null && effectiveMaxPrice !== undefined && product.price > effectiveMaxPrice) {
    return null;
  }
  if (effectiveMinPrice !== null && effectiveMinPrice !== undefined && product.price < effectiveMinPrice) {
    return null;
  }
  if (effectiveMinRating !== null && effectiveMinRating !== undefined && product.ratingAvg < effectiveMinRating) {
    return null;
  }
  if (effectiveInStock && product.stock <= 0) {
    return null;
  }

  if (intent.detectedMaxPrice !== null && product.price <= intent.detectedMaxPrice) {
    score += 18;
    reasons.push(`Within $${intent.detectedMaxPrice} budget`);
  }

  const productUseCases = (product.useCases || []).map((u) => u.toLowerCase());
  const productTags = (product.tags || []).map((t) => t.toLowerCase());
  const specsText = Object.entries(product.specs || {})
    .map(([k, v]) => `${k} ${v}`)
    .join(' ')
    .toLowerCase();
  const searchableBlob = [
    product.name,
    product.brand,
    product.category,
    product.shortDescription,
    product.description,
    productUseCases.join(' '),
    productTags.join(' '),
    specsText
  ]
    .join(' ')
    .toLowerCase();

  // Use case matching
  for (const uc of intent.detectedUseCases) {
    const terms = USE_CASE_SYNONYMS[uc] || [uc];
    const matchedUseCase =
      productUseCases.some((pu) => pu.includes(uc) || terms.some((t) => pu.includes(t))) ||
      terms.some((t) => searchableBlob.includes(t));
    if (matchedUseCase) {
      score += 24;
      reasons.push(`Ideal for ${uc}`);
    }
  }

  // Attribute matching
  for (const attr of intent.detectedAttributes) {
    const terms = ATTRIBUTE_SYNONYMS[attr] || [attr];
    if (productTags.some((t) => t.includes(attr)) || terms.some((t) => searchableBlob.includes(t))) {
      score += 18;
      reasons.push(attr.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()));
    }
  }

  // Keyword matching
  let keywordHits = 0;
  for (const kw of intent.keywords) {
    if (product.name.toLowerCase().includes(kw)) {
      score += 22;
      keywordHits += 1;
    } else if (product.category.toLowerCase().includes(kw) || product.brand.toLowerCase().includes(kw)) {
      score += 16;
      keywordHits += 1;
    } else if (productTags.some((t) => t.includes(kw)) || productUseCases.some((u) => u.includes(kw))) {
      score += 14;
      keywordHits += 1;
    } else if (searchableBlob.includes(kw)) {
      score += 8;
      keywordHits += 1;
    }
  }

  // If user typed free-text keywords that were not just price/rating modifiers, require at least one text/use-case/attribute match
  const hasSpecificTerms =
    intent.keywords.length > 0 || intent.detectedUseCases.length > 0 || intent.detectedAttributes.length > 0;
  if (hasSpecificTerms && keywordHits === 0 && reasons.filter((r) => !r.startsWith('Within')).length === 0) {
    return null;
  }

  if (product.ratingAvg >= 4.6) {
    score += intent.preferTopRated ? 18 : 6;
    if (intent.preferTopRated || reasons.length < 3) {
      reasons.push(`${product.ratingAvg.toFixed(1)}★ Top Rated`);
    }
  }

  if (product.stock > 0 && product.stock <= 5) {
    reasons.push(`Only ${product.stock} left`);
  } else if (product.stock > 0 && intent.detectedInStock) {
    reasons.push('In Stock');
  }

  // Deduplicate reasons and cap at 3 concise chips
  const uniqueReasons = Array.from(new Set(reasons)).slice(0, 3);

  return {
    product,
    score: score + product.ratingAvg,
    matchReasons: uniqueReasons
  };
}

module.exports = {
  parseIntentQuery,
  scoreAndExplainProduct
};
