import { api } from '../api.js';
import { state } from '../state.js';
import {
  addToCart,
  toggleWishlist,
  toggleCompareProduct,
  fetchProducts
} from '../actions.js';
import { escapeHtml, formatMoney, formatDate, renderStars, showToast } from '../utils.js';

export async function openProductModal(productId, { onOpenAuth }) {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="pdp-backdrop">
      <div class="modal-card">
        <div class="skeleton" style="height:360px;"></div>
      </div>
    </div>
  `;

  try {
    const { product, reviews } = await api.getProduct(productId);
    renderModalContent(modalRoot, product, reviews, { onOpenAuth });
  } catch (err) {
    modalRoot.innerHTML = '';
    showToast(err.message || 'Failed to load product details.', 'error');
  }
}

function renderModalContent(modalRoot, product, reviews, { onOpenAuth }) {
  let activeImageIdx = 0;
  let qty = 1;

  const draw = () => {
    const isSaved = state.wishlist.some((w) => w.id === product.id);
    const isCompared = state.compareIds.includes(product.id);
    const images = product.images?.length ? product.images : ['/assets/products/custom-front.svg'];

    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="pdp-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true" aria-label="${escapeHtml(product.name)}">
          <div class="modal-header">
            <div>
              <span class="badge badge-indigo">${escapeHtml(product.category)}</span>
              <span class="badge badge-slate" style="margin-left:6px;">${escapeHtml(product.brand)}</span>
            </div>
            <button type="button" class="btn-icon" id="pdp-close-btn" aria-label="Close">✕</button>
          </div>

          <div class="pdp-grid">
            <div>
              <img class="pdp-main-img" id="pdp-stage" src="${escapeHtml(images[activeImageIdx])}" alt="${escapeHtml(product.name)}" />
              <div class="pdp-thumbs">
                ${images
                  .map(
                    (img, i) => `
                  <button type="button" class="pdp-thumb-btn ${i === activeImageIdx ? 'active' : ''}" data-thumb-idx="${i}">
                    <img src="${escapeHtml(img)}" alt="Angle ${i + 1}" />
                  </button>`
                  )
                  .join('')}
              </div>

              <div style="margin-top:16px;">
                <h4 style="font-size:14px;margin-bottom:8px;">Ideal Use Cases</h4>
                <div style="display:flex;flex-wrap:wrap;gap:6px;">
                  ${(product.useCases || []).map((u) => `<span class="badge badge-emerald">${escapeHtml(u.toUpperCase())}</span>`).join('')}
                  ${(product.tags || []).map((t) => `<span class="badge badge-slate">#${escapeHtml(t)}</span>`).join('')}
                </div>
              </div>
            </div>

            <div style="display:flex;flex-direction:column;gap:12px;">
              <h2 style="font-size:23px;">${escapeHtml(product.name)}</h2>
              <div style="display:flex;align-items:center;gap:10px;font-size:14px;">
                <span style="color:#d97706;font-weight:700;">${renderStars(product.ratingAvg)}</span>
                <span><strong>${Number(product.ratingAvg).toFixed(1)}</strong> (${product.reviewCount} reviews)</span>
                <span>•</span>
                <span class="badge ${product.stock > 0 ? 'badge-emerald' : 'badge-rose'}">
                  ${product.stock > 0 ? `${product.stock} units in stock` : 'Out of Stock'}
                </span>
              </div>

              <div class="price-row" style="padding-top:0;">
                <span class="price-now" style="font-size:24px;">${formatMoney(product.price)}</span>
                ${product.originalPrice ? `<span class="price-was">${formatMoney(product.originalPrice)}</span>` : ''}
              </div>

              <p style="color:var(--text-secondary);font-size:14px;">${escapeHtml(product.description)}</p>

              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:8px 0;">
                <div class="qty-stepper">
                  <button type="button" id="pdp-qty-dec">−</button>
                  <span id="pdp-qty-val">${qty}</span>
                  <button type="button" id="pdp-qty-inc">+</button>
                </div>
                <button type="button" class="btn btn-primary" id="pdp-add-cart" ${product.stock === 0 ? 'disabled' : ''}>
                  ${product.stock === 0 ? 'Out of Stock' : 'Add to Cart'}
                </button>
                <button type="button" class="btn btn-secondary" id="pdp-wishlist-btn">
                  ${isSaved ? '♥ Wishlisted' : '♡ Wishlist'}
                </button>
                <button type="button" class="btn btn-secondary" id="pdp-compare-btn">
                  ${isCompared ? '✓ Comparing' : '+ Compare'}
                </button>
              </div>

              <div>
                <h4 style="font-size:14px;">Technical Specifications</h4>
                <table class="specs-table">
                  <tbody>
                    ${Object.entries(product.specs || {})
                      .map(
                        ([k, v]) => `
                        <tr>
                          <th>${escapeHtml(k)}</th>
                          <td>${escapeHtml(String(v))}</td>
                        </tr>`
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <hr style="border:none;border-top:1px solid var(--border-subtle);margin:24px 0 18px;" />

          <div class="two-col-grid">
            <div>
              <h3 style="font-size:17px;margin-bottom:12px;">Customer Reviews (${reviews.length})</h3>
              ${
                reviews.length === 0
                  ? '<p style="color:var(--text-muted);font-size:14px;">No reviews yet. Be the first to review!</p>'
                  : `<div style="display:flex;flex-direction:column;gap:10px;">
                      ${reviews
                        .map(
                          (r) => `
                          <div class="card" style="padding:12px 14px;background:var(--bg-subtle);">
                            <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px;">
                              <strong>${escapeHtml(r.author_name)}</strong>
                              <span style="color:#d97706;">${renderStars(r.rating)}</span>
                            </div>
                            <div style="font-weight:600;font-size:14px;margin-bottom:2px;">${escapeHtml(r.title)}</div>
                            <p style="font-size:13px;color:var(--text-secondary);">${escapeHtml(r.comment)}</p>
                            <div style="font-size:11.5px;color:var(--text-muted);margin-top:4px;">${formatDate(r.created_at)}</div>
                          </div>`
                        )
                        .join('')}
                    </div>`
              }
            </div>

            <div>
              <h3 style="font-size:17px;margin-bottom:12px;">Write a Review</h3>
              ${
                state.user
                  ? `<form id="pdp-review-form" style="display:flex;flex-direction:column;gap:10px;">
                      <div class="field-group">
                        <label class="field-label" for="rev-rating">Rating</label>
                        <select id="rev-rating" class="select">
                          <option value="5">5 ★ — Excellent</option>
                          <option value="4">4 ★ — Very Good</option>
                          <option value="3">3 ★ — Good</option>
                          <option value="2">2 ★ — Fair</option>
                          <option value="1">1 ★ — Poor</option>
                        </select>
                      </div>
                      <div class="field-group">
                        <label class="field-label" for="rev-title">Headline</label>
                        <input id="rev-title" class="input" required minlength="3" placeholder="Summarize your experience" />
                      </div>
                      <div class="field-group">
                        <label class="field-label" for="rev-comment">Review</label>
                        <textarea id="rev-comment" class="textarea" rows="3" required minlength="5" placeholder="What stood out?"></textarea>
                      </div>
                      <button type="submit" class="btn btn-primary btn-sm">Submit Review</button>
                    </form>`
                  : `<div class="card" style="padding:16px;background:var(--bg-subtle);">
                      <p style="font-size:13.5px;color:var(--text-secondary);margin-bottom:10px;">Sign in to share your verified review.</p>
                      <button type="button" class="btn btn-primary btn-sm" id="pdp-signin-review">Sign In to Review</button>
                    </div>`
              }
            </div>
          </div>
        </div>
      </div>
    `;

    const closeModal = () => {
      modalRoot.innerHTML = '';
    };

    modalRoot.querySelector('#pdp-close-btn')?.addEventListener('click', closeModal);
    modalRoot.querySelector('#pdp-backdrop')?.addEventListener('click', (e) => {
      if (e.target.id === 'pdp-backdrop') closeModal();
    });

    modalRoot.querySelectorAll('[data-thumb-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeImageIdx = Number(btn.dataset.thumbIdx);
        draw();
      });
    });

    modalRoot.querySelector('#pdp-qty-dec')?.addEventListener('click', () => {
      qty = Math.max(1, qty - 1);
      modalRoot.querySelector('#pdp-qty-val').textContent = String(qty);
    });
    modalRoot.querySelector('#pdp-qty-inc')?.addEventListener('click', () => {
      qty = Math.min(Math.max(1, product.stock), qty + 1);
      modalRoot.querySelector('#pdp-qty-val').textContent = String(qty);
    });

    modalRoot.querySelector('#pdp-add-cart')?.addEventListener('click', async () => {
      await addToCart(product, qty);
    });

    modalRoot.querySelector('#pdp-wishlist-btn')?.addEventListener('click', async () => {
      await toggleWishlist(product.id, () => {
        closeModal();
        onOpenAuth();
      });
      draw();
    });

    modalRoot.querySelector('#pdp-compare-btn')?.addEventListener('click', () => {
      toggleCompareProduct(product.id);
      draw();
    });

    modalRoot.querySelector('#pdp-signin-review')?.addEventListener('click', () => {
      closeModal();
      onOpenAuth();
    });

    modalRoot.querySelector('#pdp-review-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const rating = Number(modalRoot.querySelector('#rev-rating').value);
        const title = modalRoot.querySelector('#rev-title').value.trim();
        const comment = modalRoot.querySelector('#rev-comment').value.trim();
        const updated = await api.submitReview(product.id, { rating, title, comment });
        product = updated.product;
        reviews = updated.reviews;
        showToast('Review published!', 'success');
        fetchProducts();
        draw();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  };

  draw();
}
