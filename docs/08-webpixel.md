# Web Pixel

The app pixel maps cart and checkout events to GA4 ecommerce events. A [Shopify app proxy](https://shopify.dev/docs/apps/build/online-store/app-proxies) routes them to the app server, where the [Measurement Protocol secret](https://developers.google.com/analytics/devguides/collection/protocol/ga4/sending-events) stays private.

## Set up a test stream

This sample supports **one shop and one GA4 web stream per app server**. Set these variables on the server only. Never put the secret in extension settings, client environment variables or source control.

| Variable | Value |
| --- | --- |
| `GA4_SHOP_DOMAIN` | Permanent shop domain, such as `demo.myshopify.com` |
| `GA4_MEASUREMENT_ID` | Measurement ID from GA4 Admin → Data streams → Web |
| `GA4_API_SECRET` | A new Measurement Protocol API secret for the same stream |
| `GA4_DEBUG` | Defaults to validation only. Set to `false` explicitly to collect events |
| `GA4_PROXY_PATH` | Optional. Defaults to `/apps/bareboneproxy`. Match the store’s current proxy path |

1. **Upgrading an existing pixel?** Revoke any secret previously saved in its settings. Removing a field from the extension does not revoke a credential.
2. Set the server variables and restart the app. Verify that the [app proxy](../README.md#how-to-run) targets `/appproxy`. Release the updated Web Pixel extension with Shopify CLI. Deploying the server alone does not update the extension.
3. Open **Web Pixel** in the app and check the displayed Measurement ID and mode. Select **Create your Web Pixel** for a new pixel or **Update existing pixel** to replace legacy settings. Repeat the update if the ID or proxy path changes.
4. Check **Settings → Customer events**. With consent granted, add a product to the cart and complete a simulated checkout. Filter the browser console by `[Web Pixel]` with verbose logging enabled.

## Registration and event delivery

```mermaid
sequenceDiagram
    actor Merchant
    participant App as Embedded app
    participant Admin as Shopify Admin API
    participant Pixel as Web Pixel worker
    participant Proxy as Shopify app proxy
    participant Server as App server
    participant GA4 as Google Analytics

    Merchant->>App: Create or update the app pixel
    App->>Admin: App Bridge Direct API with measurement ID and proxy path
    Admin-->>App: Pixel ID or user errors
    Admin-->>Pixel: Public settings
    Pixel->>Proxy: POST a mapped event to the storefront
    Proxy->>Server: Forward to /appproxy/web-pixel with signed query
    Server->>Server: Verify shop, signature, timestamp, stream and event fields
    Server->>GA4: Validate or collect using the server secret
    Server-->>Pixel: Return submission or validation status through the proxy
```

## What to verify

| Shopify event | GA4 event |
| --- | --- |
| `product_added_to_cart` | `add_to_cart` |
| `checkout_started` | `begin_checkout` |
| `payment_info_submitted` | `add_payment_info` |
| `checkout_completed` | `purchase` |

- For [`purchase`](https://developers.google.com/analytics/devguides/collection/ga4/reference/events#purchase), `value` is the sum of unit price × quantity across the reported items. The pixel uses the discounted line total when available and reports tax and shipping separately.
- [Validation](https://developers.google.com/analytics/devguides/collection/protocol/ga4/validating-events) checks the payload but does not populate reports. In collection mode, verify the event and purchase value in GA4 Realtime. An HTTP success alone does not establish receipt or session attribution.
- The server forwards only selected fields. Purchases use the order ID, falling back to the event ID. Checkout tokens, page URLs, addresses and payment details stay out of GA4.
- The storefront proxy must be reachable from checkout. Consent, password pages and redirects can prevent delivery.
- [Shopify’s proxy signature](https://shopify.dev/docs/apps/build/online-store/app-proxies/authenticate-app-proxies) identifies the shop. The event body still comes from a public browser. The sample limits requests per process. For production, enforce shared rate limits and reconcile revenue against verified orders.

## Source map

- [Registration UI](../app/pages/WebPixel.jsx) and [public loader data](../app/routes/webpixel.jsx)
- [Subscriptions](../extensions/my-web-pixel-ext/src/index.js), [event mapping](../extensions/my-web-pixel-ext/src/ga4.js) and [privacy settings](../extensions/my-web-pixel-ext/shopify.extension.toml)
- [Express route](../server.mjs) and [server-side delivery](../app/lib/web-pixel.server.js)

## Shopify references

- [Web Pixels API](https://shopify.dev/docs/api/web-pixels-api) and [customer events](https://shopify.dev/docs/api/web-pixels-api/standard-events)
- [Activate a web pixel extension](https://shopify.dev/docs/apps/build/marketing-analytics/pixels) and [update its settings](https://shopify.dev/docs/api/admin-graphql/2026-04/mutations/webPixelUpdate)
- [App Bridge Resource Fetching API](https://shopify.dev/docs/api/app-home/apis/authentication-and-data/resource-fetching-api)
