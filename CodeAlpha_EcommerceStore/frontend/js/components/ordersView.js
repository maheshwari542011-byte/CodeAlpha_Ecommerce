import { api } from '../api.js';
import { state } from '../state.js';
import { loadOrders, fetchProducts, setActiveView } from '../actions.js';
import { escapeHtml, formatMoney, formatDateTime, showToast } from '../utils.js';

const STEPS = ['Confirmed', 'Packed', 'Shipped', 'Delivered'];

function statusBadgeClass(status) {
  switch (status) {
    case 'Delivered':
      return 'badge-emerald';
    case 'Cancelled':
      return 'badge-rose';
    case 'Shipped':
      return 'badge-indigo';
    default:
      return 'badge-amber';
  }
}

export function renderOrdersView(container, { onOpenAuth }) {
  if (!state.user) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>Sign in to view your orders</h3>
        <p>Track shipments, download receipts, or manage active orders.</p>
        <button class="btn btn-primary" id="orders-signin-btn">Sign In</button>
      </div>
    `;
    container.querySelector('#orders-signin-btn')?.addEventListener('click', () => onOpenAuth());
    return;
  }

  if (state.orders.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>No orders placed yet</h3>
        <p>Once you place an order, you can track its 4-stage lifecycle and download receipts here.</p>
        <button class="btn btn-primary" id="orders-browse-btn">Browse Catalog</button>
      </div>
    `;
    container.querySelector('#orders-browse-btn')?.addEventListener('click', () => setActiveView('shop'));
    return;
  }

  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;flex-wrap:wrap;gap:10px;">
      <div>
        <h2 style="font-size:22px;">My Orders &amp; Visual Tracking</h2>
        <p style="font-size:13.5px;color:var(--text-muted);">Live order progression, printable receipts, and self-service cancellation before shipment.</p>
      </div>
    </div>

    <div class="orders-list">
      ${state.orders
        .map((order) => {
          const isCancelled = order.status === 'Cancelled';
          const currentIdx = STEPS.indexOf(order.status);
          const canCancel = ['Confirmed', 'Packed'].includes(order.status);
          const addr = order.shippingAddress || {};

          return `
            <article class="card order-card">
              <div class="order-card-head">
                <div>
                  <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                    <strong style="font-family:var(--font-mono);font-size:16px;">${escapeHtml(order.orderNumber)}</strong>
                    <span class="badge ${statusBadgeClass(order.status)}">${escapeHtml(order.status)}</span>
                    <span class="badge badge-slate">${escapeHtml(order.paymentMethod)} • ${escapeHtml(order.paymentStatus)}</span>
                  </div>
                  <div style="font-size:12.5px;color:var(--text-muted);margin-top:4px;">
                    Placed ${formatDateTime(order.createdAt)} • Ship to: ${escapeHtml(addr.fullName || '')}, ${escapeHtml(addr.city || '')}
                  </div>
                </div>

                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <strong style="font-family:var(--font-mono);font-size:18px;margin-right:6px;">${formatMoney(order.grandTotal)}</strong>
                  <button type="button" class="btn btn-secondary btn-sm" data-receipt-order="${order.id}">View / Print Receipt</button>
                  ${
                    canCancel
                      ? `<button type="button" class="btn btn-danger btn-sm" data-cancel-order="${order.id}">Cancel Order</button>`
                      : ''
                  }
                </div>
              </div>

              ${
                isCancelled
                  ? `<div class="badge badge-rose" style="margin:14px 0;padding:8px 12px;">
                      Order Cancelled — Inventory stock has been restored. (${escapeHtml(order.paymentStatus)})
                    </div>`
                  : `<div class="tracker-steps" aria-label="Order progress">
                      ${STEPS.map((step, idx) => {
                        const cls =
                          idx < currentIdx ? 'done' : idx === currentIdx ? 'current' : '';
                        const icon = idx < currentIdx ? '✓' : idx === currentIdx ? '●' : '○';
                        return `<div class="tracker-step ${cls}">${icon} ${step}</div>`;
                      }).join('')}
                    </div>`
              }

              <div class="two-col-grid" style="margin-top:10px;">
                <div>
                  <h4 style="font-size:13px;color:var(--text-muted);text-transform:uppercase;margin-bottom:8px;">Items (${order.items.length})</h4>
                  <div style="display:flex;flex-direction:column;gap:8px;">
                    ${order.items
                      .map(
                        (item) => `
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:13.5px;">
                          <div style="display:flex;align-items:center;gap:10px;">
                            <img src="${escapeHtml(item.productImage || '/assets/products/custom-front.svg')}" alt="" style="width:44px;height:34px;border-radius:6px;object-fit:cover;background:var(--bg-subtle);" />
                            <div>
                              <strong>${escapeHtml(item.productName)}</strong>
                              <div style="font-size:12px;color:var(--text-muted);">${item.quantity} × ${formatMoney(item.unitPrice)}</div>
                            </div>
                          </div>
                          <span style="font-family:var(--font-mono);font-weight:600;">${formatMoney(item.lineTotal)}</span>
                        </div>`
                      )
                      .join('')}
                  </div>
                </div>

                <div>
                  <h4 style="font-size:13px;color:var(--text-muted);text-transform:uppercase;margin-bottom:8px;">Tracking Timeline</h4>
                  <div style="display:flex;flex-direction:column;gap:6px;font-size:12.5px;">
                    ${(order.timeline || [])
                      .map(
                        (ev) => `
                        <div style="padding:6px 10px;border-left:3px solid var(--brand-primary);background:var(--bg-subtle);border-radius:0 6px 6px 0;">
                          <strong>${escapeHtml(ev.status)}</strong> <span style="color:var(--text-muted);">(${formatDateTime(ev.timestamp)})</span>
                          <div style="color:var(--text-secondary);">${escapeHtml(ev.note || '')}</div>
                        </div>`
                      )
                      .join('')}
                  </div>
                </div>
              </div>
            </article>
          `;
        })
        .join('')}
    </div>
  `;

  container.querySelectorAll('[data-cancel-order]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const orderId = Number(btn.dataset.cancelOrder);
      if (!window.confirm('Cancel this order and restore items back to store stock?')) return;
      try {
        await api.cancelOrder(orderId);
        await Promise.all([loadOrders(), fetchProducts()]);
        showToast('Order cancelled and stock restored.', 'info');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  container.querySelectorAll('[data-receipt-order]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const order = state.orders.find((o) => o.id === Number(btn.dataset.receiptOrder));
      if (order) openReceiptModal(order);
    });
  });
}

function openReceiptModal(order) {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;
  const addr = order.shippingAddress || {};

  const receiptHtml = `
    <div id="printable-receipt" style="font-family:var(--font-sans);">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid var(--text-primary);padding-bottom:14px;margin-bottom:16px;">
        <div>
          <h2 style="font-size:22px;">NovaCart Official Receipt</h2>
          <p style="font-size:13px;color:var(--text-muted);">Order #${escapeHtml(order.orderNumber)}</p>
        </div>
        <div style="text-align:right;font-size:13px;">
          <div><strong>Date:</strong> ${formatDateTime(order.createdAt)}</div>
          <div><strong>Status:</strong> ${escapeHtml(order.status)}</div>
          <div><strong>Payment:</strong> ${escapeHtml(order.paymentMethod)} (${escapeHtml(order.paymentStatus)})</div>
        </div>
      </div>

      <div style="margin-bottom:16px;font-size:13.5px;">
        <strong>Shipping To:</strong><br/>
        ${escapeHtml(addr.fullName || '')} (${escapeHtml(addr.phone || '')})<br/>
        ${escapeHtml(addr.line1 || '')}${addr.line2 ? `, ${escapeHtml(addr.line2)}` : ''}<br/>
        ${escapeHtml(addr.city || '')}, ${escapeHtml(addr.state || '')} ${escapeHtml(addr.postalCode || '')}, ${escapeHtml(addr.country || 'India')}
      </div>

      <table class="admin-table" style="margin-bottom:16px;">
        <thead>
          <tr>
            <th>Item</th>
            <th>Qty</th>
            <th>Unit Price</th>
            <th>Line Total</th>
          </tr>
        </thead>
        <tbody>
          ${order.items
            .map(
              (i) => `
              <tr>
                <td>${escapeHtml(i.productName)}</td>
                <td>${i.quantity}</td>
                <td>${formatMoney(i.unitPrice)}</td>
                <td>${formatMoney(i.lineTotal)}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>

      <div style="max-width:280px;margin-left:auto;">
        <div class="summary-line"><span>Subtotal</span><span>${formatMoney(order.subtotal)}</span></div>
        <div class="summary-line"><span>Shipping</span><span>${formatMoney(order.shippingFee)}</span></div>
        <div class="summary-line"><span>Tax</span><span>${formatMoney(order.tax)}</span></div>
        <div class="summary-total"><span>Total Paid</span><span>${formatMoney(order.grandTotal)}</span></div>
      </div>
    </div>
  `;

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="receipt-backdrop">
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="Order Receipt">
        <div class="modal-header no-print">
          <h3>Order Summary Receipt</h3>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-secondary btn-sm" id="download-receipt-btn">Download HTML</button>
            <button type="button" class="btn btn-primary btn-sm" id="print-receipt-btn">Print / Save PDF</button>
            <button type="button" class="btn-icon" id="receipt-close-btn">✕</button>
          </div>
        </div>
        ${receiptHtml}
      </div>
    </div>
  `;

  const close = () => {
    modalRoot.innerHTML = '';
  };
  modalRoot.querySelector('#receipt-close-btn')?.addEventListener('click', close);
  modalRoot.querySelector('#receipt-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'receipt-backdrop') close();
  });
  modalRoot.querySelector('#print-receipt-btn')?.addEventListener('click', () => window.print());
  modalRoot.querySelector('#download-receipt-btn')?.addEventListener('click', () => {
    const doc = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Receipt ${order.orderNumber}</title><style>body{font-family:system-ui,sans-serif;max-width:740px;margin:32px auto;padding:0 16px;color:#0f172a}table{width:100%;border-collapse:collapse}th,td{padding:8px;border-bottom:1px solid #e2e8f0;text-align:left}.summary-line,.summary-total{display:flex;justify-content:space-between;margin:6px 0}.summary-total{font-weight:700;border-top:1px solid #cbd5e1;padding-top:8px}</style></head><body>${receiptHtml}</body></html>`;
    const blob = new Blob([doc], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NovaCart-Receipt-${order.orderNumber}.html`;
    a.click();
    URL.revokeObjectURL(url);
  });
}
