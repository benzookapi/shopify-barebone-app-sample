import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import jwt from 'jsonwebtoken';

const clientId = 'test-client';
const secret = 'test-secret';
process.env.SHOPIFY_API_KEY = clientId;
process.env.SHOPIFY_API_SECRET = secret;

const {
  createMockLoginToken,
  verifyAdminSessionToken,
  verifyBuyerExtensionToken,
  verifyMockLoginToken,
} = await import('./shopify-auth.server.js');

const shop = 'sample.myshopify.com';
const now = Math.floor(Date.now() / 1000);
const adminClaims = {
  aud: clientId,
  dest: `https://${shop}`,
  iss: `https://${shop}/admin`,
  exp: now + 60,
  nbf: now - 1,
};
const buyerClaims = { aud: clientId, dest: shop, exp: now + 300, nbf: now - 1 };

function sign(payload, signingSecret = secret, algorithm = 'HS256') {
  return jwt.sign(payload, signingSecret, { algorithm });
}

test('Admin verification accepts the Shopify Admin and POS claim formats', () => {
  assert.equal(verifyAdminSessionToken(sign(adminClaims))?.shop, shop);
  const legacyToken = sign({ ...adminClaims, dest: `https://${shop}/`, iss: `${shop}/admin` });
  assert.equal(verifyAdminSessionToken(legacyToken)?.shop, shop);
});

test('Admin verification requires the exact issuer and shop destination', () => {
  assert.equal(verifyAdminSessionToken(sign(buyerClaims)), null);
  for (const claims of [
    { iss: `https://${shop}/admin/` },
    { iss: 'https://other.myshopify.com/admin' },
    { dest: `http://${shop}` },
    { dest: `https://${shop}/admin` },
  ]) {
    assert.equal(verifyAdminSessionToken(sign({ ...adminClaims, ...claims })), null);
  }
});

test('Admin verification requires the app audience, active lifetime, and HS256 signature', () => {
  const { exp, nbf, ...claimsWithoutTime } = adminClaims;
  assert.equal(verifyAdminSessionToken(sign({ ...claimsWithoutTime, nbf })), null);
  assert.equal(verifyAdminSessionToken(sign({ ...claimsWithoutTime, exp })), null);
  for (const claims of [{ aud: 'another-client' }, { exp: now - 1 }, { nbf: now + 30 }]) {
    assert.equal(verifyAdminSessionToken(sign({ ...adminClaims, ...claims })), null);
  }
  assert.equal(verifyAdminSessionToken(sign(adminClaims, 'other-secret')), null);
  assert.equal(verifyAdminSessionToken(sign(adminClaims, secret, 'HS384')), null);
  assert.equal(verifyAdminSessionToken('malformed'), null);
});

test('buyer verification preserves extension sessions and signed post-purchase input', () => {
  assert.equal(verifyBuyerExtensionToken(sign(buyerClaims))?.shop, shop);
  assert.equal(verifyBuyerExtensionToken(sign({ ...buyerClaims, dest: `https://${shop}` }))?.shop, shop);
  assert.equal(verifyBuyerExtensionToken(sign(adminClaims)), null);

  const input = { shop: { domain: shop }, initialPurchase: { referenceId: 'test-purchase' } };
  const token = sign({ input_data: input });
  assert.equal(verifyBuyerExtensionToken(token)?.shop, shop);
  assert.equal(verifyBuyerExtensionToken(token)?.payload.input_data.initialPurchase.referenceId, 'test-purchase');
  assert.equal(verifyAdminSessionToken(token), null);
});

test('the non-embedded login requires an app-issued token for that handoff', () => {
  const token = createMockLoginToken(shop);
  assert.equal(verifyMockLoginToken(token), shop);
  assert.equal(verifyMockLoginToken(sign({ ...buyerClaims, shop })), '');
  assert.equal(verifyAdminSessionToken(token), null);
});
