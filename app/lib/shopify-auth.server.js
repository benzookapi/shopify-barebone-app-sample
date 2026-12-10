import { createHmac, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { API_KEY, API_SECRET } from './env.server.js';

const MOCK_LOGIN_AUDIENCE = 'mock-login';

export function verifyShopifyHmac(params) {
  if (!API_SECRET) return false;
  const hmac = params.get('hmac');
  if (!hmac) return false;

  const message = [...params.entries()]
    .filter(([key]) => key !== 'hmac')
    .map(([key, value]) => `${encodeShopifyParam(key)}=${encodeShopifyParam(value)}`)
    .sort()
    .join('&');
  const computed = createHmac('sha256', API_SECRET).update(message).digest('hex');
  return safeEqual(computed, hmac);
}

export function verifyAppProxySignature(params) {
  if (!API_SECRET) return false;
  const signature = params.get('signature');
  if (!signature) return false;

  const message = [...params.entries()]
    .filter(([key]) => key !== 'signature')
    .map(([key, value]) => `${key}=${value}`)
    .sort()
    .join('');
  const computed = createHmac('sha256', API_SECRET).update(message).digest('hex');
  return safeEqual(computed, signature);
}

export async function verifyWebhookHmac(request, rawBody) {
  if (!API_SECRET) return false;
  const received = request.headers.get('x-shopify-hmac-sha256');
  if (!received) return false;
  const body = rawBody ?? await request.text();
  const computed = createHmac('sha256', API_SECRET).update(body, 'utf8').digest('base64');
  return safeEqual(computed, received);
}

export function getIdFromShop(shop) {
  return normalizeShopDomain(shop).replace('.myshopify.com', '');
}

export function getAdminFromShop(shop) {
  return `admin.shopify.com/store/${getIdFromShop(shop)}`;
}

export function verifyAdminSessionToken(token) {
  const payload = verifySignedShopifyToken(token);
  if (!API_KEY || payload?.aud !== API_KEY) return null;
  if (!Number.isFinite(payload.exp) || !Number.isFinite(payload.nbf)) return null;

  const shop = getAdminTokenShop(payload);
  return shop ? { shop, payload } : null;
}

function getAdminTokenShop({ dest, iss }) {
  if (typeof dest !== 'string' || typeof iss !== 'string') return '';
  const shop = normalizeShopDomain(dest);
  if (!shop) return '';

  // Match the canonical and legacy Admin/POS forms accepted by Shopify's SDK.
  const origin = `https://${shop}`;
  if (dest !== origin && dest !== `${origin}/`) return '';
  if (iss !== `${origin}/admin` && iss !== `${shop}/admin`) return '';
  return shop;
}

export function verifyBuyerExtensionToken(token) {
  const payload = verifySignedShopifyToken(token);
  if (!payload || getAdminTokenShop(payload)) return null;

  // Post-purchase input tokens identify the shop in their signed input_data.
  if (payload.input_data) {
    const domain = payload.input_data.shop?.domain;
    const shop = typeof domain === 'string' ? normalizeShopDomain(domain) : '';
    const referenceId = payload.input_data.initialPurchase?.referenceId;
    if (!shop || shop !== domain || typeof referenceId !== 'string' || referenceId === '') return null;
    return { shop, payload };
  }

  if (!API_KEY || payload.aud !== API_KEY || !Number.isFinite(payload.exp)) return null;
  if (typeof payload.dest !== 'string') return null;
  const shop = normalizeShopDomain(payload.dest);
  return shop ? { shop, payload } : null;
}

function verifySignedShopifyToken(token) {
  if (!token || !API_SECRET) return null;
  try {
    const payload = jwt.verify(token, API_SECRET, { algorithms: ['HS256'] });
    return typeof payload === 'object' && !Array.isArray(payload) ? payload : null;
  } catch {
    return null;
  }
}

export function getBearerToken(request) {
  const header = request.headers.get('authorization') || '';
  return header.startsWith('Bearer ') ? header.slice('Bearer '.length) : '';
}

export function createAppJwt(payload) {
  return jwt.sign(payload, API_SECRET, { algorithm: 'HS256', expiresIn: '60s' });
}

export function createMockLoginToken(shop) {
  return createAppJwt({ shop, aud: MOCK_LOGIN_AUDIENCE, iss: API_KEY });
}

export function verifyMockLoginToken(token) {
  const payload = verifySignedShopifyToken(token);
  if (!API_KEY || payload?.iss !== API_KEY || payload.aud !== MOCK_LOGIN_AUDIENCE) return '';
  if (!Number.isFinite(payload.exp) || typeof payload.shop !== 'string') return '';
  return normalizeShopDomain(payload.shop);
}

export function contentSecurityPolicy(shop, embedded) {
  if (embedded) return `frame-ancestors https://${shop} https://admin.shopify.com;`;
  return "frame-ancestors 'none';";
}

export function isEmbedded(params) {
  return params.get('embedded') === '1';
}

export function normalizeShopDomain(value) {
  if (!value) return '';
  const host = String(value)
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split(/[/?#]/)[0];
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(host)) return '';
  return host;
}

function encodeShopifyParam(value) {
  return value.replace(/%/g, '%25').replace(/&/g, '%26');
}

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) return false;
  return timingSafeEqual(leftBuffer, rightBuffer);
}
