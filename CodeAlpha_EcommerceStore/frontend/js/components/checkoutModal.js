import { api } from '../api.js';
import { state } from '../state.js';
import {
  syncCartFromServer,
  loadOrders,
  loadAddresses,
  fetchProducts,
  setActiveView
} from '../actions.js';
import { escapeHtml, formatMoney, showToast } from '../utils.js';

export function openCheckoutModal() {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;

  if (state.cart.items.length === 0) {
    showToast('Your cart is empty.', 'info');
    return;
  }

  let selectedAddressId =
    state.addresses.find((a) => a.isDefault)?.id || state.addresses[0]?.id || 'new';
  let paymentMethod = 'UPI';
  let submitting = false;

  const draw = () => {
    const { items, summary } = state.cart;

    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="checkout-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true" aria-label="Checkout">
          <div class="modal-header">
            <div>
              <h2>Secure Checkout</h2>
              <p style="font-size:13px;color:var(--text-muted);">Server-side price &amp; inventory validation before confirming order.</p>
            </div>
            <button type="button" class="btn-icon" id="checkout-close-btn">✕</button>
          </div>

          <form id="checkout-form" class="two-col-grid">
            <div style="display:flex;flex-direction:column;gap:16px;">
              <div>
                <h3 style="font-size:15px;margin-bottom:8px;">1. Shipping Address</h3>
                ${
                  state.addresses.length > 0
                    ? `<div style="display:flex;flex-direction:column;gap:8px;margin-bottom:10px;">
                        ${state.addresses
                          .map(
                            (addr) => `
                            <label class="card" style="padding:10px 12px;display:flex;align-items:flex-start;gap:10px;cursor:pointer;border-color:${selectedAddressId === addr.id ? 'var(--brand-primary)' : 'var(--border-subtle)'};background:${selectedAddressId === addr.id ? 'var(--brand-primary-soft)' : 'var(--bg-surface)'};">
                              <input type="radio" name="addressChoice" value="${addr.id}" ${selectedAddressId === addr.id ? 'checked' : ''} style="margin-top:3px;" />
                              <div style="font-size:13px;">
                                <strong>${escapeHtml(addr.label)}</strong> — ${escapeHtml(addr.fullName)} (${escapeHtml(addr.phone)})<br/>
                                <span style="color:var(--text-secondary);">
                                  ${escapeHtml(addr.line1)}${addr.line2 ? `, ${escapeHtml(addr.line2)}` : ''}, ${escapeHtml(addr.city)}, ${escapeHtml(addr.state)} ${escapeHtml(addr.postalCode)}
                                </span>
                              </div>
                            </label>`
                          )
                          .join('')}
                        <label class="card" style="padding:10px 12px;display:flex;align-items:center;gap:10px;cursor:pointer;border-color:${selectedAddressId === 'new' ? 'var(--brand-primary)' : 'var(--border-subtle)'};">
                          <input type="radio" name="addressChoice" value="new" ${selectedAddressId === 'new' ? 'checked' : ''} />
                          <strong style="font-size:13px;">+ Deliver to a new address</strong>
                        </label>
                      </div>`
                    : ''
                }

                ${
                  selectedAddressId === 'new'
                    ? `<div class="card" style="padding:14px;display:grid;grid-template-columns:1fr 1fr;gap:10px;background:var(--bg-subtle);">
                        <div class="field-group">
                          <label class="field-label">Address Label</label>
                          <input class="input" name="label" value="Home" required />
                        </div>
                        <div class="field-group">
                          <label class="field-label">Full Name</label>
                          <input class="input" name="fullName" value="${escapeHtml(state.user?.name || '')}" required />
                        </div>
                        <div class="field-group">
                          <label class="field-label">Phone</label>
                          <input class="input" name="phone" placeholder="+91 98765 43210" required />
                        </div>
                        <div class="field-group">
                          <label class="field-label">Postal Code</label>
                          <input class="input" name="postalCode" placeholder="560038" required />
                        </div>
                        <div class="field-group" style="grid-column:span 2;">
                          <label class="field-label">Address Line 1</label>
                          <input class="input" name="line1" placeholder="Street, House/Flat No." required />
                        </div>
                        <div class="field-group">
                          <label class="field-label">City</label>
                          <input class="input" name="city" placeholder="Bengaluru" required />
                        </div>
                        <div class="field-group">
                          <label class="field-label">State</label>
                          <input class="input" name="state" placeholder="Karnataka" required />
                        </div>
                        <label style="grid-column:span 2;display:flex;align-items:center;gap:8px;font-size:13px;">
                          <input type="checkbox" name="saveAddress" checked />
                          Save this address to my account for future orders
                        </label>
                      </div>`
                    : ''
                }
              </div>

              <div>
                <h3 style="font-size:15px;margin-bottom:8px;">2. Payment Method (Simulated)</h3>
                <div style="display:flex;gap:8px;margin-bottom:10px;">
                  ${['UPI', 'Card', 'COD']
                    .map(
                      (m) => `
                    <button type="button" class="btn btn-sm ${paymentMethod === m ? 'btn-primary' : 'btn-secondary'}" data-pay-method="${m}">
                      ${m === 'COD' ? 'Cash on Delivery' : m}
                    </button>`
                    )
                    .join('')}
                </div>

                <div class="card" style="padding:12px 14px;background:var(--bg-subtle);">
                  ${
                    paymentMethod === 'UPI'
                      ? `<div class="field-group">
                          <label class="field-label">UPI ID</label>
                          <input class="input" name="upiId" value="alex@okaxis" placeholder="username@upi" required />
                          <span style="font-size:12px;color:var(--text-muted);">Simulated instant UPI approval — no real charge.</span>
                        </div>`
                      : paymentMethod === 'Card'
                        ? `<div class="field-group">
                            <label class="field-label">Test Card Number</label>
                            <input class="input" name="cardNumber" value="4242 4242 4242 4242" minlength="4" required />
                            <span style="font-size:12px;color:var(--text-muted);">Simulated card tokenization — no real charge.</span>
                          </div>`
                        : `<p style="font-size:13px;color:var(--text-secondary);">Pay via cash or UPI upon delivery. Order status starts as <strong>Confirmed</strong> with payment marked <strong>Pending on Delivery</strong>.</p>`
                  }
                </div>
              </div>
            </div>

            <div>
              <div class="card" style="padding:16px;background:var(--bg-subtle);">
                <h3 style="font-size:16px;margin-bottom:12px;">Order Summary</h3>
                <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;max-height:220px;overflow-y:auto;">
                  ${items
                    .map(
                      (item) => `
                      <div style="display:flex;justify-content:space-between;font-size:13px;gap:8px;">
                        <span>${escapeHtml(item.name)} × <strong>${item.quantity}</strong></span>
                        <span style="font-family:var(--font-mono);">${formatMoney(item.price * item.quantity)}</span>
                      </div>`
                    )
                    .join('')}
                </div>
                <div class="summary-line"><span>Subtotal</span><span>${formatMoney(summary.subtotal)}</span></div>
                <div class="summary-line"><span>Shipping</span><span>${summary.shippingFee === 0 ? 'FREE' : formatMoney(summary.shippingFee)}</span></div>
                <div class="summary-line"><span>Tax (8%)</span><span>${formatMoney(summary.tax)}</span></div>
                <div class="summary-total"><span>Total Payable</span><span style="font-family:var(--font-mono);">${formatMoney(summary.grandTotal)}</span></div>

                <button type="submit" class="btn btn-primary" style="width:100%;" ${submitting ? 'disabled' : ''}>
                  ${submitting ? 'Confirming Order...' : `Place Order (${formatMoney(summary.grandTotal)})`}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    `;

    const close = () => {
      modalRoot.innerHTML = '';
    };
    modalRoot.querySelector('#checkout-close-btn')?.addEventListener('click', close);
    modalRoot.querySelector('#checkout-backdrop')?.addEventListener('click', (e) => {
      if (e.target.id === 'checkout-backdrop') close();
    });

    modalRoot.querySelectorAll('input[name="addressChoice"]').forEach((radio) => {
      radio.addEventListener('change', (e) => {
        selectedAddressId = e.target.value === 'new' ? 'new' : Number(e.target.value);
        draw();
      });
    });

    modalRoot.querySelectorAll('[data-pay-method]').forEach((btn) => {
      btn.addEventListener('click', () => {
        paymentMethod = btn.dataset.payMethod;
        draw();
      });
    });

    modalRoot.querySelector('#checkout-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (submitting) return;
      submitting = true;

      const fd = new FormData(e.target);
      const body = {
        paymentMethod,
        paymentDetails: {
          upiId: fd.get('upiId') || '',
          cardNumber: fd.get('cardNumber') || ''
        }
      };

      if (selectedAddressId !== 'new') {
        body.addressId = selectedAddressId;
      } else {
        body.saveAddress = Boolean(fd.get('saveAddress'));
        body.shippingAddress = {
          label: fd.get('label'),
          fullName: fd.get('fullName'),
          phone: fd.get('phone'),
          line1: fd.get('line1'),
          city: fd.get('city'),
          state: fd.get('state'),
          postalCode: fd.get('postalCode'),
          country: 'India'
        };
      }

      try {
        const { order } = await api.createOrder(body);
        await Promise.all([syncCartFromServer(), loadOrders(), loadAddresses(), fetchProducts()]);
        showToast(`Order ${order.orderNumber} confirmed!`, 'success');
        close();
        setActiveView('orders');
      } catch (err) {
        submitting = false;
        showToast(err.message, 'error');
      }
    });
  };

  draw();
}
