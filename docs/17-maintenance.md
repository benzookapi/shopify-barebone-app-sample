# Daily maintenance and golden master tests

Use the [modernization skill](../README.md#shopify-app-modernization) to update dependencies while keeping the current architecture. A **golden master** is a reviewed record of how a known-good version behaves for specific inputs. A deterministic test compares the proposed version with that record. The agent can suggest fixes. The test runner decides whether the observed results match.

[Local example](#try-the-web-pixel-example) · [Admin Link](#adapt-the-pattern-to-admin-link) · [Themes](#adapt-the-pattern-to-a-standalone-theme) · [What still needs a developer](#what-the-sample-does-not-automate) · [AI in CI/CD](#where-the-ai-model-runs) · [GitHub Actions setup](#enable-in-a-fork)

## Try the Web Pixel example

Run these commands from the repository root with Node.js 20.19 or later. The [runner](../skills/maintenance/golden.mjs) calls the [GA4 mapper](../extensions/my-web-pixel-ext/src/ga4.js) with synthetic customer events. It needs no store, package installation or network connection.

```sh
node skills/maintenance/golden.mjs replay
```

The [approved JSON](../skills/maintenance/web-pixel.json) covers three cases. Adding two items must produce an `add_to_cart` event with quantity 2 and value 25 USD. A missing cart line and an unrelated event must each return `null`. Changing the quantity to 1 in a scratch copy of the mapper makes only `two-items` fail and returns a nonzero exit status.

### Record once on a known-good revision

1. Review the scenario IDs, inputs and expected business behavior. Include empty data and error paths. Use synthetic data and stub external writes.
2. From a clean revision, record to a **new** file. The runner reads the existing input cases, recomputes outputs and records the source commit. It refuses to overwrite an existing file.
3. Review the diff, including any behavior the current code gets wrong. Promote accepted changes to `web-pixel.json` in a separate review. Keep recording out of the daily update job.

```sh
node skills/maintenance/golden.mjs record /tmp/web-pixel-review.json
diff -u skills/maintenance/web-pixel.json /tmp/web-pixel-review.json
```

A new source commit alone can produce a diff. To add a case, give it a unique `id`, an `input` and an `expected` value in the proposed reference. Review the new behavior before accepting it.

### Replay on every change

Use identical fixtures, runtime and comparison rules on the base and candidate. If the base fails, investigate it before attempting an update. The [PR workflow](../skills/maintenance/replay.yml) reads the runner, verification script and expectations from the PR's **base commit**. Changing expectations in the update PR cannot fix a mismatch.

Compare meaningful fields exactly, including amounts, order and counts. Normalize only known volatile fields such as a generated timestamp. Check relationships between generated IDs. Exclude credentials, real customer data and browser sessions from fixtures and logs.

| Surface | Record | Assert during replay |
| --- | --- | --- |
| HTTP or GraphQL | Request or operation, variables and stubbed responses | Status, data, errors and expected writes |
| Admin UI | Named actions and a test resource | Navigation, selected ID and rendered data |
| Shopify Functions | Function input and configuration | Ordered operations, targets and amounts |
| Web Pixel | Customer event and context | Payload or intentional absence of an event |
| Standalone theme | Template, settings, selected variant and cart steps | Correct item, quantity, total and section reload |
| Visual layout | Reference screenshot path, browser, viewport and fonts | Reviewed image diff with dynamic areas masked |

### Adapt the pattern to Admin Link

The [Admin Link scenario](../skills/maintenance/admin-link.json) opens a product, filters **More actions**, chooses **Admin Link - Product Details**, checks the selected ID, GraphQL product and errors, then uses **Go back**. The [Playwright adapter](../skills/maintenance/admin-link.mjs) maps each named action to a known browser operation.

In an existing [Playwright test suite](https://playwright.dev/docs/test-parameterize), set the JSON fixture to a synthetic product in an English development store. Supply an authorized test page, the locator for the embedded app frame and the store's Admin root. Adjust the locator to your app.

```js
import { replayAdminLink } from "./skills/maintenance/admin-link.mjs";

await replayAdminLink(
  page,
  page.frameLocator('iframe[src*="/adminlink"]'),
  "https://admin.shopify.com/store/YOUR_DEV_STORE",
);
```

The scheduled example runs the Web Pixel comparison and the project's build and test suite. It leaves this store-dependent test to your browser suite.

### Adapt the pattern to a standalone theme

Run the theme's asset build and [Theme Check](https://shopify.dev/docs/api/shopify-cli/theme/theme-check). In a test preview, select a variant, add two items and assert the cart quantity and total. Reuse the same product, locale, browser, fonts and viewport on each run. Keep mobile and desktop baselines separate.

```sh
shopify theme check --path ./theme
```

For layout changes, add a [Playwright screenshot assertion](https://playwright.dev/docs/test-snapshots) after the functional checks. For example, compare the product form with `await expect(page.locator("form[action$='/cart/add']").first()).toHaveScreenshot("product-form.png")`. Review image updates separately from dependency changes.

## What the sample does not automate

**A developer still decides what to test and writes the code that exercises it.** The Web Pixel example starts with three hand-picked inputs in [web-pixel.json](../skills/maintenance/web-pixel.json). The [runner](../skills/maintenance/golden.mjs) already knows to call `buildGa4Payload`. Running `record` recomputes outputs for those inputs. It cannot discover a checkout flow or generate a browser test for a new theme.

The solid path shows the work needed for a new project today. The dashed path is a **proposed extension** that would let AI draft scenarios and test code. Neither workflow in this repository implements that path.

```mermaid
flowchart TD
    project[Existing app or theme] -->|Today| choose[Developer selects critical behavior]
    choose --> write[Developer writes inputs and test code]
    project -.->|Proposed only| inspect[AI inspects the project]
    inspect -.-> draft[AI drafts scenarios and test code]
    draft -.-> review[Developer reviews coverage and code]
    write --> run[Run cases on a trusted revision]
    review -.-> run
    run --> capture[Save observed outputs in a new JSON file]
    capture --> decide{Developer approves the behavior?}
    decide -->|No| reject[Investigate before accepting]
    decide -->|Yes| baseline[(Approved JSON for replay)]

    classDef proposed fill:#FFF3D6,stroke:#986200,color:#543400,stroke-width:2px,stroke-dasharray:5 4
    class inspect,draft proposed
```

For example, a test that adds **one** item would miss a mapper that always reports `1`. The `two-items` case exposes that bug. Recording a broken mapper could also save `1` as the expected value. Review the result against the business rule before approving it.

## CI/CD workflow

### Where the AI model runs

The [daily workflow](../skills/maintenance/daily.yml) has two steps that can invoke `openai/codex-action`, shown in green. **Propose compatible updates** asks Codex to update dependencies and adapt the code. **Try one repair** asks Codex to diagnose and fix a failed candidate once. The [modernization skill](../skills/codex/shopify-app-modernization/SKILL.md) supplies the procedure and the Shopify AI Toolkit provides Shopify guidance and validators.

```mermaid
flowchart TD
    scan[scan.mjs checks packages and API pins] -->|No candidates| stop[Stop before AI]
    scan -->|Candidates| base{Base checks pass?}
    base -->|No| fail[Report existing failure]
    base -->|Yes| update[Codex AI proposes code updates]
    update -->|No changes| skip[Report deferrals]
    update -->|Patch| check[verify.sh builds, tests and replays JSON]
    check -->|First failure| repair[Codex AI attempts one repair]
    repair --> retry[verify.sh repeats the same checks]
    check -->|Pass| pr[GitHub CLI opens a draft PR]
    retry -->|Still failing| red[Fail the run and flag the draft PR]
    retry -->|Pass| pr
    red -->|After fixes| gate[Review and run independent PR checks]
    pr --> gate
    gate -->|Approved and green| merge[Manual or automatic merge]
    merge --> deploy[Existing deployment pipeline]

    classDef ai fill:#C1F5CD,stroke:#08754D,color:#063D2D,stroke-width:2px
    class update,repair ai
```

**Neither `record` nor `replay` calls an AI model.** During replay, Node.js compares the entire actual output with the approved JSON using `assert.deepStrictEqual`. In the Web Pixel demo, an actual quantity of `1` against an expected `2` fails the test and returns exit code `1`. A repair must make the implementation pass the same comparison.

The [PR workflow](../skills/maintenance/replay.yml) independently checks the proposed merge using the base commit's runner and JSON. Both workflow examples are inactive under `skills/maintenance/`. The repository owner controls merging and deployment.

### Enable in a fork

1. Merge the approved samples into the default branch. Copy [replay.yml](../skills/maintenance/replay.yml) to `.github/workflows/` first. Confirm the checks on a test PR and require the **replay** job before merging.
2. Configure `OPENAI_API_KEY` as a GitHub Actions secret for the [Codex action](https://developers.openai.com/codex/github-action/). Enable [PR creation](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository#preventing-github-actions-from-creating-or-approving-pull-requests) only where allowed. Review the permitted paths and pin third-party actions to reviewed commits for production.
3. Copy `daily.yml` to `.github/workflows/` on the default branch. Start with `workflow_dispatch` alone for a trial. The supplied [schedule](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#onschedule) runs at 18:17 UTC, or 03:17 JST the next day. Enable it in only one mirror.
4. Review the first draft and its logs. A [GitHub token](https://docs.github.com/en/actions/concepts/security/github_token) can require approval for subsequent PR checks. Never treat a missing check as a pass. Keep major upgrades and changes to authentication, permissions or checkout under manual review.

### What the sample automates

- **Detection.** [scan.mjs](../skills/maintenance/scan.mjs) checks pnpm root and workspace dependencies, including third-party development tools. It flags older literal quarterly API pins in tracked Shopify TOMLs for review. Confirm supported targets against [Shopify versioning](https://shopify.dev/docs/api/usage/versioning). A calendar quarter alone cannot establish compatibility. Add checks for other ecosystems, environment overrides, vendored assets and unversioned APIs as needed.
- **Updates.** The workflow skips an existing maintenance PR. With candidates, it checks the base, creates a dedicated branch and loads the Codex skill and Shopify AI Toolkit. It asks for compatible upgrades and code adaptations. Report unavailable documentation or validators and defer unverified changes. A scheduled run can repeat while unsupported updates remain.
- **Verification.** [verify.sh](../skills/maintenance/verify.sh) builds, runs the existing tests and replays the golden master. A failed candidate gets one repair attempt. A remaining failure stays red. Reviewable patches go to draft PRs, including failed candidates. A separate write-enabled job checks file scope and opens the PR without running candidate code.
- **Release.** The example edits existing files only and never merges, deploys or publishes a theme. For automatic delivery, require independent checks and review on the exact candidate. Enable auto-merge only for eligible changes and deploy from the protected branch. Keep the previous release available for rollback.

This sample ignores `pnpm-lock.yaml`. A clean install can already include newer releases within declared ranges. The scan describes that fresh resolution and cannot reconstruct the deployed dependency tree. For reproducible upgrades, use a reviewed lockfile or retain the deployment's resolved dependency inventory.

When adapting the workflows to another repository, adjust the scan, allowed patch paths and verification commands together. A theme without a package manifest can skip pnpm and check versioned assets instead. Keep the reviewed runner independent of the update. The same tests work with the [Claude Code skill](../skills/claude-code/shopify-app-modernization/INSTALL.md) or a manually prepared patch.
