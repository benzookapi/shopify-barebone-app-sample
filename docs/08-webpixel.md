# Web Pixel

The app pixel maps cart and checkout events to GA4 ecommerce events. A [Shopify app proxy](https://shopify.dev/docs/apps/build/online-store/app-proxies) routes them to the app server, where the [Measurement Protocol secret](https://developers.google.com/analytics/devguides/collection/protocol/ga4/sending-events) stays private.

## Set up a test stream

Set these two variables on the app server for one GA4 test stream. Only the measurement ID goes into the pixel settings.

| Variable | Value |
| --- | --- |
| `GA4_MEASUREMENT_ID` | Measurement ID from GA4 Admin → Data streams → Web |
| `GA4_API_SECRET` | A new Measurement Protocol API secret for the same stream |

The pixel uses [Shopify’s storefront URL](https://shopify.dev/docs/api/web-pixels-api/standard-api/init) and the fixed proxy path `/apps/bareboneproxy`. The server reads the shop domain from the signed proxy request.

In **Web Pixel**, check the measurement ID and choose **Create your Web Pixel** or **Update existing pixel**. Revoke any secret previously stored in pixel settings.

To stop collecting events for this app on the current store, choose **Delete pixel** and confirm the store name. This [removes the pixel](https://shopify.dev/docs/api/admin-graphql/2026-04/mutations/webPixelDelete) and keeps the server settings. Choose **Create your Web Pixel** to start again.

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
    App->>Admin: App Bridge Direct API with measurement ID
    Admin-->>App: Pixel ID or user errors
    Admin-->>Pixel: Measurement ID
    Pixel->>Proxy: POST /apps/bareboneproxy/web-pixel
    Proxy->>Server: Forward to /appproxy/web-pixel with signed query
    Server->>Server: Verify shop, signature, timestamp, stream and event fields
    Server->>GA4: POST /debug/mp/collect using the server secret
    GA4-->>Server: Validation messages
    Server-->>Pixel: Return validation status through the proxy
```

## What to verify

| Shopify event | GA4 event |
| --- | --- |
| `product_added_to_cart` | `add_to_cart` |
| `checkout_started` | `begin_checkout` |
| `payment_info_submitted` | `add_payment_info` |
| `checkout_completed` | `purchase` |

- For [`purchase`](https://developers.google.com/analytics/devguides/collection/ga4/reference/events#purchase), `value` is the sum of unit price × quantity across the reported items. The pixel uses the discounted line total when available and reports tax and shipping separately.
- The sample always uses [GA4 validation](https://developers.google.com/analytics/devguides/collection/protocol/ga4/validating-events). Events do not appear in Realtime or other reports. Enable verbose console logs and filter by `[Web Pixel]` to see results such as `Validated purchase`.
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
