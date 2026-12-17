import assert from "node:assert/strict";
import test from "node:test";

import {
  buildGa4Payload,
  getPixelEndpoint,
  sendPixelEvent,
} from "./ga4.js";

const context = {
  document: {
    location: {
      href: "https://example.com/products/test-product",
      pathname: "/products/test-product",
    },
  },
};

const product = {
  id: "gid://shopify/Product/1",
  title: "Test product",
  vendor: "Test vendor",
};

const variant = {
  price: {amount: 12.5, currencyCode: "USD"},
  product,
};

const checkout = {
  lineItems: [
    {
      id: "gid://shopify/CheckoutLineItem/1",
      quantity: 2,
      title: "Test product",
      variant,
    },
  ],
  shippingLine: {price: {amount: 4, currencyCode: "USD"}},
  order: {id: "gid://shopify/Order/42"},
  token: "checkout-token",
  totalPrice: {amount: 29, currencyCode: "USD"},
  totalTax: {amount: 0, currencyCode: "USD"},
};

const settings = {ga4Id: "G-ABC", proxyPath: "/apps/bareboneproxy"};
const shop = {myshopifyDomain: "sample.myshopify.com", storefrontUrl: "https://example.com/"};

test("uses the store proxy and rejects incomplete or external paths", () => {
  assert.equal(getPixelEndpoint(shop, settings), "https://example.com/apps/bareboneproxy/web-pixel");
  assert.equal(
    getPixelEndpoint({...shop, storefrontUrl: null}, {...settings, proxyPath: "/a/custom"}),
    "https://sample.myshopify.com/a/custom/web-pixel",
  );
  assert.equal(getPixelEndpoint(shop, {ga4Id: "G-ABC"}), null);
  assert.equal(getPixelEndpoint(shop, {...settings, proxyPath: "//other.example.com"}), null);
});

test("maps product_added_to_cart to a GA4 add_to_cart event", () => {
  const payload = buildGa4Payload({
    clientId: "client-id",
    context,
    data: {
      cartLine: {
        cost: {totalAmount: {amount: 25, currencyCode: "USD"}},
        merchandise: variant,
        quantity: 2,
      },
    },
    name: "product_added_to_cart",
  });

  assert.deepEqual(payload, {
    client_id: "client-id",
    events: [
      {
        name: "add_to_cart",
        params: {
          currency: "USD",
          value: 25,
          items: [
            {
              item_name: "Test product",
              item_id: "gid://shopify/Product/1",
              price: 12.5,
              item_brand: "Test vendor",
              item_variant: "Test product",
              item_list_name: "https://example.com/products/test-product",
              item_list_id: "/products/test-product",
              index: 1,
              quantity: 2,
            },
          ],
        },
      },
    ],
  });
});

test("maps checkout events and tolerates nullable Web Pixels fields", () => {
  for (const [shopifyName, ga4Name] of [
    ["checkout_started", "begin_checkout"],
    ["payment_info_submitted", "add_payment_info"],
  ]) {
    const payload = buildGa4Payload({
      clientId: "client-id",
      context,
      data: {checkout},
      name: shopifyName,
    });

    assert.equal(payload.events[0].name, ga4Name);
  }

  const payload = buildGa4Payload({
    clientId: "client-id",
    context,
    data: {
      checkout: {
        ...checkout,
        lineItems: [...checkout.lineItems, {id: null, quantity: 1, title: null, variant: null}],
        shippingLine: null,
      },
    },
    name: "checkout_completed",
  });

  assert.equal(payload.events[0].name, "purchase");
  assert.equal(payload.events[0].params.shipping, undefined);
  assert.equal(payload.events[0].params.items.length, 1);
  assert.equal(payload.events[0].params.transaction_id, "42");
  assert.doesNotMatch(JSON.stringify(payload), /checkout-token|https:|CheckoutLineItem/);

  const fallback = buildGa4Payload({
    id: "event-42",
    clientId: "client-id",
    name: "checkout_completed",
    data: {checkout: {...checkout, order: null}},
  });
  assert.equal(fallback.events[0].params.transaction_id, "event-42");

  assert.equal(
    buildGa4Payload({
      clientId: "client-id",
      context,
      data: {checkout: {...checkout, totalPrice: null}},
      name: "checkout_started",
    }),
    null,
  );
});

test("ignores events that are not part of the GA4 sample", () => {
  assert.equal(
    buildGa4Payload({clientId: "client-id", name: "page_viewed"}),
    null,
  );
});

test("keeps private URL parameters out of cart events", () => {
  for (const href of ["https://example.com/products/board?private=1", "https://example.com/checkouts/private"]) {
    const payload = buildGa4Payload({
      clientId: "client-id", name: "product_added_to_cart",
      context: {document: {location: {href}}},
      data: {cartLine: {merchandise: variant, quantity: 1, cost: {totalAmount: variant.price}}},
    });
    assert.doesNotMatch(JSON.stringify(payload), /private/);
  }
});

test("sends a simple keepalive POST and checks the proxy acknowledgement", async () => {
  const endpoint = getPixelEndpoint(shop, settings);
  const payload = {client_id: "client-id", events: [{name: "begin_checkout"}]};
  for (const result of ["validated", "submitted"]) {
    const actual = await sendPixelEvent(endpoint, settings.ga4Id, payload, async (url, request) => {
      assert.equal(url, "https://example.com/apps/bareboneproxy/web-pixel");
      assert.equal(request.keepalive, true);
      assert.equal(request.method, "POST");
      assert.equal(request.credentials, "omit");
      assert.equal(request.referrerPolicy, "no-referrer");
      assert.equal(request.redirect, "error");
      assert.match(request.headers["Content-Type"], /^text\/plain/);
      assert.deepEqual(JSON.parse(request.body), {ga4Id: "G-ABC", ...payload});
      return Response.json({result});
    });
    assert.equal(actual, result);
  }
  await assert.rejects(sendPixelEvent(endpoint, settings.ga4Id, payload, async () => new Response("", {status: 500})), /HTTP 500/);
  await assert.rejects(sendPixelEvent(endpoint, settings.ga4Id, payload, async () => new Response("<html>password</html>")));
});
