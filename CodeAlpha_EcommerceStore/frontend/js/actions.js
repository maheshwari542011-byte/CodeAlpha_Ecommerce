import { api } from './api.js';
import {
  state,
  notify,
  loadGuestCart,
  saveGuestCart,
  clearGuestCart,
  computeLocalCartSummary,
  persistCompareIds,
  dismissReturnBanner
} from './state.js';
import { showToast } from './utils.js';

export function setActiveView(view) {
  state.activeView = view;
  notify();
  if (view === 'orders' && state.user) {
    loadOrders();
  } else if (view === 'wishlist' && state.user) {
    loadWishlist();
    loadAddresses();
  }
}

export function openCartDrawer(open = true) {
  state.cartDrawerOpen = open;
  notify();
}

export async function fetchProducts() {
  state.loadingProducts = true;
  notify();
  try {
    const data = await api.listProducts(state.filters);
    state.products = data.products;
    state.categories = data.categories;
    state.intent = data.intent;
    if (
      !state.filters.q &&
      state.filters.category === 'All' &&
      !state.filters.minPrice &&
      !state.filters.maxPrice &&
      !state.filters.minRating &&
      !state.filters.inStock
    ) {
      state.allProductsCache = data.products;
    }
  } catch (err) {
    showToast(err.message || 'Failed to load products.', 'error');
  } finally {
    state.loadingProducts = false;
    notify();
  }
}

export async function syncCartFromServer() {
  if (!state.user) {
    const guest = loadGuestCart();
    state.cart = {
      items: guest.items,
      savedItems: guest.savedItems,
      summary: computeLocalCartSummary(guest.items)
    };
    notify();
    return;
  }
  const cartData = await api.getCart();
  state.cart = cartData;
  notify();
}

export async function hydrateUserSession(user, { mergeGuest = false } = {}) {
  state.user = user;
  if (user && mergeGuest) {
    const guest = loadGuestCart();
    if (guest.items.length > 0 || guest.savedItems.length > 0) {
      const merged = await api.mergeGuestCart(guest.items, guest.savedItems);
      state.cart = merged;
      clearGuestCart();
    } else {
      await syncCartFromServer();
    }
  } else {
    await syncCartFromServer();
  }

  if (user) {
    await Promise.all([loadWishlist(), loadAddresses(), loadOrders()]);
  } else {
    state.wishlist = [];
    state.addresses = [];
    state.orders = [];
  }

  if (state.cart.items.length > 0 && !state.bannerDismissed) {
    state.showReturnBanner = true;
  }
  notify();
}

export async function initApp() {
  try {
    const { user } = await api.me();
    await hydrateUserSession(user, { mergeGuest: false });
  } catch {
    state.user = null;
    await syncCartFromServer();
    if (state.cart.items.length > 0 && !state.bannerDismissed) {
      state.showReturnBanner = true;
    }
  }
  await fetchProducts();
}

export async function loginWithCredentials(email, password) {
  const { user } = await api.login(email, password);
  await hydrateUserSession(user, { mergeGuest: true });
  showToast(`Welcome back, ${user.name}!`, 'success');
  return user;
}

export async function registerUser(name, email, password) {
  const { user } = await api.register(name, email, password);
  await hydrateUserSession(user, { mergeGuest: true });
  showToast(`Account created! Welcome, ${user.name}.`, 'success');
  return user;
}

export async function logoutUser() {
  await api.logout();
  state.user = null;
  state.wishlist = [];
  state.addresses = [];
  state.orders = [];
  if (state.activeView === 'admin') {
    state.activeView = 'shop';
  }
  await syncCartFromServer();
  showToast('Signed out.', 'info');
  notify();
}

export async function switchDemoAccount(type) {
  const creds =
    type === 'admin'
      ? ['admin@novacart.dev', 'AdminPass123!']
      : ['alex.demo@novacart.dev', 'DemoPass123!'];
  const user = await loginWithCredentials(creds[0], creds[1]);
  if (type === 'admin') {
    state.activeView = 'admin';
  } else if (state.activeView === 'admin') {
    state.activeView = 'shop';
  }
  notify();
  return user;
}

export async function addToCart(product, quantity = 1) {
  if (!product || product.stock < 1) {
    showToast('This item is currently out of stock.', 'error');
    return;
  }

  if (state.user) {
    try {
      state.cart = await api.addToCart(product.id, quantity);
      state.showReturnBanner = false;
      notify();
      showToast(`Added "${product.name}" to cart.`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
    return;
  }

  const guest = loadGuestCart();
  const existing = guest.items.find((i) => i.productId === product.id);
  const nextQty = Math.min(product.stock, (existing ? existing.quantity : 0) + quantity);
  if (existing) {
    existing.quantity = nextQty;
  } else {
    guest.items.unshift({
      productId: product.id,
      quantity: nextQty,
      name: product.name,
      brand: product.brand,
      category: product.category,
      price: product.price,
      originalPrice: product.originalPrice,
      stock: product.stock,
      image: product.images?.[0] || ''
    });
  }
  saveGuestCart(guest.items, guest.savedItems);
  await syncCartFromServer();
  showToast(`Added "${product.name}" to cart.`, 'success');
}

export async function updateCartQty(productId, quantity) {
  if (quantity < 1) {
    return removeCartItem(productId, 'active');
  }
  if (state.user) {
    try {
      state.cart = await api.updateCartQty(productId, quantity);
      notify();
    } catch (err) {
      showToast(err.message, 'error');
    }
    return;
  }

  const guest = loadGuestCart();
  const item = guest.items.find((i) => i.productId === productId);
  if (!item) return;
  if (quantity > item.stock) {
    showToast(`Only ${item.stock} unit(s) available.`, 'error');
    return;
  }
  item.quantity = quantity;
  saveGuestCart(guest.items, guest.savedItems);
  await syncCartFromServer();
}

export async function saveItemForLater(productId) {
  if (state.user) {
    try {
      state.cart = await api.saveForLater(productId);
      notify();
      showToast('Moved item to Saved for Later.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
    return;
  }

  const guest = loadGuestCart();
  const idx = guest.items.findIndex((i) => i.productId === productId);
  if (idx === -1) return;
  const [removed] = guest.items.splice(idx, 1);
  if (!guest.savedItems.some((i) => i.productId === productId)) {
    guest.savedItems.unshift({ ...removed, quantity: 1 });
  }
  saveGuestCart(guest.items, guest.savedItems);
  await syncCartFromServer();
  showToast('Moved item to Saved for Later.', 'info');
}

export async function moveSavedItemToCart(productId) {
  if (state.user) {
    try {
      state.cart = await api.moveSavedToCart(productId);
      notify();
      showToast('Moved back to cart.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
    return;
  }

  const guest = loadGuestCart();
  const idx = guest.savedItems.findIndex((i) => i.productId === productId);
  if (idx === -1) return;
  const [saved] = guest.savedItems.splice(idx, 1);
  const active = guest.items.find((i) => i.productId === productId);
  if (active) {
    active.quantity = Math.min(saved.stock || 99, active.quantity + 1);
  } else {
    guest.items.unshift({ ...saved, quantity: 1 });
  }
  saveGuestCart(guest.items, guest.savedItems);
  await syncCartFromServer();
  showToast('Moved back to cart.', 'success');
}

export async function removeCartItem(productId, status = 'active') {
  if (state.user) {
    try {
      state.cart = await api.removeCartItem(productId, status);
      notify();
    } catch (err) {
      showToast(err.message, 'error');
    }
    return;
  }

  const guest = loadGuestCart();
  if (status === 'saved') {
    guest.savedItems = guest.savedItems.filter((i) => i.productId !== productId);
  } else {
    guest.items = guest.items.filter((i) => i.productId !== productId);
  }
  saveGuestCart(guest.items, guest.savedItems);
  await syncCartFromServer();
}

export async function loadWishlist() {
  if (!state.user) {
    state.wishlist = [];
    return;
  }
  try {
    const data = await api.getWishlist();
    state.wishlist = data.items;
    notify();
  } catch {
    // ignore background fetch error
  }
}

export async function toggleWishlist(productId, onNeedAuth) {
  if (!state.user) {
    showToast('Sign in to save items to your wishlist.', 'info');
    if (onNeedAuth) onNeedAuth();
    return;
  }
  try {
    const data = await api.toggleWishlist(productId);
    state.wishlist = data.items;
    notify();
    showToast(data.saved ? 'Saved to wishlist.' : 'Removed from wishlist.', 'info');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

export async function moveWishlistToCart(productId) {
  try {
    const data = await api.moveWishlistToCart(productId);
    state.wishlist = data.items;
    await syncCartFromServer();
    showToast('Moved wishlist item to cart!', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

export async function loadAddresses() {
  if (!state.user) return;
  try {
    const data = await api.getAddresses();
    state.addresses = data.addresses;
    notify();
  } catch {
    // ignore
  }
}

export async function loadOrders() {
  if (!state.user) return;
  try {
    const data = await api.getOrders();
    state.orders = data.orders;
    notify();
  } catch {
    // ignore
  }
}

export function toggleCompareProduct(productId) {
  const idx = state.compareIds.indexOf(productId);
  if (idx !== -1) {
    state.compareIds.splice(idx, 1);
    persistCompareIds();
    notify();
    return;
  }
  if (state.compareIds.length >= 3) {
    showToast('You can compare up to 3 products at once.', 'info');
    return;
  }
  state.compareIds.push(productId);
  persistCompareIds();
  notify();
}

export function clearCompare() {
  state.compareIds = [];
  persistCompareIds();
  notify();
}

export function closeReturnBanner() {
  dismissReturnBanner();
  notify();
}
