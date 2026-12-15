---
name: shopify-app-modernization
description: Maintain Shopify apps, extensions and standalone themes or modernize legacy apps. Use for dependency audits, stable Shopify API and third-party library upgrades, breaking-change fixes, and migrations involving Express, Koa, Remix, React Router, embedded authentication, Preact, Polaris or Shopify CLI templates.
---

# Shopify App Modernization

Preserve existing behavior while updating dependencies or migrating architecture. Use Shopify AI Toolkit for Shopify-specific guidance and validation, and each library’s upstream documentation for third-party changes.

## Operating Principles

1. Preserve observable behavior before improving structure.
2. Do not infer that a new Shopify CLI template makes a framework rewrite mandatory.
3. Separate required platform upgrades from optional framework modernization.
4. When the user explicitly invokes this skill by name or invocation syntax and implementation will modify files, ensure that work is on a dedicated migration branch before the first edit. Apply the same rule when the prompt explicitly requests branch isolation. Do not infer this requirement merely because the skill matched automatically.
5. Delegate supported surface migrations to Shopify AI Toolkit instead of maintaining a competing component or API mapping.
6. Use Shopify MCP-backed documentation and validators before relying on memory.
7. Keep business rules, stored data, public endpoints, and integration contracts unless the user explicitly approves a behavior change.
8. Never report a migration as complete from a successful build alone. Run the risk-based checks in [references/regression-checklist.md](references/regression-checklist.md).

## Select the Working Mode

Only **Implement** changes files or creates a branch. Treat investigation, design and opinion requests as read-only.

- **Audit** inventories the current state, risks and recommended targets.
- **Plan** sequences changes and defines behavior to preserve and how to check it.
- **Implement** starts with an audit, then applies and verifies each group of changes.
- **Review** compares an existing diff with the baseline, upstream guidance and regression checklist.

## Shopify AI Toolkit Prerequisite

Before generating Shopify-specific code:

1. Check whether the Shopify AI Toolkit plugin and the relevant Shopify skill are available in the current Claude Code session.
2. Use the matching topic of the `shopify` skill for the detected surface.
3. Use the available Toolkit documentation search and validators for the target version.
4. If a required toolkit capability is unavailable, report that limitation instead of pretending to invoke it. Continue independent work and identify any Shopify changes that still need tooling or an approved fallback.

For version-specific migrations, follow [Toolkit routing](references/shopify-toolkit-routing.md).

## Shared Setup

### Establish Repository Safety

- Read `CLAUDE.md`, `AGENTS.md`, repository instructions, and existing documentation.
- Check the current branch, worktree status, remotes, package manager, and deployment configuration.
- Identify uncommitted user changes and generated files. Never revert unrelated work.
- Locate a pre-migration tag, branch, release, or commit when available.
- When the dedicated-branch rule applies, reuse a migration branch identified by the user or create one before editing. Follow repository branch-naming rules. Otherwise, retain the current branch unless other instructions require a change.
- Keep the migration in the existing repository by default. Use an adjacent scaffold or worktree only when the user requests it or a side-by-side runnable comparison is technically necessary.

### Choose the Scope

Choose the scope independently of Audit, Plan, Implement, or Review. Honor narrower requests such as one workspace, a single library, or patch releases only.

- **Maintenance (Maintain)** keeps the current architecture. Use it for routine updates to an app, extension, standalone theme, or a mix of these. Follow Maintenance Workflow and Shared Validation and Reporting. Skip the modernization steps.
- **Modernization** covers framework, authentication, or extension migrations. Follow the modernization workflow. If the request also includes dependency maintenance, separate those changes from the migration so each can be tested and rolled back independently.

## Maintenance Workflow

### Inventory and Select Versions

1. Identify each in-scope project root, workspace, extension, and standalone theme. Check manifests, catalogs, lockfiles, runtime pins, CI and hosting constraints. Include nested projects outside the workspace globs. Exclude installed dependencies and generated bundles from the manifest inventory.
2. For a full refresh, include Shopify and third-party runtime, development and optional dependencies. Check peer ranges and consumers separately. Preserve local, workspace, Git and patched dependencies unless an intentional update is in scope. Trace stale transitive dependencies through their owners.
3. Compare declared ranges and resolved versions with stable releases from the configured registry. Use the project's package manager to check both the root and workspaces. Cross-check for omitted packages. Mark unverifiable versions unknown.
4. For Shopify APIs, inspect clients, environment defaults, webhooks, app and extension TOMLs and generated schemas. Check supported versions, targets and changes per surface using [Toolkit routing](references/shopify-toolkit-routing.md). Preserve intentional preview pins unless changing them is requested. Keep package and API version decisions separate.
5. Read upstream release notes and migration guides across skipped versions. Map breaking changes and deprecations to actual usage. Check engine and peer requirements before choosing compatible groups.
6. Target the latest compatible stable release within the requested scope, including compatible major upgrades for a full refresh. Record the latest stable version separately from the selected target. If a release requires a framework replacement, an unsupported runtime or breaking a public contract, defer that part with the reason and continue independent updates.

For a full pnpm workspace audit with a lockfile, use `pnpm -w outdated --format json` and `pnpm -r outdated --format json`. Deduplicate by project and dependency. Exit code 1 can indicate updates or a failed check. Verify the JSON and diagnostics. Without a lockfile, compare manifests with registry metadata and report missing resolutions. A fresh install cannot prove what was deployed.

For a standalone theme, inspect Liquid, sections, blocks, snippets, templates, settings, locales and the asset pipeline even without a package manifest. Trace vendored libraries and versioned CDN references to their upstream sources. Preserve merchant settings, schema IDs, customizations and app integrations. Flag unidentified or locally modified assets for review before replacement.

### Apply and Verify Updates

Run this section in **Implement** mode only.

- Before editing, capture the relevant build, test and runtime baseline. For themes, record representative storefront and editor behavior when preview access is available. Distinguish pre-existing failures from new ones. For scheduled updates or recorded scenarios, follow [regression replay](references/regression-checklist.md#regression-replay).
- Update compatible groups together, such as a framework and its adapters or a bundler and its plugins. Isolate unrelated major upgrades. Update the owning manifests, catalogs and versioned asset references with the existing tooling and lockfile policy. Preserve version conventions and resolve peer conflicts without forcing installs.
- Install from the updated manifests, review lockfile changes and verify the resolved versions. Migrate affected imports, call sites, types, configuration, build scripts, API operations and tests using upstream guidance. Regenerate affected types and assets from source.
- After each group, run relevant builds, type checks, lint, tests and Shopify validation. Fix regressions and rerun affected checks. If blocked, isolate the failing group, preserve unrelated changes and document what remains. Update existing documentation affected by the change.

### Maintenance Report

Use one row per workspace and package, asset or API. Group unchanged items with identical outcomes. Link the evidence for breaking changes and version constraints.

| Project / item | Before (declared and resolved) | Latest stable | Target | After | Status and reason |
| --- | --- | --- | --- | --- | --- |

For Audit and Plan, leave After unset and list the proposed groups and checks. For Implement and Review, verify the actual result from the resolved dependency tree, assets or API configuration. Include code adaptations, checks run or skipped, deferred updates and the rollback point. Never claim a proposed or unverified version is installed.

## Modernization Workflow

### 1. Inventory the Application

Inspect at least:

- Server framework and runtime: Express, Koa, Remix, React Router, custom Node server, or another stack.
- Shopify packages, versions, API versions, CLI version, and package manager.
- HTTP routes and methods, including `OPTIONS`, callbacks, app proxy routes, webhooks, and public pages.
- OAuth, online/offline access tokens, session tokens, HMAC verification, session storage, uninstall behavior, and token refresh logic.
- Embedded and non-embedded entry points, App Bridge initialization, CSP, iframe escape, and navigation.
- Admin, Storefront, Customer Account, and Partner API calls.
- UI extensions, Functions, theme app extensions, web pixels, Flow actions, and post-purchase surfaces.
- Databases, queues, external services, environment variables, and deployment assumptions.
- Tests, logs, manual setup steps, and existing operational documentation.

Use [references/backend-migration.md](references/backend-migration.md). Produce an inventory table before selecting a target architecture.

### 2. Capture Behavior Contracts

For every externally reachable route or extension, record:

- Method, path or extension target, caller, and authentication mechanism.
- Required query parameters, headers, body shape, and raw-body requirements.
- Success response, redirect, error response, CORS policy, and security headers.
- Shopify scopes, token type, API operation, and persisted data.
- Side effects such as webhook registration, database writes, cart mutation, or printing.
- A reproducible baseline test or log signature.

Treat these contracts as migration acceptance criteria. Do not rely only on file-by-file parity.

### 3. Choose a Migration Strategy

Choose one strategy per subsystem:

- **Maintain** keeps the framework and follows the maintenance workflow for updates in scope.
- **Adapt**: introduce current Shopify packages within the existing server.
- **Replace**: scaffold the target framework and port behavior route by route.
- **Isolate**: keep a plain HTML, app proxy, webhook, or external service endpoint outside the embedded app shell.
- **Retire**: remove behavior only with explicit approval and evidence that it is unused.

Explain why the selected strategy fits this repository. Do not force React Router solely because it is the current Shopify template.

### 4. Delegate Shopify-Specific Work

Read [references/shopify-toolkit-routing.md](references/shopify-toolkit-routing.md).

- Use the matching Toolkit topic for each supported surface.
- Supply the actual extension directory, current API version, target API version, and behavior constraints.
- Use current Shopify documentation for the detected target.
- Validate generated components, GraphQL, Function queries, and theme files with the corresponding toolkit validators.
- Review the generated diff before moving to another subsystem.

### 5. Implement in Reviewable Increments

Use dependency order:

1. Runtime, package manager, configuration, environment contracts and shared API client setup.
2. Session storage, OAuth, token lifecycle, HMAC, and webhook authentication.
3. Server routes and authenticated API operations.
4. Embedded shell, App Bridge, CSP, navigation, and public-page isolation.
5. UI extensions and their server endpoints.
6. Functions, themes, web pixels, and optional surfaces.
7. Documentation and deployment configuration.

Keep UI document routes separate from JSON or other resource routes. Preserve HTTP methods and content types. Handle preflight requests before framework routing rejects them.

After each increment:

- Build or type-check the affected workspace.
- Run focused tests.
- Run Shopify validation tools.
- Compare the behavior contract.
- Update existing documentation made stale by the change.

## Shared Validation and Reporting

Apply [references/regression-checklist.md](references/regression-checklist.md) according to the affected surfaces. Clearly separate:

- Automated checks completed.
- Manual Shopify Admin, checkout, storefront, customer account, or POS checks completed.
- Checks that require credentials, a development store, deployment, or user action.
- Intentional behavior changes.
- Remaining deprecated packages, API versions, and migration risks.

### Modernization Outputs

For an audit or plan, produce:

1. Current-state inventory.
2. Behavior-contract table.
3. Target recommendation and alternatives.
4. Sequenced migration plan with risk and validation per phase.
5. Blockers and manual Shopify tests.

For implementation, additionally produce:

1. A scoped change summary.
2. Validation evidence.
3. Remaining work and rollback boundary.

## Guardrails

- Apply the dedicated-branch requirement only when this skill is explicitly invoked or the prompt explicitly requests branch isolation. Do not impose it on unrelated repository work.
- Require explicit authorization for credential rotation, app reinstallation, deployment, theme uploads or publication, and production data changes.
- Do not expose access tokens, session tokens, authorization codes, HMAC secrets, or webhook payload PII in reports.
- Do not silently replace custom authentication or persistence with a template default.
- Do not discard old routes until callers and webhook registrations have been traced.
- Do not assume a `200` document response proves that OAuth, hydration, extension rendering, or client-side JSON loading succeeded.
- Do not use one sample application's implementation as universal boilerplate. Extract behavior and verify the target against current Shopify documentation.

## References

- Read [references/backend-migration.md](references/backend-migration.md) for framework detection, route mapping, and behavior-contract templates.
- Read [references/shopify-toolkit-routing.md](references/shopify-toolkit-routing.md) before invoking Shopify AI Toolkit skills and validators.
- Read [references/regression-checklist.md](references/regression-checklist.md) before planning tests or declaring completion.
- Read [references/field-lessons.md](references/field-lessons.md) when diagnosing failures after a seemingly successful migration.
