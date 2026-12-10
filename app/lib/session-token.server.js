import {
  getBearerToken,
  verifyAdminSessionToken,
  verifyBuyerExtensionToken,
} from './shopify-auth.server.js';
import { getOfflineShopData, isReauthorizationRequired } from './offline-token.server.js';

export function requireAdminShop(token) {
  return loadAuthenticatedShop(verifyAdminSessionToken(token));
}

export function requireBuyerExtensionShop(request) {
  return loadAuthenticatedShop(verifyBuyerExtensionToken(getBearerToken(request)));
}

async function loadAuthenticatedShop(context) {
  if (!context) {
    return {
      ok: false,
      status: 401,
      response: { result: { message: 'Invalid or expired Shopify session token.' } },
    };
  }

  let shopData;
  try {
    shopData = await getOfflineShopData(context.shop);
  } catch (error) {
    if (!isReauthorizationRequired(error)) throw error;
    return {
      ok: false,
      status: 401,
      response: { result: { message: error.message } },
    };
  }

  return {
    ok: true,
    ...context,
    shopData,
  };
}
