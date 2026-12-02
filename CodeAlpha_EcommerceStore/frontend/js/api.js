const API_BASE = '/api';

async function request(path, options = {}) {
  const config = {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    ...options
  };

  if (config.body && typeof config.body !== 'string') {
    config.body = JSON.stringify(config.body);
  }

  const res = await fetch(`${API_BASE}${path}`, config);
  const payload = await res.json().catch(() => ({}));

  if (!res.ok || payload.success === false) {
    const message = payload?.error?.message || `Request failed (${res.status})`;
    const error = new Error(message);
    error.status = res.status;
    throw error;
  }

  return payload.data;
}

export const api = {
  // Auth
  me: () => request('/auth/me'),
  login: (email, password) => request('/auth/login', { method: 'POST', body: { email, password } }),
  register: (name, email, password) =>
    request('/auth/register', { method: 'POST', body: { name, email, password } }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  updateProfile: (name) => request('/auth/me', { method: 'PUT', body: { name } }),

  // Products
  listProducts: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '' && v !== false) {
        qs.set(k, String(v));
      }
    });
    const query = qs.toString();
    return request(`/products${query ? `?${query}` : ''}`);
  },
  getProduct: (id) => request(`/products/${id}`),
  compareProducts: (ids) => request(`/products/compare?ids=${ids.join(',')}`),
  submitReview: (productId, body) =>
    request(`/products/${productId}/reviews`, { method: 'POST', body }),

  // Cart
  getCart: () => request('/cart'),
  addToCart: (productId, quantity = 1) =>
    request('/cart/items', { method: 'POST', body: { productId, quantity } }),
  updateCartQty: (productId, quantity) =>
    request(`/cart/items/${productId}`, { method: 'PATCH', body: { quantity } }),
  saveForLater: (productId) =>
    request(`/cart/items/${productId}/save-for-later`, { method: 'POST' }),
  moveSavedToCart: (productId) =>
    request(`/cart/items/${productId}/move-to-cart`, { method: 'POST' }),
  removeCartItem: (productId, status = 'active') =>
    request(`/cart/items/${productId}?status=${status}`, { method: 'DELETE' }),
  mergeGuestCart: (items, savedItems) =>
    request('/cart/merge', { method: 'POST', body: { items, savedItems } }),

  // Wishlist
  getWishlist: () => request('/wishlist'),
  toggleWishlist: (productId) =>
    request(`/wishlist/${productId}/toggle`, { method: 'POST' }),
  moveWishlistToCart: (productId) =>
    request(`/wishlist/${productId}/move-to-cart`, { method: 'POST' }),

  // Addresses
  getAddresses: () => request('/addresses'),
  createAddress: (body) => request('/addresses', { method: 'POST', body }),
  setDefaultAddress: (id) => request(`/addresses/${id}/default`, { method: 'PATCH' }),
  deleteAddress: (id) => request(`/addresses/${id}`, { method: 'DELETE' }),

  // Orders
  getOrders: () => request('/orders'),
  createOrder: (body) => request('/orders', { method: 'POST', body }),
  cancelOrder: (id) => request(`/orders/${id}/cancel`, { method: 'POST' }),

  // Admin
  getAdminOverview: () => request('/admin/overview'),
  getAdminOrders: () => request('/admin/orders'),
  updateOrderStatus: (id, status) =>
    request(`/admin/orders/${id}/status`, { method: 'PATCH', body: { status } }),
  createProduct: (body) => request('/admin/products', { method: 'POST', body }),
  updateProduct: (id, body) => request(`/admin/products/${id}`, { method: 'PUT', body }),
  adjustStock: (id, body) =>
    request(`/admin/products/${id}/stock`, { method: 'PATCH', body }),
  deleteProduct: (id) => request(`/admin/products/${id}`, { method: 'DELETE' })
};
