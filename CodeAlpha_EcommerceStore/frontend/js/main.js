import { state, subscribe } from './state.js';
import { initApp } from './actions.js';
import { renderHeader, renderReturnBanner } from './components/header.js';
import { renderCatalog } from './components/catalog.js';
import { openProductModal } from './components/productModal.js';
import { renderCompareTray } from './components/compareDrawer.js';
import { renderCartDrawer } from './components/cartDrawer.js';
import { openCheckoutModal } from './components/checkoutModal.js';
import { renderOrdersView } from './components/ordersView.js';
import { renderWishlistView } from './components/wishlistView.js';
import { openAuthModal } from './components/authModal.js';
import { renderAdminView } from './components/adminView.js';

function handleOpenAuth(options = {}) {
  openAuthModal(options);
}

function handleOpenProduct(productId) {
  openProductModal(productId, { onOpenAuth: handleOpenAuth });
}

function handleProceedCheckout() {
  openCheckoutModal();
}

let lastRenderedView = null;

function renderAll() {
  renderReturnBanner();
  renderHeader({ onOpenAuth: handleOpenAuth });
  renderCompareTray();
  renderCartDrawer({
    onProceedCheckout: handleProceedCheckout,
    onOpenAuth: handleOpenAuth
  });

  const viewRoot = document.getElementById('view-root');
  if (!viewRoot) return;

  if (state.activeView === 'shop') {
    lastRenderedView = 'shop';
    renderCatalog(viewRoot, {
      onOpenProduct: handleOpenProduct,
      onOpenAuth: handleOpenAuth
    });
  } else if (state.activeView === 'orders') {
    lastRenderedView = 'orders';
    renderOrdersView(viewRoot, { onOpenAuth: handleOpenAuth });
  } else if (state.activeView === 'wishlist') {
    lastRenderedView = 'wishlist';
    renderWishlistView(viewRoot, {
      onOpenAuth: handleOpenAuth,
      onOpenProduct: handleOpenProduct
    });
  } else if (state.activeView === 'admin') {
    if (lastRenderedView !== 'admin' || !viewRoot.querySelector('.admin-table')) {
      lastRenderedView = 'admin';
      renderAdminView(viewRoot);
    }
  }
}

subscribe(renderAll);
renderAll();
initApp();
