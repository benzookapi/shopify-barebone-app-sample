/**
 * @typedef {import("@shopify/web-pixels-extension").Events["all_events"]} PixelEvent
 */

// Use the storefront origin even when checkout runs on another domain.
// The strict sandbox does not guarantee that the URL constructor is available.
export function getPixelEndpoint(shop, settings) {
  const origin = shop.storefrontUrl || `https://${shop.myshopifyDomain}`;
  if (!/^https:\/\/[a-z0-9.-]+\/?$/i.test(origin) ||
      !/^G-[A-Z0-9]{1,32}$/.test(settings.ga4Id) ||
      !/^\/(apps|a|community|tools)\/[a-zA-Z0-9_-]+$/.test(settings.proxyPath)) return null;
  return `${origin.replace(/\/$/, "")}${settings.proxyPath}/web-pixel`;
}

export async function sendPixelEvent(endpoint, ga4Id, payload, send = fetch) {
  // A simple POST avoids a CORS preflight on the storefront proxy.
  const response = await send(endpoint, {
    method: "POST",
    headers: {"Content-Type": "text/plain;charset=UTF-8"},
    body: JSON.stringify({ga4Id, ...payload}),
    keepalive: true,
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
  });
  if (!response.ok) throw new Error(`App proxy returned HTTP ${response.status}`);
  const {result} = await response.json();
  if (result !== "validated" && result !== "submitted") throw new Error("Unexpected app proxy response");
  return result;
}

/** @param {PixelEvent} event */
export function buildGa4Payload(event) {
  let ga4Event;
  switch (event.name) {
    case "product_added_to_cart":
      ga4Event = buildAddToCartEvent(event);
      break;
    case "checkout_started":
      ga4Event = buildCheckoutEvent("begin_checkout", event.data.checkout);
      break;
    case "payment_info_submitted":
      ga4Event = buildCheckoutEvent("add_payment_info", event.data.checkout);
      break;
    case "checkout_completed":
      ga4Event = buildPurchaseEvent(event.data.checkout, event.id);
      break;
    default:
      return null;
  }
  return ga4Event ? {client_id: event.clientId, events: [ga4Event]} : null;
}

function buildAddToCartEvent(event) {
  const cartLine = event.data.cartLine;
  if (!cartLine) return null;

  const {merchandise, quantity} = cartLine;
  const {product} = merchandise;
  const location = event.context?.document?.location;
  // Retain only canonical product listings, never checkout paths or query strings.
  const productUrl = location?.href?.match(/^https:\/\/[a-z0-9.-]+(\/products\/[a-z0-9_-]+)(?=[?#]|$)/i);
  return {
    name: "add_to_cart",
    params: {
      currency: cartLine.cost.totalAmount.currencyCode,
      value: cartLine.cost.totalAmount.amount,
      items: [{
        item_name: product.title,
        item_id: product.id ?? "",
        price: merchandise.price.amount,
        item_brand: product.vendor,
        item_variant: product.title,
        ...(productUrl ? {item_list_name: productUrl[0], item_list_id: productUrl[1]} : {}),
        index: 1,
        quantity,
      }],
    },
  };
}

function buildCheckoutEvent(name, checkout) {
  if (!checkout?.totalPrice) return null;
  const items = checkout.lineItems.flatMap((item, index) => {
    if (!item.variant || item.quantity <= 0) return [];
    const {product, price} = item.variant;
    return [{
      item_name: item.title || product.title,
      item_id: product.id ?? "",
      price: name === "purchase" && item.finalLinePrice
        ? item.finalLinePrice.amount / item.quantity
        : price.amount,
      item_brand: product.vendor,
      item_variant: product.title,
      index: index + 1,
      quantity: item.quantity,
    }];
  });
  if (!items.length) return null;
  return {
    name,
    params: {
      currency: checkout.totalPrice.currencyCode,
      value: checkout.totalPrice.amount,
      items,
    },
  };
}

function buildPurchaseEvent(checkout, eventId) {
  const purchase = buildCheckoutEvent("purchase", checkout);
  const id = checkout?.order?.id || eventId;
  if (!purchase || !id) return null;
  const value = purchase.params.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  purchase.params.value = Number(value.toFixed(4));
  purchase.params.transaction_id = String(id).replace(/^gid:\/\/shopify\/Order\//, "");
  if (checkout.totalTax) purchase.params.tax = checkout.totalTax.amount;
  if (checkout.shippingLine) purchase.params.shipping = checkout.shippingLine.price.amount;
  return purchase;
}
