# Install and Use the Claude Code Skill

This directory contains the Claude Code edition of `shopify-app-modernization`. Use Maintenance for recurring app and theme updates, or Modernization for architecture and framework migrations. Both preserve existing behavior.

## Prerequisites

- Claude Code with skill support.
- Git available in the target repository.
- Shopify AI Toolkit installed in Claude Code for Shopify-specific generation and validation.
- A Shopify development store for manual validation when implementation reaches Shopify-hosted surfaces.

If needed, install the Shopify AI Toolkit from a terminal.

```text
claude plugin install shopify-ai-toolkit@claude-plugins-official
```

See the [Shopify AI Toolkit installation guide](https://shopify.dev/docs/apps/build/ai-toolkit) for current instructions.

## Install for One Repository

Claude Code discovers project skills under `.claude/skills`. From the root of this repository, copy the skill into that directory:

```bash
mkdir -p .claude/skills
cp -R skills/claude-code/shopify-app-modernization .claude/skills/
```

Restart Claude Code or reload the project after installing it. The copied installation does not receive later updates made under `skills/claude-code/` automatically, so copy it again after updating this repository.

## Install for the Current User

From this repository root:

```bash
mkdir -p "$HOME/.claude/skills"
cp -R skills/claude-code/shopify-app-modernization "$HOME/.claude/skills/"
```

User-level skills apply to every repository opened by that user. Use the project installation when a team should receive and version the skill together with a project.

Claude Code skill locations and invocation are documented in the [official Claude Code skills guide](https://code.claude.com/docs/en/skills).

## Verify the Installation

Start a new Claude Code session in the target repository and ask:

```text
What skills are available for Shopify modernization?
```

The response should include `shopify-app-modernization`. The skill should also appear as `/shopify-app-modernization` when user-invocable skills are listed.

## Use the Skill

Invoke `/shopify-app-modernization` directly or ask Claude Code to use the skill by name.

### Maintenance

The [CI/CD guide](../../../docs/17-maintenance.md) shows how to reuse the JSON tests with any agent. Its scheduled workflow uses Codex.

Audit versions without editing files or creating a branch.

```text
/shopify-app-modernization Audit this Shopify app and its extensions for dependency and API updates. Compare installed, latest stable and compatible target versions. Report breaking changes and blockers.
```

Implement a full refresh while keeping the architecture.

```text
/shopify-app-modernization Update this app and all workspaces to compatible stable Shopify APIs and dependencies, including third-party libraries and devDependencies. Adapt the code, run regression checks and report before and after versions.
```

Limit updates to a standalone theme.

```text
/shopify-app-modernization Update only the standalone theme in theme/. Check its build tools, bundled libraries and CDN references. Preserve merchant customizations, run Theme Check and report any preview checks still needed.
```

### Modernization

Audit without editing:

```text
/shopify-app-modernization Audit this legacy Shopify app. Inventory the server framework, authentication, routes, webhooks, extensions, API versions, and migration risks. Do not change files.
```

Create a migration plan:

```text
/shopify-app-modernization Plan an Express-to-React-Router migration. Preserve every public endpoint and Shopify authentication behavior, and identify the Shopify AI Toolkit skills and validators required for each phase.
```

Implement a migration:

```text
/shopify-app-modernization Modernize this app. Establish behavior contracts, migrate in reviewable phases, and run the applicable regression checklist.
```

Review an existing migration:

```text
/shopify-app-modernization Review this migration against the previous release and current Shopify documentation. Lead with behavior regressions and missing validation.
```

## Branch Behavior

The dedicated-branch rule applies only when the user explicitly invokes this skill by name or invocation syntax, or when the prompt explicitly requests branch isolation. Automatic skill matching alone does not enable the rule.

- Audit or planning with no file changes stays on the current branch.
- Implementation first checks whether the user has supplied a dedicated migration branch.
- If no dedicated migration branch exists, the skill creates one before the first edit, following repository naming rules.
- Routine work that does not invoke this skill is unaffected.
- A separate directory or repository is not required. Use one only when the user requests it or both implementations must run side by side.

## Shopify AI Toolkit Integration

For Shopify changes the skill selects the matching topic in the Toolkit’s `shopify` skill. For third-party changes it uses upstream release notes and migration guides.

- [Shopify AI Toolkit](https://shopify.dev/docs/apps/build/ai-toolkit)
- [Toolkit topics and validation](./references/shopify-toolkit-routing.md)

## Remove the Installation

Delete the copied skill from `.claude/skills/shopify-app-modernization` or `$HOME/.claude/skills/shopify-app-modernization`. The source files under this repository's `skills/claude-code/` directory remain unchanged.
