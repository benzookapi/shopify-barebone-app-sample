# Session Token

## Purpose

The `/sessiontoken` sample authenticates browser-to-app requests with an App Bridge session token. Server-to-Admin API calls use a separate offline OAuth token; see the [architecture guide](00-ARCHITECTURE.md).

## Request Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Merchant
    participant Page as Session Token page
    participant Bridge as App Bridge
    participant Endpoint as /authenticated
    participant Store as Installation store
    participant AdminAPI as Shopify Admin API

    Merchant->>Page: Request authenticated sample
    Page->>Bridge: idToken()
    Bridge-->>Page: Short-lived signed JWT
    Page->>Endpoint: GET with Authorization: Bearer JWT
    Endpoint->>Endpoint: Verify signature, audience, lifetime, and Admin issuer and destination
    Endpoint->>Store: Load installation by destination shop
    Store-->>Endpoint: Stored Admin OAuth token
    opt Demonstration or server-side API work
        Endpoint->>AdminAPI: Request with Admin OAuth token
        AdminAPI-->>Endpoint: Admin data
    end
    Endpoint-->>Page: Authenticated JSON result
```

## How It Works

`authenticatedFetch()` gets a fresh token from [`shopify.idToken()`](https://shopify.dev/docs/api/app-home/latest/apis/authentication-and-data/id-token-api) and sends it as a Bearer token. The server checks the HS256 signature, app audience, expiry (`exp`), and activation time (`nbf`). It requires the HTTPS shop origin in `dest` and that same shop's `/admin` issuer in `iss`, including the legacy forms supported by Shopify's SDK. The server loads the installation and [refreshes offline credentials](00-ARCHITECTURE.md#offline-token-refresh-before-api-use) only after verification.

Checkout and customer account tokens are used for the [buyer-facing extension endpoint](09-postpurchase.md).

## Embedded Service Connector

With `embedded = true`, open **Session Token** in Shopify Admin and select **Connect to your service with the session token**. The button gets a fresh App Bridge session token and opens `/mocklogin` in a new tab. The server verifies the token and displays the connected shop. The demo ends before external login or account linking.

`/mocklogin` also validates POS session tokens. The [non-embedded connector](00-ARCHITECTURE.md#non-embedded-service-connector) opens the same page automatically with an app-issued JWT.

> **Test stores only.** The demo passes the session token in the URL and displays the Admin access token on the page and POS printouts. Keep these private and remove token displays in production.

## Common Pitfalls

- Session tokens authenticate app-server requests; they cannot call Admin GraphQL.
- Get a fresh session token before each request.
- Derive the shop from the verified token. [Admin ID token claim checks](https://shopify.dev/docs/apps/build/authentication-authorization/id-tokens#id-token-claims)
- Reauthorize when the app client changes or offline refresh is no longer possible.
- URL tokens can leak through browser history and logs; avoid reusable credentials in URLs.

## Source Map

- [Demo UI](../app/pages/SessionToken.jsx)
- [Browser token and fetch helpers](../app/utils/app-bridge.js)
- [Server verification](../app/lib/session-token.server.js)
- [Service connector handler](../app/lib/public-endpoints.server.js)

## Official Shopify References

- [Session tokens](https://shopify.dev/docs/apps/build/authentication-authorization/session-tokens)
- [Authenticate requests from Shopify embedded apps](https://shopify.dev/docs/apps/build/authentication-authorization/session-tokens/set-up-session-tokens)
- [OAuth authorization code grant](https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens/authorization-code-grant)
- [App Bridge ID token API](https://shopify.dev/docs/api/app-bridge-library/apis/id-token)

## Demo

See the [Session Token (ID Token) demo](../../../wiki#session-token-id-token).
