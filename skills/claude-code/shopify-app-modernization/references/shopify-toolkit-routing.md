# Shopify AI Toolkit Routing

## Purpose

Use the [Shopify AI Toolkit](https://github.com/Shopify/shopify-ai-toolkit/blob/main/skills/shopify/SKILL.md) `shopify` skill and its topic guides for Shopify-specific changes. Use the documentation and validators available in the installed version. For third-party dependencies, check the package registry, upstream release notes and migration guides.

## Routing Table

| Repository surface | Toolkit topic | Required follow-up |
|---|---|---|
| Embedded App Home (iframe) | `polaris-app-home` | Validate Polaris web components and test App Bridge navigation |
| Admin UI extension or Shopify-hosted App Home | `polaris-admin-extensions` | Validate against the extension target and API version |
| Checkout UI extension | `polaris-checkout-extensions` | Validate target components and test checkout capabilities |
| Customer Account UI extension | `polaris-customer-account-extensions` | Validate target components and test order/profile data |
| POS UI extension | `pos-ui` | Validate target APIs and test supported POS devices |
| Shopify Function | `functions` | Validate input GraphQL against the exact Function API schema and run Function tests |
| Standalone theme | `liquid` | Validate changed files in the theme root, run [Theme Check](https://shopify.dev/docs/api/shopify-cli/theme/theme-check) and verify affected templates |
| Theme app extension | `liquid` | Validate in app block context and test blocks/embeds in a theme |
| Admin API | `admin` | Validate every generated GraphQL operation |
| Storefront API | `storefront-graphql` | Validate operations and test the selected access mode |
| Customer Account API | `customer` | Validate OAuth/OIDC flow and token type |
| App and extension configuration | `use-shopify-cli` | Validate TOML, supported targets and build configuration |
| App Store readiness | `app-store-review` | Run only for an app submission review |

If no topic fits, search the official documentation for the affected surface.

## Official Admin UI Extension Migration

For an Admin UI extension moving to `2025-10`, use `polaris-admin-extensions` with the [official migration guide](https://shopify.dev/docs/apps/build/admin/upgrading-to-2025-10) and the actual extension directory. Check the following after conversion to Preact and Polaris web components.

- `shopify.extension.toml` API version and target.
- Package dependencies.
- Extension-local TypeScript configuration.
- Generated `shopify.d.ts` and the global `shopify` API.
- Hook migration and event-handler semantics.
- Component-property mappings.
- Local rendering and real Admin behavior.

Do not copy the `2025-10` target blindly. Detect the current extension version, identify the requested target, and consult current Shopify documentation.

## Tool Invocation Rules

1. Load the relevant Shopify topic before generating code for that surface.
2. Keep the same Shopify MCP conversation context across related documentation and validation calls when the client requires it.
3. Detect the configured version and validate against the selected target for each surface. Update in-scope version pins consistently across clients, configuration and schemas. Avoid silently switching to `unstable` or `latest` aliases.
4. Validate generated component code immediately with the component validator.
5. Validate GraphQL against the exact Admin, Storefront, Customer, or Function schema.
6. Validate all changed theme files with the theme validator.
7. Use Shopify CLI for configuration and build validation, but do not deploy without authorization.
8. Review generated changes before continuing to the next subsystem.

## What AI Toolkit Does Not Prove

A successful conversion or validator result does not prove:

- OAuth and token lifecycle behavior.
- Session storage compatibility.
- Correct middleware ordering.
- Raw-body webhook verification.
- CORS preflight handling.
- CSP and iframe behavior.
- Correct JSON versus HTML response boundaries.
- Store-specific scopes and capabilities.
- Device-specific POS behavior.
- Preservation of business rules.

Cover these with behavior contracts and the regression checklist.
