const GUEST_CART_KEY = 'novacart_guest_cart_v1';
const COMPARE_KEY = 'novacart_compare_ids_v1';
const BANNER_DISMISSED_KEY = 'novacart_return_banner_dismissed';

const FREE_SHIPPING_THRESHOLD = 100;
const STANDARD_SHIPPING_FEE = 9.99;
const TAX_RATE = 0.08;

export function computeLocalCartSummary(items) {
  const subtotal = Math.round(
    items.reduce((sum, i) => sum + Number(i.price) * Number(i.quantity), 0) * 100
  ) / 100;
  const itemCount = items.reduce((sum, i) => sum + Number(i.quantity), 0);
  const qualifiesForFreeShipping = subtotal >= FREE_SHIPPING_THRESHOLD && subtotal > 0;
  const shippingFee = subtotal === 0 ? 0 : qualifiesForFreeShipping ? 0 : STANDARD_SHIPPING_FEE;
  const amountToFreeShipping =
    subtotal === 0
      ? FREE_SHIPPING_THRESHOLD
      : qualifiesForFreeShipping
        ? 0
        : Math.round((FREE_SHIPPING_THRESHOLD - subtotal) * 100) / 100;
  const freeShippingProgress =
    subtotal === 0 ? 0 : Math.min(100, Math.round((subtotal / FREE_SHIPPING_THRESHOLD) * 100));
  const tax = Math.round(subtotal * TAX_RATE * 100) / 100;
  const grandTotal = Math.round((subtotal + shippingFee + tax) * 100) / 100;

  return {
    itemCount,
    subtotal,
    shippingFee,
    tax,
    grandTotal,
    freeShippingThreshold: FREE_SHIPPING_THRESHOLD,
    qualifiesForFreeShipping,
    amountToFreeShipping,
    freeShippingProgress
  };
}

export function loadGuestCart() {
  try {
    const raw = localStorage.getItem(GUEST_CART_KEY);
    if (!raw) return { items: [], savedItems: [] };
    const parsed = JSON.parse(raw);
    return {
      items: Array.isArray(parsed.items) ? parsed.items : [],
      savedItems: Array.isArray(parsed.savedItems) ? parsed.savedItems : []
    };
  } catch {
    return { items: [], savedItems: [] };
  }
}

export function saveGuestCart(items, savedItems) {
  localStorage.setItem(GUEST_CART_KEY, JSON.stringify({ items, savedItems }));
}

export function clearGuestCart() {
  localStorage.removeItem(GUEST_CART_KEY);
}

function loadCompareIds() {
  try {
    const raw = localStorage.getItem(COMPARE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, 3) : [];
  } catch {
    return [];
  }
}

export const state = {
  activeView: 'shop', // 'shop' | 'orders' | 'wishlist' | 'admin'
  user: null,
  products: [],
  allProductsCache: [],
  categories: [],
  intent: null,
  loadingProducts: true,
  filters: {
    q: '',
    category: 'All',
    minPrice: '',
    maxPrice: '',
    minRating: '',
    inStock: false,
    sort: 'relevance'
  },
  cart: {
    items: [],
    savedItems: [],
    summary: computeLocalCartSummary([])
  },
  cartDrawerOpen: false,
  showReturnBanner: false,
  bannerDismissed: sessionStorage.getItem(BANNER_DISMISSED_KEY) === '1',
  wishlist: [],
  addresses: [],
  orders: [],
  compareIds: loadCompareIds()
};

export function persistCompareIds() {
  localStorage.setItem(COMPARE_KEY, JSON.stringify(state.compareIds));
}

export function dismissReturnBanner() {
  state.showReturnBanner = false;
  state.bannerDismissed = true;
  sessionStorage.setItem(BANNER_DISMISSED_KEY, '1');
}

const listeners = new Set();

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notify() {
  for (const fn of listeners) {
    fn(state);
  }
}
