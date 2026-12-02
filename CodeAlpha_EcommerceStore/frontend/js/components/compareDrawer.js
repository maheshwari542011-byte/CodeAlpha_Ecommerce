import { api } from '../api.js';
import { state } from '../state.js';
import { toggleCompareProduct, clearCompare, addToCart } from '../actions.js';
import { escapeHtml, formatMoney, showToast } from '../utils.js';

export function renderCompareTray() {
  const root = document.getElementById('compare-tray-root');
  if (!root) return;

  if (state.compareIds.length === 0) {
    root.innerHTML = '';
    return;
  }

  const lookupPool = state.allProductsCache.length > 0 ? state.allProductsCache : state.products;
  const selectedProducts = state.compareIds
    .map((id) => lookupPool.find((p) => p.id === id) || state.products.find((p) => p.id === id))
    .filter(Boolean);

  root.innerHTML = `
    <div class="compare-tray" role="region" aria-label="Product comparison tray">
      <div class="compare-tray-items">
        ${selectedProducts
          .map(
            (p) => `
          <div class="compare-thumb">
            <img src="${escapeHtml(p.images?.[0] || '/assets/products/custom-front.svg')}" alt="" />
            <span>${escapeHtml(p.name)}</span>
            <button type="button" data-remove-compare="${p.id}" aria-label="Remove from compare">✕</button>
          </div>`
          )
          .join('')}
      </div>
      <div style="display:flex;align-items:center;gap:8px;">
        <button type="button" class="btn btn-primary btn-sm" id="open-compare-modal-btn" ${selectedProducts.length < 2 ? 'disabled' : ''}>
          Compare (${selectedProducts.length}/3)
        </button>
        <button type="button" class="btn btn-ghost btn-sm" style="color:#cbd5e1;" id="clear-compare-btn">Clear</button>
      </div>
    </div>
  `;

  root.querySelectorAll('[data-remove-compare]').forEach((btn) => {
    btn.addEventListener('click', () => toggleCompareProduct(Number(btn.dataset.removeCompare)));
  });
  root.querySelector('#clear-compare-btn')?.addEventListener('click', clearCompare);
  root.querySelector('#open-compare-modal-btn')?.addEventListener('click', openCompareModal);
}

export async function openCompareModal() {
  if (state.compareIds.length < 2) {
    showToast('Select at least 2 products to compare.', 'info');
    return;
  }

  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;

  try {
    const { products, specKeys } = await api.compareProducts(state.compareIds);
    const minPrice = Math.min(...products.map((p) => p.price));
    const maxRating = Math.max(...products.map((p) => p.ratingAvg));

    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="compare-backdrop">
        <div class="modal-card modal-card-xl" role="dialog" aria-modal="true" aria-label="Product comparison">
          <div class="modal-header">
            <div>
              <h2>Side-by-Side Product Comparison</h2>
              <p style="font-size:13px;color:var(--text-muted);">Best price and highest customer rating are highlighted automatically.</p>
            </div>
            <button type="button" class="btn-icon" id="compare-close-btn">✕</button>
          </div>

          <div class="compare-table-wrap">
            <table class="compare-table">
              <thead>
                <tr>
                  <th>Attribute</th>
                  ${products
                    .map(
                      (p) => `
                    <th>
                      <img src="${escapeHtml(p.images?.[0] || '')}" alt="" style="width:120px;height:86px;object-fit:cover;border-radius:8px;margin-bottom:8px;" />
                      <div style="font-size:14px;">${escapeHtml(p.name)}</div>
                      <div style="font-size:12px;color:var(--text-muted);font-weight:500;">${escapeHtml(p.brand)}</div>
                    </th>`
                    )
                    .join('')}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th>Price</th>
                  ${products
                    .map(
                      (p) => `
                    <td class="${p.price === minPrice ? 'highlight-best' : ''}" style="font-family:var(--font-mono);">
                      ${formatMoney(p.price)} ${p.price === minPrice ? '<span class="badge badge-emerald" style="margin-left:4px;">Best Value</span>' : ''}
                    </td>`
                    )
                    .join('')}
                </tr>
                <tr>
                  <th>Customer Rating</th>
                  ${products
                    .map(
                      (p) => `
                    <td class="${p.ratingAvg === maxRating ? 'highlight-best' : ''}">
                      ★ ${p.ratingAvg.toFixed(1)} (${p.reviewCount} reviews)
                    </td>`
                    )
                    .join('')}
                </tr>
                <tr>
                  <th>Stock Availability</th>
                  ${products
                    .map(
                      (p) => `
                    <td>
                      <span class="badge ${p.stock > 0 ? 'badge-emerald' : 'badge-rose'}">
                        ${p.stock > 0 ? `${p.stock} Available` : 'Out of Stock'}
                      </span>
                    </td>`
                    )
                    .join('')}
                </tr>
                <tr>
                  <th>Best Use Cases</th>
                  ${products
                    .map(
                      (p) => `<td>${(p.useCases || []).map((u) => escapeHtml(u.toUpperCase())).join(', ') || '—'}</td>`
                    )
                    .join('')}
                </tr>
                ${specKeys
                  .map(
                    (key) => `
                  <tr>
                    <th>${escapeHtml(key)}</th>
                    ${products
                      .map((p) => `<td>${escapeHtml(String(p.specs?.[key] ?? '—'))}</td>`)
                      .join('')}
                  </tr>`
                  )
                  .join('')}
                <tr>
                  <th>Action</th>
                  ${products
                    .map(
                      (p) => `
                    <td>
                      <button type="button" class="btn btn-primary btn-sm" data-cmp-add="${p.id}" ${p.stock === 0 ? 'disabled' : ''}>
                        ${p.stock === 0 ? 'Out of Stock' : 'Add to Cart'}
                      </button>
                    </td>`
                    )
                    .join('')}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    const close = () => {
      modalRoot.innerHTML = '';
    };
    modalRoot.querySelector('#compare-close-btn')?.addEventListener('click', close);
    modalRoot.querySelector('#compare-backdrop')?.addEventListener('click', (e) => {
      if (e.target.id === 'compare-backdrop') close();
    });
    modalRoot.querySelectorAll('[data-cmp-add]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const product = products.find((p) => p.id === Number(btn.dataset.cmpAdd));
        if (product) addToCart(product, 1);
      });
    });
  } catch (err) {
    showToast(err.message, 'error');
  }
}
