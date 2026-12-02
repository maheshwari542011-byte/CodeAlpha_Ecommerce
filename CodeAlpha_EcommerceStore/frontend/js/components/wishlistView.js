import { api } from '../api.js';
import { state } from '../state.js';
import {
  moveWishlistToCart,
  toggleWishlist,
  loadAddresses,
  setActiveView
} from '../actions.js';
import { escapeHtml, formatMoney, showToast } from '../utils.js';

export function renderWishlistView(container, { onOpenAuth, onOpenProduct }) {
  if (!state.user) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>Sign in to manage Wishlist &amp; Saved Addresses</h3>
        <p>Bookmark favorite gear and store shipping addresses for instant checkout.</p>
        <button class="btn btn-primary" id="wl-signin-btn">Sign In</button>
      </div>
    `;
    container.querySelector('#wl-signin-btn')?.addEventListener('click', () => onOpenAuth());
    return;
  }

  container.innerHTML = `
    <div class="two-col-grid">
      <section>
        <h2 style="font-size:21px;margin-bottom:12px;">My Wishlist (${state.wishlist.length})</h2>
        ${
          state.wishlist.length === 0
            ? `<div class="empty-state">
                <h3>Your wishlist is empty</h3>
                <p>Click the heart icon on any product to save it here.</p>
                <button class="btn btn-primary" id="wl-browse-btn">Discover Products</button>
              </div>`
            : `<div style="display:flex;flex-direction:column;gap:12px;">
                ${state.wishlist
                  .map(
                    (p) => `
                  <div class="card" style="padding:14px;display:flex;align-items:center;justify-content:space-between;gap:14px;">
                    <div style="display:flex;align-items:center;gap:12px;cursor:pointer;" data-wl-open="${p.id}">
                      <img src="${escapeHtml(p.images?.[0] || '/assets/products/custom-front.svg')}" alt="" style="width:76px;height:58px;border-radius:8px;object-fit:cover;background:var(--bg-subtle);" />
                      <div>
                        <strong style="font-size:15px;">${escapeHtml(p.name)}</strong>
                        <div style="font-size:13px;color:var(--text-muted);">${escapeHtml(p.brand)} • ${p.stock > 0 ? `${p.stock} in stock` : 'Out of Stock'}</div>
                        <div style="font-family:var(--font-mono);font-weight:700;margin-top:2px;">${formatMoney(p.price)}</div>
                      </div>
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                      <button type="button" class="btn btn-primary btn-sm" data-wl-move="${p.id}" ${p.stock === 0 ? 'disabled' : ''}>Move to Cart</button>
                      <button type="button" class="btn btn-ghost btn-sm" data-wl-remove="${p.id}">Remove</button>
                    </div>
                  </div>`
                  )
                  .join('')}
              </div>`
        }
      </section>

      <section>
        <h2 style="font-size:21px;margin-bottom:12px;">Saved Shipping Addresses</h2>
        <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:16px;">
          ${
            state.addresses.length === 0
              ? '<p style="color:var(--text-muted);font-size:14px;">No saved addresses yet.</p>'
              : state.addresses
                  .map(
                    (addr) => `
                    <div class="card" style="padding:14px;">
                      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                        <div style="display:flex;align-items:center;gap:8px;">
                          <strong>${escapeHtml(addr.label)}</strong>
                          ${addr.isDefault ? '<span class="badge badge-indigo">Default</span>' : ''}
                        </div>
                        <div style="display:flex;gap:6px;">
                          ${!addr.isDefault ? `<button type="button" class="btn btn-ghost btn-sm" data-addr-default="${addr.id}">Set Default</button>` : ''}
                          <button type="button" class="btn btn-ghost btn-sm" style="color:var(--accent-rose);" data-addr-del="${addr.id}">Delete</button>
                        </div>
                      </div>
                      <div style="font-size:13.5px;color:var(--text-secondary);">
                        ${escapeHtml(addr.fullName)} • ${escapeHtml(addr.phone)}<br/>
                        ${escapeHtml(addr.line1)}${addr.line2 ? `, ${escapeHtml(addr.line2)}` : ''}<br/>
                        ${escapeHtml(addr.city)}, ${escapeHtml(addr.state)} ${escapeHtml(addr.postalCode)}, ${escapeHtml(addr.country)}
                      </div>
                    </div>`
                  )
                  .join('')
          }
        </div>

        <form id="new-address-form" class="card" style="padding:16px;display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <h3 style="grid-column:span 2;font-size:16px;">Add New Address</h3>
          <input class="input" name="label" placeholder="Label (Home, Office)" required />
          <input class="input" name="fullName" value="${escapeHtml(state.user.name)}" placeholder="Full Name" required />
          <input class="input" name="phone" placeholder="Phone Number" required />
          <input class="input" name="postalCode" placeholder="Postal Code" required />
          <input class="input" name="line1" placeholder="Street / Flat / Building" style="grid-column:span 2;" required />
          <input class="input" name="city" placeholder="City" required />
          <input class="input" name="state" placeholder="State" required />
          <label style="grid-column:span 2;display:flex;align-items:center;gap:8px;font-size:13px;">
            <input type="checkbox" name="isDefault" /> Set as default address
          </label>
          <button type="submit" class="btn btn-primary btn-sm" style="grid-column:span 2;">Save Address</button>
        </form>
      </section>
    </div>
  `;

  container.querySelector('#wl-browse-btn')?.addEventListener('click', () => setActiveView('shop'));
  container.querySelectorAll('[data-wl-open]').forEach((el) => {
    el.addEventListener('click', () => onOpenProduct(Number(el.dataset.wlOpen)));
  });
  container.querySelectorAll('[data-wl-move]').forEach((btn) => {
    btn.addEventListener('click', () => moveWishlistToCart(Number(btn.dataset.wlMove)));
  });
  container.querySelectorAll('[data-wl-remove]').forEach((btn) => {
    btn.addEventListener('click', () => toggleWishlist(Number(btn.dataset.wlRemove)));
  });

  container.querySelectorAll('[data-addr-default]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await api.setDefaultAddress(Number(btn.dataset.addrDefault));
        await loadAddresses();
        showToast('Default address updated.', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  container.querySelectorAll('[data-addr-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await api.deleteAddress(Number(btn.dataset.addrDel));
        await loadAddresses();
        showToast('Address removed.', 'info');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  container.querySelector('#new-address-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api.createAddress({
        label: fd.get('label'),
        fullName: fd.get('fullName'),
        phone: fd.get('phone'),
        postalCode: fd.get('postalCode'),
        line1: fd.get('line1'),
        city: fd.get('city'),
        state: fd.get('state'),
        isDefault: Boolean(fd.get('isDefault'))
      });
      await loadAddresses();
      showToast('Address saved!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}
