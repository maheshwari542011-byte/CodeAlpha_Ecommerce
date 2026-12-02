import { state } from '../state.js';
import {
  openCartDrawer,
  updateCartQty,
  saveItemForLater,
  moveSavedItemToCart,
  removeCartItem
} from '../actions.js';
import { escapeHtml, formatMoney } from '../utils.js';

export function renderCartDrawer({ onProceedCheckout, onOpenAuth }) {
  const root = document.getElementById('cart-drawer-root');
  if (!root) return;

  if (!state.cartDrawerOpen) {
    root.innerHTML = '';
    return;
  }

  const { items, savedItems, summary } = state.cart;

  const shippingMessage =
    summary.subtotal === 0
      ? `Add ${formatMoney(summary.freeShippingThreshold)} of gear to unlock FREE Express Shipping.`
      : summary.qualifiesForFreeShipping
        ? 'You unlocked <strong>FREE Express Shipping</strong>!'
        : `Add <strong>${formatMoney(summary.amountToFreeShipping)}</strong> more for <strong>FREE Express Shipping</strong>.`;

  root.innerHTML = `
    <div class="drawer-backdrop" id="cart-drawer-backdrop">
      <aside class="drawer-panel" role="dialog" aria-modal="true" aria-label="Shopping Cart">
        <div class="drawer-header">
          <div>
            <h2 style="font-size:18px;">Your Cart (${summary.itemCount})</h2>
            <span style="font-size:12px;color:var(--text-muted);">
              ${state.user ? 'Synced to your account' : 'Guest cart (syncs on sign-in)'}
            </span>
          </div>
          <button type="button" class="btn-icon" id="close-cart-btn" aria-label="Close cart">✕</button>
        </div>

        <div class="shipping-meter">
          <div>${shippingMessage}</div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${summary.freeShippingProgress}%;"></div>
          </div>
        </div>

        <div class="drawer-body">
          ${
            items.length === 0
              ? `<div class="empty-state" style="padding:28px 16px;">
                  <h3>Your cart is empty</h3>
                  <p>Explore the catalog or move saved items back into your cart.</p>
                </div>`
              : items
                  .map(
                    (item) => `
                  <div class="cart-item-row">
                    <img src="${escapeHtml(item.image || '/assets/products/custom-front.svg')}" alt="${escapeHtml(item.name)}" />
                    <div>
                      <div style="display:flex;justify-content:space-between;gap:8px;">
                        <strong style="font-size:14px;">${escapeHtml(item.name)}</strong>
                        <span style="font-family:var(--font-mono);font-weight:700;">${formatMoney(item.price * item.quantity)}</span>
                      </div>
                      <div style="font-size:12px;color:var(--text-muted);margin:2px 0 8px;">
                        ${formatMoney(item.price)} each • ${item.stock} in stock
                      </div>
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                        <div class="qty-stepper">
                          <button type="button" data-cart-dec="${item.productId}" data-qty="${item.quantity}">−</button>
                          <span>${item.quantity}</span>
                          <button type="button" data-cart-inc="${item.productId}" data-qty="${item.quantity}">+</button>
                        </div>
                        <div style="display:flex;gap:6px;">
                          <button type="button" class="btn btn-ghost btn-sm" data-save-later="${item.productId}">Save for later</button>
                          <button type="button" class="btn btn-ghost btn-sm" style="color:var(--accent-rose);" data-remove-cart="${item.productId}">Remove</button>
                        </div>
                      </div>
                    </div>
                  </div>`
                  )
                  .join('')
          }

          ${
            savedItems.length > 0
              ? `<div style="margin-top:8px;">
                  <h4 style="font-size:13px;text-transform:uppercase;letter-spacing:0.04em;color:var(--text-muted);margin-bottom:10px;">
                    Saved for Later (${savedItems.length})
                  </h4>
                  <div style="display:flex;flex-direction:column;gap:10px;">
                    ${savedItems
                      .map(
                        (s) => `
                        <div class="card" style="padding:10px;display:flex;align-items:center;justify-content:space-between;gap:10px;background:var(--bg-subtle);">
                          <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                            <img src="${escapeHtml(s.image || '/assets/products/custom-front.svg')}" alt="" style="width:48px;height:38px;border-radius:6px;object-fit:cover;" />
                            <div style="min-width:0;">
                              <div style="font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(s.name)}</div>
                              <div style="font-size:12px;font-family:var(--font-mono);color:var(--text-secondary);">${formatMoney(s.price)}</div>
                            </div>
                          </div>
                          <div style="display:flex;gap:4px;">
                            <button type="button" class="btn btn-secondary btn-sm" data-move-cart="${s.productId}">Move to Cart</button>
                            <button type="button" class="btn btn-ghost btn-sm" data-remove-saved="${s.productId}">✕</button>
                          </div>
                        </div>`
                      )
                      .join('')}
                  </div>
                </div>`
              : ''
          }
        </div>

        <div class="drawer-footer">
          <div class="summary-line"><span>Subtotal</span><span>${formatMoney(summary.subtotal)}</span></div>
          <div class="summary-line">
            <span>Shipping</span>
            <span>${summary.subtotal === 0 ? '$0.00' : summary.shippingFee === 0 ? '<strong style="color:var(--accent-emerald);">FREE</strong>' : formatMoney(summary.shippingFee)}</span>
          </div>
          <div class="summary-line"><span>Estimated Tax (8%)</span><span>${formatMoney(summary.tax)}</span></div>
          <div class="summary-total"><span>Grand Total</span><span style="font-family:var(--font-mono);">${formatMoney(summary.grandTotal)}</span></div>
          <button type="button" class="btn btn-primary" style="width:100%;" id="checkout-cta-btn" ${items.length === 0 ? 'disabled' : ''}>
            ${state.user ? 'Proceed to Checkout' : 'Sign In & Checkout'}
          </button>
        </div>
      </aside>
    </div>
  `;

  root.querySelector('#close-cart-btn')?.addEventListener('click', () => openCartDrawer(false));
  root.querySelector('#cart-drawer-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'cart-drawer-backdrop') openCartDrawer(false);
  });

  root.querySelectorAll('[data-cart-dec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      updateCartQty(Number(btn.dataset.cartDec), Number(btn.dataset.qty) - 1);
    });
  });
  root.querySelectorAll('[data-cart-inc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      updateCartQty(Number(btn.dataset.cartInc), Number(btn.dataset.qty) + 1);
    });
  });
  root.querySelectorAll('[data-save-later]').forEach((btn) => {
    btn.addEventListener('click', () => saveItemForLater(Number(btn.dataset.saveLater)));
  });
  root.querySelectorAll('[data-move-cart]').forEach((btn) => {
    btn.addEventListener('click', () => moveSavedItemToCart(Number(btn.dataset.moveCart)));
  });
  root.querySelectorAll('[data-remove-cart]').forEach((btn) => {
    btn.addEventListener('click', () => removeCartItem(Number(btn.dataset.removeCart), 'active'));
  });
  root.querySelectorAll('[data-remove-saved]').forEach((btn) => {
    btn.addEventListener('click', () => removeCartItem(Number(btn.dataset.removeSaved), 'saved'));
  });

  root.querySelector('#checkout-cta-btn')?.addEventListener('click', () => {
    openCartDrawer(false);
    if (!state.user) {
      onOpenAuth({ afterLogin: onProceedCheckout });
      return;
    }
    onProceedCheckout();
  });
}
