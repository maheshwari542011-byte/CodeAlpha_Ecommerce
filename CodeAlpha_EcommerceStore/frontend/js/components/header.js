import { state } from '../state.js';
import {
  setActiveView,
  openCartDrawer,
  fetchProducts,
  switchDemoAccount,
  closeReturnBanner
} from '../actions.js';
import { escapeHtml } from '../utils.js';

export function renderReturnBanner() {
  const root = document.getElementById('return-banner-root');
  if (!root) return;

  if (!state.showReturnBanner || state.cart.items.length === 0) {
    root.innerHTML = '';
    return;
  }

  const count = state.cart.summary.itemCount;
  root.innerHTML = `
    <div class="return-banner">
      <div class="container return-banner-inner">
        <div>
          <strong>Welcome back!</strong> You have <strong>${count} item${count === 1 ? '' : 's'}</strong> waiting in your cart.
        </div>
        <div class="return-banner-actions">
          <button class="btn btn-sm btn-secondary" id="banner-resume-cart">Resume Cart</button>
          <button class="btn btn-sm btn-ghost" style="color:#e0e7ff;" id="banner-dismiss">Dismiss</button>
        </div>
      </div>
    </div>
  `;

  root.querySelector('#banner-resume-cart')?.addEventListener('click', () => {
    closeReturnBanner();
    openCartDrawer(true);
  });
  root.querySelector('#banner-dismiss')?.addEventListener('click', () => {
    closeReturnBanner();
  });
}

export function renderHeader({ onOpenAuth }) {
  const root = document.getElementById('header-root');
  if (!root) return;

  const cartCount = state.cart.summary.itemCount;
  const wishlistCount = state.wishlist.length;
  const isAdmin = state.user?.role === 'admin';

  root.innerHTML = `
    <div class="container">
      <div class="header-main">
        <button class="brand-btn" id="brand-home-btn" type="button">
          <span class="brand-logo">N</span>
          <span class="brand-text">
            <span class="brand-name">NovaCart</span>
            <span class="brand-sub">Smart Storefront</span>
          </span>
        </button>

        <form class="smart-search-form" id="header-search-form">
          <input
            type="search"
            class="smart-search-input"
            id="header-search-input"
            value="${escapeHtml(state.filters.q)}"
            placeholder='Smart Search: try "wireless headphones under $150 for travel"'
            aria-label="Smart search products"
          />
          ${
            state.filters.q
              ? '<button type="button" class="btn btn-ghost btn-sm" id="clear-search-btn" title="Clear search">✕</button>'
              : ''
          }
          <button type="submit" class="btn btn-primary btn-sm">Find</button>
        </form>

        <div class="header-actions">
          <button type="button" class="btn btn-secondary btn-sm" id="auth-trigger-btn">
            ${
              state.user
                ? `${escapeHtml(state.user.name.split(' ')[0])} (${state.user.role === 'admin' ? 'Admin' : 'Member'})`
                : 'Sign In'
            }
          </button>
          <button type="button" class="btn btn-primary btn-sm" id="cart-trigger-btn">
            Cart <span class="count-pill" style="background:#fff;color:#4f46e5;">${cartCount}</span>
          </button>
        </div>
      </div>

      <div class="nav-strip">
        <nav class="nav-tabs" aria-label="Store navigation">
          <button class="nav-tab ${state.activeView === 'shop' ? 'active' : ''}" data-view="shop">Shop Catalog</button>
          <button class="nav-tab ${state.activeView === 'orders' ? 'active' : ''}" data-view="orders">
            My Orders ${state.orders.length ? `<span class="count-pill">${state.orders.length}</span>` : ''}
          </button>
          <button class="nav-tab ${state.activeView === 'wishlist' ? 'active' : ''}" data-view="wishlist">
            Wishlist &amp; Addresses ${wishlistCount ? `<span class="count-pill">${wishlistCount}</span>` : ''}
          </button>
          <button class="nav-tab ${state.activeView === 'admin' ? 'active' : ''}" data-view="admin">
            ${isAdmin ? 'Admin Console' : 'Admin View (Demo)'}
          </button>
        </nav>

        <div class="demo-switch-group">
          <span>Quick Demo:</span>
          <button type="button" class="btn btn-ghost btn-sm" id="demo-customer-switch">Demo Customer</button>
          <button type="button" class="btn btn-ghost btn-sm" id="demo-admin-switch">Admin Mode</button>
        </div>
      </div>
    </div>
  `;

  root.querySelector('#brand-home-btn')?.addEventListener('click', () => setActiveView('shop'));

  const form = root.querySelector('#header-search-form');
  const input = root.querySelector('#header-search-input');

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    state.filters.q = input.value.trim();
    state.activeView = 'shop';
    fetchProducts();
  });

  root.querySelector('#clear-search-btn')?.addEventListener('click', () => {
    state.filters.q = '';
    input.value = '';
    fetchProducts();
  });

  root.querySelector('#auth-trigger-btn')?.addEventListener('click', () => onOpenAuth());
  root.querySelector('#cart-trigger-btn')?.addEventListener('click', () => openCartDrawer(true));

  root.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const targetView = btn.dataset.view;
      if ((targetView === 'orders' || targetView === 'wishlist') && !state.user) {
        onOpenAuth();
        return;
      }
      if (targetView === 'admin' && state.user?.role !== 'admin') {
        await switchDemoAccount('admin');
        return;
      }
      setActiveView(targetView);
    });
  });

  root.querySelector('#demo-customer-switch')?.addEventListener('click', () => switchDemoAccount('customer'));
  root.querySelector('#demo-admin-switch')?.addEventListener('click', () => switchDemoAccount('admin'));
}
