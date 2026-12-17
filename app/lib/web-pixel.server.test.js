import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';
import express from 'express';
import { buildGa4Payload, sendPixelEvent } from '../../extensions/my-web-pixel-ext/src/ga4.js';

const shop = 'demo.myshopify.com';
const ga4Id = 'G-DEMO123';
const proxyPath = '/apps/bareboneproxy';
const secret = 'test-only+server/value';
process.env.SHOPIFY_API_SECRET = 'local-proxy-test';
process.env.GA4_SHOP_DOMAIN = shop;
process.env.GA4_MEASUREMENT_ID = ga4Id;
process.env.GA4_API_SECRET = secret;
delete process.env.GA4_PROXY_PATH;
delete process.env.GA4_DEBUG;
const { createWebPixelRouter, getPublicPixelConfig } = await import('./web-pixel.server.js');

function signedQuery(overrides = {}) {
  const params = new URLSearchParams({
    shop,
    path_prefix: proxyPath,
    timestamp: String(Math.floor(Date.now() / 1000)),
    logged_in_customer_id: '',
    ...overrides,
  });
  params.sort();
  const message = [...params].map(([key, value]) => key + '=' + value).join('');
  params.set('signature', createHmac('sha256', process.env.SHOPIFY_API_SECRET).update(message).digest('hex'));
  return params.toString();
}

async function startProxy(t, send) {
  const app = express();
  app.use('/appproxy/web-pixel', createWebPixelRouter(send));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}/appproxy/web-pixel?`;
}

const product = { title: 'Test board', vendor: 'Demo', id: '123' };
const price = { amount: 100, currencyCode: 'JPY' };
const variant = { product, price };
const checkout = {
  lineItems: [{ variant, quantity: 1 }], totalPrice: price,
  totalTax: { amount: 0 }, shippingLine: { price: { amount: 0 } },
  email: 'test@example.com', token: 'private-checkout', order: { id: '42' },
};
const event = {
  clientId: 'demo-id',
  context: { document: { location: { href: 'https://example.org/checkouts/private-checkout' } } },
  data: { checkout, cartLine: { merchandise: variant, quantity: 1, cost: { totalAmount: price } } },
};
const purchase = { ga4Id, ...buildGa4Payload({ ...event, name: 'checkout_completed' }) };

test('public settings belong to one shop and contain no server credentials', () => {
  assert.deepEqual(getPublicPixelConfig(shop), { settings: { ga4Id, proxyPath }, validateOnly: true });
  assert.equal(getPublicPixelConfig('other.myshopify.com'), null);
  delete process.env.GA4_API_SECRET;
  try {
    assert.equal(getPublicPixelConfig(shop), null);
  } finally {
    process.env.GA4_API_SECRET = secret;
  }
});

test('the pixel and relay deliver all four supported events to a simulated collection endpoint', async (t) => {
  process.env.GA4_DEBUG = 'false';
  t.after(() => { delete process.env.GA4_DEBUG; });
  const calls = [];
  const base = await startProxy(t, async (url, options) => {
    calls.push({ url, options });
    return new Response(null, { status: 204 });
  });
  for (const name of ['product_added_to_cart', 'checkout_started', 'payment_info_submitted', 'checkout_completed']) {
    const payload = buildGa4Payload({ ...event, name });
    const result = await sendPixelEvent(base + signedQuery(), ga4Id, payload);
    assert.equal(result, 'submitted');
  }
  assert.deepEqual(calls.map(({ options }) => JSON.parse(options.body).events[0].name),
    ['add_to_cart', 'begin_checkout', 'add_payment_info', 'purchase']);
  for (const { url, options } of calls) {
    assert.equal(url.origin, 'https://www.google-analytics.com');
    assert.equal(url.pathname, '/mp/collect');
    assert.equal(url.searchParams.get('measurement_id'), ga4Id);
    assert.equal(url.searchParams.get('api_secret'), secret);
    assert.equal(options.method, 'POST');
    assert.equal(options.redirect, 'error');
    assert.doesNotMatch(options.body, /private-checkout|example\.com|test-only|https:|ga4Id/);
  }
  assert.equal(JSON.parse(calls[3].options.body).events[0].params.transaction_id, '42');
});

test('only approved fields reach validation and client input cannot enable collection', async (t) => {
  let upstream;
  const base = await startProxy(t, async (url, options) => {
    upstream = { url, body: JSON.parse(options.body) };
    return Response.json({ validationMessages: [] });
  });
  const body = structuredClone(purchase);
  body.ga4Debug = false;
  body.user_properties = { email: 'test@example.com' };
  body.events[0].params.location = 'private';
  body.events[0].params.items[0].item_list_name = 'private';
  const response = await fetch(base + signedQuery(), { method: 'POST', body: JSON.stringify(body) });
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
  assert.deepEqual(await response.json(), { result: 'validated' });
  assert.equal(upstream.url.pathname, '/debug/mp/collect');
  assert.deepEqual(upstream.body, { client_id: purchase.client_id, events: purchase.events });
});

test('rejects invalid signatures, shop, settings, payloads and size before contacting Google', async (t) => {
  let sent = 0;
  const base = await startProxy(t, async () => { sent++; });
  const query = signedQuery();
  const json = JSON.stringify(purchase);
  for (const [params, body, status] of [
    ['', json, 403],
    [query + '&other=1', json, 403],
    [signedQuery({ shop: 'other.myshopify.com' }), json, 403],
    [signedQuery({ timestamp: '1234567890' }), json, 403],
    [signedQuery({ path_prefix: '/apps/other' }), json, 403],
    [query, json.replace(ga4Id, 'G-OTHER'), 400],
    [query, json.replace('purchase', 'other'), 400],
    [query, json.replace('"quantity":1', '"quantity":-1'), 400],
    [query, JSON.stringify({ ...purchase, events: [...purchase.events, ...purchase.events] }), 400],
    [query, 'invalid json', 400],
    [query, 'x'.repeat(50_000), 413],
  ]) {
    const response = await fetch(base + params, { method: 'POST', body });
    assert.equal(response.status, status);
    assert.equal(await response.text(), '');
  }
  assert.equal((await fetch(base + query)).status, 405);
  assert.equal(sent, 0);
});

test('validation failures, upstream errors and exceptions never expose the upstream response or URL', async (t) => {
  const responses = [
    () => Response.json({ validationMessages: [{ description: secret }] }),
    () => new Response(secret, { status: 400 }),
    () => Response.json({ message: secret }),
    url => { throw new Error(String(url)); },
  ];
  const base = await startProxy(t, async url => responses.shift()(url));
  for (const status of [422, 502, 502, 502]) {
    const response = await fetch(base + signedQuery(), { method: 'POST', body: JSON.stringify(purchase) });
    assert.equal(response.status, status);
    assert.equal(await response.text(), '');
  }
});
