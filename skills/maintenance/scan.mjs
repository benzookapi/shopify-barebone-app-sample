// Read-only after dependency installation. A candidate still needs a compatibility review.
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

function outdated(scope) {
  const result = spawnSync("pnpm", [scope, "outdated", "--format", "json"], {
    encoding: "utf8", stdio: ["ignore", "pipe", "inherit"],
  });
  if (result.error) throw result.error;
  const raw = result.stdout.trim();
  if (result.status === 0 && !raw) return {};
  let entries;
  try {
    entries = JSON.parse(raw);
  } catch {
    throw new Error("pnpm " + scope + " outdated failed. Check the lockfile and registry access.");
  }
  // pnpm 10 also exits 1 for a successful query that found updates.
  if (![0, 1].includes(result.status) || !entries || Array.isArray(entries) ||
      typeof entries !== "object" || (result.status === 1 && !Object.keys(entries).length) ||
      Object.values(entries).some(item => typeof item?.latest !== "string")) {
    throw new Error("Incomplete pnpm outdated result for " + scope);
  }
  return entries;
}

const root = outdated("-w");
const workspace = outdated("-r");
const now = new Date();
const month = 1 + 3 * Math.floor(now.getUTCMonth() / 3);
const quarter = now.getUTCFullYear() + "-" + String(month).padStart(2, "0");
const review = [];
const paths = execFileSync("git", ["ls-files", "-z", "*shopify*.toml"], { encoding: "utf8" });
for (const path of paths.split("\0").filter(Boolean)) {
  // Only literal quarterly pins are comparable. Never select an API version by date alone.
  const text = readFileSync(path, "utf8");
  for (const [, version] of text.matchAll(/^\s*api_version\s*=\s*["'](\d{4}-(?:01|04|07|10))["']/gm)) {
    if (version < quarter) review.push({ path, version });
  }
}
const needed = Object.keys(root).length + Object.keys(workspace).length + review.length > 0;
console.log(JSON.stringify({ needed, root, workspace, quarter, review }, null, 2));
