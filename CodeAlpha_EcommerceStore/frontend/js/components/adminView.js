import { api } from '../api.js';
import { state } from '../state.js';
import { fetchProducts, switchDemoAccount } from '../actions.js';
import { escapeHtml, formatMoney, formatDateTime, showToast } from '../utils.js';

const STATUS_OPTIONS = ['Confirmed', 'Packed', 'Shipped', 'Delivered', 'Cancelled'];

export async function renderAdminView(container) {
  if (state.user?.role !== 'admin') {
    container.innerHTML = `
      <div class="empty-state">
        <h3>Admin Role Required</h3>
        <p>Sign in with the Store Admin account to manage products, inventory stock, and order fulfillment.</p>
        <button class="btn btn-primary" id="admin-demo-enable-btn">Switch to Demo Admin</button>
      </div>
    `;
    container.querySelector('#admin-demo-enable-btn')?.addEventListener('click', () =>
      switchDemoAccount('admin')
    );
    return;
  }

  container.innerHTML = '<div class="skeleton" style="height:300px;"></div>';

  try {
    const [overview, ordersData, catalogData] = await Promise.all([
      api.getAdminOverview(),
      api.getAdminOrders(),
      api.listProducts({})
    ]);

    const { stats, lowStockProducts } = overview;
    const products = catalogData.products;
    const orders = ordersData.orders;

    container.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;flex-wrap:wrap;gap:10px;">
        <div>
          <h2 style="font-size:22px;">Store Management &amp; Admin Console</h2>
          <p style="font-size:13.5px;color:var(--text-muted);">Create/edit catalog products, adjust live stock levels, and advance order fulfillment statuses.</p>
        </div>
        <button type="button" class="btn btn-primary" id="admin-new-product-btn">+ Add New Product</button>
      </div>

      <div class="kpi-grid">
        <div class="card kpi-card">
          <div style="font-size:12.5px;color:var(--text-muted);font-weight:600;">Net Store Revenue</div>
          <div class="kpi-value">${formatMoney(stats.totalRevenue)}</div>
        </div>
        <div class="card kpi-card">
          <div style="font-size:12.5px;color:var(--text-muted);font-weight:600;">Active / Total Orders</div>
          <div class="kpi-value">${stats.activeOrders} / ${stats.totalOrders}</div>
        </div>
        <div class="card kpi-card">
          <div style="font-size:12.5px;color:var(--text-muted);font-weight:600;">Pending Fulfillment</div>
          <div class="kpi-value" style="color:var(--brand-primary);">${stats.pendingFulfillment}</div>
        </div>
        <div class="card kpi-card">
          <div style="font-size:12.5px;color:var(--text-muted);font-weight:600;">Low Stock Alerts (&le;5)</div>
          <div class="kpi-value" style="color:${stats.lowStockCount > 0 ? 'var(--accent-rose)' : 'var(--accent-emerald)'};">
            ${stats.lowStockCount}
          </div>
        </div>
      </div>

      ${
        lowStockProducts.length > 0
          ? `<div class="card" style="padding:12px 16px;margin-bottom:20px;background:var(--accent-amber-soft);border-color:#fde68a;font-size:13px;">
              <strong>Inventory Alert:</strong>
              ${lowStockProducts.map((lp) => `${escapeHtml(lp.name)} (<strong>${lp.stock}</strong> left)`).join(' • ')}
            </div>`
          : ''
      }

      <section class="card" style="padding:18px;margin-bottom:24px;">
        <h3 style="font-size:17px;margin-bottom:12px;">Order Fulfillment Queue (${orders.length})</h3>
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Order #</th>
                <th>Customer</th>
                <th>Items</th>
                <th>Total</th>
                <th>Payment</th>
                <th>Status</th>
                <th>Advance Fulfillment</th>
              </tr>
            </thead>
            <tbody>
              ${orders
                .map(
                  (o) => `
                  <tr>
                    <td>
                      <strong style="font-family:var(--font-mono);">${escapeHtml(o.orderNumber)}</strong>
                      <div style="font-size:11.5px;color:var(--text-muted);">${formatDateTime(o.createdAt)}</div>
                    </td>
                    <td>
                      <div>${escapeHtml(o.customerName)}</div>
                      <div style="font-size:11.5px;color:var(--text-muted);">${escapeHtml(o.customerEmail)}</div>
                    </td>
                    <td style="font-size:12.5px;">
                      ${o.items.map((i) => `${escapeHtml(i.productName)} ×${i.quantity}`).join('<br/>')}
                    </td>
                    <td style="font-family:var(--font-mono);font-weight:700;">${formatMoney(o.grandTotal)}</td>
                    <td style="font-size:12.5px;">${escapeHtml(o.paymentMethod)}<br/><span style="color:var(--text-muted);">${escapeHtml(o.paymentStatus)}</span></td>
                    <td><span class="badge badge-indigo">${escapeHtml(o.status)}</span></td>
                    <td>
                      <select class="select" style="width:auto;padding:5px 8px;font-size:12.5px;" data-order-status="${o.id}" ${o.status === 'Cancelled' ? 'disabled' : ''}>
                        ${STATUS_OPTIONS.map((s) => `<option value="${s}" ${o.status === s ? 'selected' : ''}>${s}</option>`).join('')}
                      </select>
                    </td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </section>

      <section class="card" style="padding:18px;">
        <h3 style="font-size:17px;margin-bottom:12px;">Catalog &amp; Inventory (${products.length} Products)</h3>
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th>Price</th>
                <th>Stock Control</th>
                <th>Rating</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${products
                .map(
                  (p) => `
                  <tr>
                    <td>
                      <strong>${escapeHtml(p.name)}</strong>
                      <div style="font-size:12px;color:var(--text-muted);">${escapeHtml(p.brand)}</div>
                    </td>
                    <td>${escapeHtml(p.category)}</td>
                    <td style="font-family:var(--font-mono);font-weight:600;">${formatMoney(p.price)}</td>
                    <td>
                      <div style="display:flex;align-items:center;gap:6px;">
                        <button type="button" class="btn btn-secondary btn-sm" data-stock-delta="${p.id}" data-delta="-1">−1</button>
                        <strong style="font-family:var(--font-mono);min-width:28px;text-align:center;">${p.stock}</strong>
                        <button type="button" class="btn btn-secondary btn-sm" data-stock-delta="${p.id}" data-delta="5">+5</button>
                      </div>
                    </td>
                    <td>★ ${p.ratingAvg.toFixed(1)} (${p.reviewCount})</td>
                    <td>
                      <div style="display:flex;gap:6px;">
                        <button type="button" class="btn btn-secondary btn-sm" data-edit-product="${p.id}">Edit</button>
                        <button type="button" class="btn btn-danger btn-sm" data-del-product="${p.id}">Delete</button>
                      </div>
                    </td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;

    container.querySelector('#admin-new-product-btn')?.addEventListener('click', () => {
      openProductEditorModal(null, () => renderAdminView(container));
    });

    container.querySelectorAll('[data-edit-product]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const product = products.find((p) => p.id === Number(btn.dataset.editProduct));
        if (product) openProductEditorModal(product, () => renderAdminView(container));
      });
    });

    container.querySelectorAll('[data-stock-delta]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.stockDelta);
        const delta = Number(btn.dataset.delta);
        try {
          await api.adjustStock(id, { delta });
          await fetchProducts();
          renderAdminView(container);
          showToast('Stock updated.', 'success');
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    container.querySelectorAll('[data-del-product]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.delProduct);
        if (!window.confirm('Delete this product from the catalog?')) return;
        try {
          await api.deleteProduct(id);
          await fetchProducts();
          renderAdminView(container);
          showToast('Product deleted.', 'info');
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    container.querySelectorAll('[data-order-status]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        const id = Number(sel.dataset.orderStatus);
        try {
          await api.updateOrderStatus(id, sel.value);
          showToast(`Order updated to ${sel.value}.`, 'success');
          renderAdminView(container);
        } catch (err) {
          showToast(err.message, 'error');
          renderAdminView(container);
        }
      });
    });
  } catch (err) {
    container.innerHTML = `<div class="empty-state"><h3>Failed to load Admin Console</h3><p>${escapeHtml(err.message)}</p></div>`;
  }
}

function openProductEditorModal(product, onSaved) {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;
  const isEdit = Boolean(product);

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="admin-prod-backdrop">
      <div class="modal-card modal-card-sm" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3>${isEdit ? 'Edit Product' : 'Create New Product'}</h3>
          <button type="button" class="btn-icon" id="admin-prod-close">✕</button>
        </div>

        <form id="admin-prod-form" style="display:flex;flex-direction:column;gap:10px;">
          <div class="field-group">
            <label class="field-label">Product Name</label>
            <input class="input" name="name" value="${escapeHtml(product?.name || '')}" required minlength="2" />
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div class="field-group">
              <label class="field-label">Brand</label>
              <input class="input" name="brand" value="${escapeHtml(product?.brand || 'NovaCraft')}" required />
            </div>
            <div class="field-group">
              <label class="field-label">Category</label>
              <input class="input" name="category" value="${escapeHtml(product?.category || 'Workspace & Tech')}" required />
            </div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;">
            <div class="field-group">
              <label class="field-label">Price ($)</label>
              <input class="input" type="number" step="0.01" min="0" name="price" value="${product?.price ?? 79.99}" required />
            </div>
            <div class="field-group">
              <label class="field-label">Original ($)</label>
              <input class="input" type="number" step="0.01" min="0" name="originalPrice" value="${product?.originalPrice ?? ''}" />
            </div>
            <div class="field-group">
              <label class="field-label">Stock</label>
              <input class="input" type="number" min="0" name="stock" value="${product?.stock ?? 15}" required />
            </div>
          </div>
          <div class="field-group">
            <label class="field-label">Short Summary</label>
            <input class="input" name="shortDescription" value="${escapeHtml(product?.shortDescription || '')}" required minlength="5" />
          </div>
          <div class="field-group">
            <label class="field-label">Full Description</label>
            <textarea class="textarea" rows="3" name="description" required minlength="10">${escapeHtml(product?.description || '')}</textarea>
          </div>
          <div class="field-group">
            <label class="field-label">Use Cases (comma separated)</label>
            <input class="input" name="useCases" value="${escapeHtml((product?.useCases || ['wfh', 'travel']).join(', '))}" />
          </div>
          <div class="field-group">
            <label class="field-label">Tags (comma separated)</label>
            <input class="input" name="tags" value="${escapeHtml((product?.tags || ['wireless', 'usb-c']).join(', '))}" />
          </div>
          <button type="submit" class="btn btn-primary" style="margin-top:6px;">
            ${isEdit ? 'Save Changes' : 'Create Product'}
          </button>
        </form>
      </div>
    </div>
  `;

  const close = () => {
    modalRoot.innerHTML = '';
  };
  modalRoot.querySelector('#admin-prod-close')?.addEventListener('click', close);
  modalRoot.querySelector('#admin-prod-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'admin-prod-backdrop') close();
  });

  modalRoot.querySelector('#admin-prod-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      name: fd.get('name'),
      brand: fd.get('brand'),
      category: fd.get('category'),
      price: Number(fd.get('price')),
      originalPrice: fd.get('originalPrice') ? Number(fd.get('originalPrice')) : null,
      stock: Number(fd.get('stock')),
      shortDescription: fd.get('shortDescription'),
      description: fd.get('description'),
      useCases: String(fd.get('useCases') || '')
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
      tags: String(fd.get('tags') || '')
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
    };

    try {
      if (isEdit) {
        await api.updateProduct(product.id, payload);
        showToast('Product updated!', 'success');
      } else {
        await api.createProduct(payload);
        showToast('Product created!', 'success');
      }
      await fetchProducts();
      close();
      onSaved();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}
