const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.DB_PATH = ':memory:';
process.env.JWT_SECRET = 'test_secret_key_for_novacart_integration_suite';

const { initSchema } = require('../src/db/schema');
const { seedDatabase } = require('../src/db/seed');
const { closeDb } = require('../src/db/connection');
const { createApp } = require('../src/app');

let server;
let baseUrl;

async function apiCall(path, { method = 'GET', body, cookie } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });

  const setCookie = res.headers.get('set-cookie');
  const parsedCookie = setCookie ? setCookie.split(';')[0] : null;
  const json = await res.json();
  return { status: res.status, json, cookie: parsedCookie };
}

test.before(async () => {
  initSchema();
  await seedDatabase({ force: true });
  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  closeDb();
});

test('Health check and seeded catalog with intent-based smart search', async () => {
  const health = await apiCall('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.json.data.status, 'ok');

  const smart = await apiCall('/api/products?q=wireless%20headphones%20under%20%24150%20for%20travel');
  assert.equal(smart.status, 200);
  assert.ok(smart.json.data.products.length >= 1);
  assert.equal(smart.json.data.intent.detectedMaxPrice, 150);
  assert.ok(smart.json.data.intent.detectedUseCases.includes('travel'));
  assert.ok(smart.json.data.products[0].matchReasons.length >= 1);

  const cmp = await apiCall('/api/products/compare?ids=1,2,3');
  assert.equal(cmp.status, 200);
  assert.equal(cmp.json.data.products.length, 3);
  assert.ok(cmp.json.data.specKeys.length >= 3);
});

test('Customer auth, smart cart save-for-later, atomic checkout, and order cancellation restore stock', async () => {
  const login = await apiCall('/api/auth/login', {
    method: 'POST',
    body: { email: 'alex.demo@novacart.dev', password: 'DemoPass123!' }
  });
  assert.equal(login.status, 200);
  const cookie = login.cookie;
  assert.ok(cookie);

  // Check initial seeded product #1 stock
  const pBefore = await apiCall('/api/products/1');
  const initialStock = pBefore.json.data.product.stock;

  // Add product #1 to cart and test save-for-later -> move-to-cart
  const added = await apiCall('/api/cart/items', {
    method: 'POST',
    cookie,
    body: { productId: 1, quantity: 2 }
  });
  assert.equal(added.status, 201);
  assert.ok(added.json.data.summary.subtotal >= 100);
  assert.equal(added.json.data.summary.shippingFee, 0); // Free shipping unlocked

  const saved = await apiCall('/api/cart/items/1/save-for-later', { method: 'POST', cookie });
  assert.equal(saved.status, 200);
  assert.ok(saved.json.data.savedItems.some((i) => i.productId === 1));

  const movedBack = await apiCall('/api/cart/items/1/move-to-cart', { method: 'POST', cookie });
  assert.equal(movedBack.status, 200);
  assert.ok(movedBack.json.data.items.some((i) => i.productId === 1));

  // Place order using saved address #1
  const addrRes = await apiCall('/api/addresses', { cookie });
  const addressId = addrRes.json.data.addresses[0].id;

  const orderRes = await apiCall('/api/orders', {
    method: 'POST',
    cookie,
    body: {
      addressId,
      paymentMethod: 'UPI',
      paymentDetails: { upiId: 'alex@okaxis' }
    }
  });
  assert.equal(orderRes.status, 201);
  const createdOrder = orderRes.json.data.order;
  assert.equal(createdOrder.status, 'Confirmed');

  // Stock should be decremented by 1 (moved back qty was 1)
  const pAfterOrder = await apiCall('/api/products/1');
  assert.equal(pAfterOrder.json.data.product.stock, initialStock - 1);

  // Cancel order and confirm stock is restored
  const cancelRes = await apiCall(`/api/orders/${createdOrder.id}/cancel`, {
    method: 'POST',
    cookie
  });
  assert.equal(cancelRes.status, 200);
  assert.equal(cancelRes.json.data.order.status, 'Cancelled');

  const pAfterCancel = await apiCall('/api/products/1');
  assert.equal(pAfterCancel.json.data.product.stock, initialStock);
});

test('Admin role protection, product creation, stock adjustment, and order status advancement', async () => {
  const custLogin = await apiCall('/api/auth/login', {
    method: 'POST',
    body: { email: 'alex.demo@novacart.dev', password: 'DemoPass123!' }
  });
  const forbidden = await apiCall('/api/admin/overview', { cookie: custLogin.cookie });
  assert.equal(forbidden.status, 403);

  const adminLogin = await apiCall('/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@novacart.dev', password: 'AdminPass123!' }
  });
  assert.equal(adminLogin.status, 200);
  const adminCookie = adminLogin.cookie;

  const overview = await apiCall('/api/admin/overview', { cookie: adminCookie });
  assert.equal(overview.status, 200);
  assert.ok(overview.json.data.stats.totalProducts >= 12);

  const newProd = await apiCall('/api/admin/products', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      name: 'DeskPad Merino Felt Mat',
      brand: 'PostureLab',
      category: 'Workspace & Tech',
      price: 39.0,
      stock: 10,
      shortDescription: 'Soft acoustic wool-felt desk pad for keyboard and mouse.',
      description: 'Full-width wool felt desk mat that dampens mechanical keyboard acoustics.'
    }
  });
  assert.equal(newProd.status, 201);
  const createdId = newProd.json.data.product.id;

  const stockPatch = await apiCall(`/api/admin/products/${createdId}/stock`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { delta: 5 }
  });
  assert.equal(stockPatch.status, 200);
  assert.equal(stockPatch.json.data.product.stock, 15);

  const adminOrders = await apiCall('/api/admin/orders', { cookie: adminCookie });
  const targetOrder = adminOrders.json.data.orders.find((o) => o.status === 'Confirmed');
  if (targetOrder) {
    const packed = await apiCall(`/api/admin/orders/${targetOrder.id}/status`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'Packed' }
    });
    assert.equal(packed.status, 200);
    assert.equal(packed.json.data.order.status, 'Packed');
  }
});
