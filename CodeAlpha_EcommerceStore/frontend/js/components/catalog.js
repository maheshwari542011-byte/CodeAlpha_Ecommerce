import { state } from '../state.js';
import {
  fetchProducts,
  addToCart,
  toggleWishlist,
  toggleCompareProduct
} from '../actions.js';
import { escapeHtml, formatMoney, renderStars } from '../utils.js';

const INTENT_EXAMPLES = [
  'wireless headphones under $150 for travel',
  'ergonomic wfh setup under $90',
  'top rated coding mechanical keyboard',
  'budget gift under $60'
];

export function renderCatalog(container, { onOpenProduct, onOpenAuth }) {
  const categories = ['All', ...(state.categories || [])];
  const wishlistSet = new Set(state.wishlist.map((w) => w.id));
  const compareSet = new Set(state.compareIds);

  const intentBannerHtml =
    state.intent?.hasIntent && state.filters.q
      ? `
      <div class="intent-banner">
        <div class="intent-chips-row">
          <strong>Smart Finder understood:</strong>
          ${
            state.intent.summaryChips.length > 0
              ? state.intent.summaryChips
                  .map((c) => `<span class="badge badge-indigo">${escapeHtml(c)}</span>`)
                  .join('')
              : `<span class="badge badge-indigo">Keyword match: "${escapeHtml(state.intent.originalQuery)}"</span>`
          }
          <span style="color:var(--text-muted);margin-left:6px;">(${state.products.length} match${state.products.length === 1 ? '' : 'es'})</span>
        </div>
        <button class="btn btn-sm btn-secondary" id="reset-intent-btn">Clear Smart Query</button>
      </div>`
      : '';

  const skeletonHtml = Array.from({ length: 6 })
    .map(
      () => `
      <div class="card" style="padding:14px;display:flex;flex-direction:column;gap:12px;">
        <div class="skeleton" style="height:180px;"></div>
        <div class="skeleton" style="height:18px;width:70%;"></div>
        <div class="skeleton" style="height:14px;width:90%;"></div>
        <div class="skeleton" style="height:34px;width:100%;"></div>
      </div>`
    )
    .join('');

  const productsHtml = state.products
    .map((p) => {
      const isSaved = wishlistSet.has(p.id);
      const isCompared = compareSet.has(p.id);
      const discount =
        p.originalPrice && p.originalPrice > p.price
          ? Math.round(((p.originalPrice - p.price) / p.originalPrice) * 100)
          : 0;
      const stockBadge =
        p.stock === 0
          ? '<span class="badge badge-rose">Out of Stock</span>'
          : p.stock <= 5
            ? `<span class="badge badge-amber">Only ${p.stock} left</span>`
            : '<span class="badge badge-emerald">In Stock</span>';

      return `
        <article class="card product-card">
          <div class="product-media" data-open-product="${p.id}">
            <img src="${escapeHtml(p.images?.[0] || '/assets/products/custom-front.svg')}" alt="${escapeHtml(p.name)}" loading="lazy" />
            <div class="media-top-badges">
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                ${discount > 0 ? `<span class="badge badge-rose">-${discount}%</span>` : ''}
                ${stockBadge}
              </div>
              <button
                type="button"
                class="wishlist-btn ${isSaved ? 'saved' : ''}"
                data-toggle-wishlist="${p.id}"
                title="${isSaved ? 'Remove from wishlist' : 'Save to wishlist'}"
                aria-label="Toggle wishlist"
              >${isSaved ? '♥' : '♡'}</button>
            </div>
          </div>

          <div class="product-body">
            <div class="product-meta-row">
              <span>${escapeHtml(p.brand)} • ${escapeHtml(p.category)}</span>
              <span title="${p.ratingAvg} out of 5">
                <span style="color:#d97706;">★</span> ${Number(p.ratingAvg).toFixed(1)} (${p.reviewCount})
              </span>
            </div>

            <h3 class="product-title" data-open-product="${p.id}">${escapeHtml(p.name)}</h3>
            <p class="product-short">${escapeHtml(p.shortDescription)}</p>

            ${
              p.matchReasons?.length
                ? `<div class="match-reasons">
                    ${p.matchReasons
                      .map((r) => `<span class="match-reason-tag">✓ ${escapeHtml(r)}</span>`)
                      .join('')}
                  </div>`
                : ''
            }

            <div class="price-row">
              <span class="price-now">${formatMoney(p.price)}</span>
              ${p.originalPrice ? `<span class="price-was">${formatMoney(p.originalPrice)}</span>` : ''}
            </div>

            <div class="card-actions-row">
              <button
                type="button"
                class="btn btn-primary btn-sm"
                data-add-cart="${p.id}"
                ${p.stock === 0 ? 'disabled' : ''}
              >
                ${p.stock === 0 ? 'Sold Out' : 'Add to Cart'}
              </button>
              <button
                type="button"
                class="compare-toggle ${isCompared ? 'selected' : ''}"
                data-toggle-compare="${p.id}"
                title="Compare up to 3 products"
              >
                ${isCompared ? '✓ Comparing' : '+ Compare'}
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  container.innerHTML = `
    <section class="finder-hero">
      <div>
        <h1>Shop Smarter with Intent-Based Discovery</h1>
        <p>Describe your budget, use-case, or gear specs — or filter and compare up to 3 products side-by-side.</p>
      </div>
      <div class="intent-prompts">
        ${INTENT_EXAMPLES.map(
          (ex) => `<button type="button" class="intent-chip" data-intent-example="${escapeHtml(ex)}">✦ "${escapeHtml(ex)}"</button>`
        ).join('')}
      </div>
    </section>

    <section class="card filter-bar" aria-label="Catalog filters">
      <div class="category-pills">
        ${categories
          .map(
            (cat) => `
            <button
              type="button"
              class="cat-pill ${state.filters.category === cat ? 'active' : ''}"
              data-category="${escapeHtml(cat)}"
            >${escapeHtml(cat)}</button>`
          )
          .join('')}
      </div>

      <div class="filter-controls">
        <input type="number" class="input input-mini" id="filter-min-price" placeholder="Min $" min="0" value="${escapeHtml(state.filters.minPrice)}" />
        <input type="number" class="input input-mini" id="filter-max-price" placeholder="Max $" min="0" value="${escapeHtml(state.filters.maxPrice)}" />
        <select class="select select-mini" id="filter-rating" aria-label="Minimum rating">
          <option value="" ${!state.filters.minRating ? 'selected' : ''}>Any Rating</option>
          <option value="4" ${state.filters.minRating === '4' ? 'selected' : ''}>4.0★ &amp; up</option>
          <option value="4.5" ${state.filters.minRating === '4.5' ? 'selected' : ''}>4.5★ &amp; up</option>
          <option value="4.8" ${state.filters.minRating === '4.8' ? 'selected' : ''}>4.8★ &amp; up</option>
        </select>
        <label style="display:inline-flex;align-items:center;gap:5px;font-size:13px;font-weight:600;">
          <input type="checkbox" id="filter-instock" ${state.filters.inStock ? 'checked' : ''} />
          In Stock
        </label>
        <select class="select select-mini" id="filter-sort" aria-label="Sort products">
          <option value="relevance" ${state.filters.sort === 'relevance' ? 'selected' : ''}>Sort: Smart Relevance</option>
          <option value="price_asc" ${state.filters.sort === 'price_asc' ? 'selected' : ''}>Price: Low to High</option>
          <option value="price_desc" ${state.filters.sort === 'price_desc' ? 'selected' : ''}>Price: High to Low</option>
          <option value="rating" ${state.filters.sort === 'rating' ? 'selected' : ''}>Top Customer Rated</option>
          <option value="newest" ${state.filters.sort === 'newest' ? 'selected' : ''}>Newest Arrivals</option>
        </select>
        <button type="button" class="btn btn-ghost btn-sm" id="apply-price-btn">Apply</button>
      </div>
    </section>

    ${intentBannerHtml}

    ${
      state.loadingProducts
        ? `<div class="product-grid">${skeletonHtml}</div>`
        : state.products.length === 0
          ? `<div class="empty-state">
              <h3>No matching gear found</h3>
              <p>Try loosening your price ceiling or clearing one of the active filters.</p>
              <button class="btn btn-primary" id="clear-all-filters-btn">Reset All Filters</button>
            </div>`
          : `<div class="product-grid">${productsHtml}</div>`
    }
  `;

  container.querySelectorAll('[data-intent-example]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.filters.q = btn.dataset.intentExample;
      const headerInput = document.getElementById('header-search-input');
      if (headerInput) headerInput.value = state.filters.q;
      fetchProducts();
    });
  });

  container.querySelector('#reset-intent-btn')?.addEventListener('click', () => {
    state.filters.q = '';
    const headerInput = document.getElementById('header-search-input');
    if (headerInput) headerInput.value = '';
    fetchProducts();
  });

  container.querySelectorAll('[data-category]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.filters.category = btn.dataset.category;
      fetchProducts();
    });
  });

  const applyFilterControls = () => {
    state.filters.minPrice = container.querySelector('#filter-min-price').value.trim();
    state.filters.maxPrice = container.querySelector('#filter-max-price').value.trim();
    state.filters.minRating = container.querySelector('#filter-rating').value;
    state.filters.inStock = container.querySelector('#filter-instock').checked;
    state.filters.sort = container.querySelector('#filter-sort').value;
    fetchProducts();
  };

  container.querySelector('#apply-price-btn')?.addEventListener('click', applyFilterControls);
  container.querySelector('#filter-rating')?.addEventListener('change', applyFilterControls);
  container.querySelector('#filter-instock')?.addEventListener('change', applyFilterControls);
  container.querySelector('#filter-sort')?.addEventListener('change', applyFilterControls);

  container.querySelector('#clear-all-filters-btn')?.addEventListener('click', () => {
    state.filters = {
      q: '',
      category: 'All',
      minPrice: '',
      maxPrice: '',
      minRating: '',
      inStock: false,
      sort: 'relevance'
    };
    const headerInput = document.getElementById('header-search-input');
    if (headerInput) headerInput.value = '';
    fetchProducts();
  });

  container.querySelectorAll('[data-open-product]').forEach((el) => {
    el.addEventListener('click', () => onOpenProduct(Number(el.dataset.openProduct)));
  });

  container.querySelectorAll('[data-add-cart]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = Number(btn.dataset.addCart);
      const product = state.products.find((p) => p.id === pid);
      if (product) addToCart(product, 1);
    });
  });

  container.querySelectorAll('[data-toggle-wishlist]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleWishlist(Number(btn.dataset.toggleWishlist), onOpenAuth);
    });
  });

  container.querySelectorAll('[data-toggle-compare]').forEach((btn) => {
    btn.addEventListener('click', () => toggleCompareProduct(Number(btn.dataset.toggleCompare)));
  });
}
