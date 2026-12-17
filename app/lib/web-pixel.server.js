import express from 'express';
import { normalizeShopDomain, verifyAppProxySignature } from './shopify-auth.server.js';

// One shop and one GA4 stream per deployment. Only these public fields may
// cross the loader boundary. Neither the browser nor a request selects a secret.
export function getPublicPixelConfig(shop) {
  const domain = process.env.GA4_SHOP_DOMAIN?.trim().toLowerCase();
  const ga4Id = process.env.GA4_MEASUREMENT_ID?.trim();
  const proxyPath = process.env.GA4_PROXY_PATH?.trim() || '/apps/bareboneproxy';
  if (!domain || domain !== normalizeShopDomain(domain) || shop !== domain ||
      !/^G-[A-Z0-9]{1,32}$/.test(ga4Id ?? '') || !process.env.GA4_API_SECRET?.trim() ||
      !/^\/(apps|a|community|tools)\/[a-zA-Z0-9_-]+$/.test(proxyPath)) {
    return null;
  }
  return { settings: { ga4Id, proxyPath }, validateOnly: process.env.GA4_DEBUG !== 'false' };
}

const eventNames = new Set(['add_to_cart', 'begin_checkout', 'add_payment_info', 'purchase']);
const amount = (value) => Number.isFinite(value) && value >= 0;
const identifier = (value) => typeof value === 'string' && /^[\w.:-]{1,128}$/.test(value);

function mapItem(item, index) {
  if (!item || typeof item.item_name !== 'string' || !item.item_name.trim() ||
      !amount(item.price) || !Number.isSafeInteger(item.quantity) || item.quantity < 1) return null;

  const result = {
    item_name: item.item_name.slice(0, 100),
    price: item.price,
    quantity: item.quantity,
    index: index + 1,
  };
  for (const field of ['item_id', 'item_brand', 'item_variant']) {
    if (typeof item[field] === 'string' && item[field]) result[field] = item[field].slice(0, 100);
  }
  return result;
}

// A proxy signature authenticates the shop, not the browser's event data.
// Rebuild a single supported event. Never relay arbitrary Measurement Protocol JSON.
function mapPayload(body) {
  if (!identifier(body?.client_id) || !Array.isArray(body.events) || body.events.length !== 1) return null;
  const { name, params } = body.events[0] ?? {};
  if (!eventNames.has(name) || !amount(params?.value) ||
      typeof params.currency !== 'string' || !/^[A-Z]{3}$/.test(params.currency) ||
      !Array.isArray(params.items) || !params.items.length || params.items.length > 200) return null;

  const items = params.items.map(mapItem);
  if (items.includes(null)) return null;
  const clean = { currency: params.currency, value: params.value, items };
  if (name === 'purchase') {
    if (!identifier(params.transaction_id)) return null;
    clean.transaction_id = params.transaction_id;
    for (const key of ['tax', 'shipping']) {
      if (params[key] === undefined) continue;
      if (!amount(params[key])) return null;
      clean[key] = params[key];
    }
  }
  return { client_id: body.client_id, events: [{ name, params: clean }] };
}

async function sendEvent(payload, config, send) {
  const path = config.validateOnly ? '/debug/mp/collect' : '/mp/collect';
  const endpoint = new URL(path, 'https://www.google-analytics.com');
  endpoint.searchParams.set('measurement_id', config.settings.ga4Id);
  endpoint.searchParams.set('api_secret', process.env.GA4_API_SECRET.trim());
  const response = await send(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) return 502;
  if (!config.validateOnly) return 204;
  const { validationMessages } = await response.json();
  if (!Array.isArray(validationMessages)) return 502;
  return validationMessages.length ? 422 : 200;
}

export function createWebPixelRouter(send = fetch) {
  const router = express.Router();
  // Bound outbound calls for this single-store sample, per server process.
  let minute;
  let count = 0;
  router.use((req, res, next) => {
    res.set({ 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
    if (req.method !== 'POST' || req.path !== '/') return res.status(405).end();
    const params = new URL(req.originalUrl, 'https://app.invalid').searchParams;
    const timestamp = params.get('timestamp');
    if (!verifyAppProxySignature(params) || !/^\d{10}$/.test(timestamp) ||
        Math.abs(Date.now() / 1000 - Number(timestamp)) > 300 ||
        new Set(params.keys()).size !== params.size) return res.status(403).end();

    const config = getPublicPixelConfig(params.get('shop'));
    if (!config || params.get('path_prefix') !== config.settings.proxyPath) return res.status(403).end();
    if (!req.is(['text/plain', 'application/json'])) return res.status(415).end();
    res.locals.config = config;
    next();
  });

  router.post('/', express.text({ type: ['text/plain', 'application/json'], limit: '48kb', inflate: false }),
    async (req, res) => {
      let body;
      try {
        body = JSON.parse(req.body);
      } catch {
        return res.status(400).end();
      }
      const config = res.locals.config;
      const payload = mapPayload(body);
      if (!payload || body.ga4Id !== config.settings.ga4Id) return res.status(400).end();
      const now = Math.floor(Date.now() / 60_000);
      if (minute !== now) {
        minute = now;
        count = 0;
      }
      if (++count > 120) return res.status(429).end();
      try {
        const status = await sendEvent(payload, config, send);
        if (status === 204) return res.json({ result: 'submitted' });
        if (status === 200) return res.json({ result: 'validated' });
        return res.status(status).end();
      } catch {
        // Network errors may include the full upstream URL. Never log or echo them.
        return res.status(502).end();
      }
    });
  router.use((error, _req, res, _next) => {
    res.status(error.type === 'entity.too.large' ? 413 : 400).end();
  });
  return router;
}
