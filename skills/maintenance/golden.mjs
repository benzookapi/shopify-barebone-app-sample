// Keep this runner and its reference data on the reviewed side of the comparison.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

const [mode, output, ...extra] = process.argv.slice(2);
if (extra.length || !(mode === "record" && output || mode === "replay" && !output)) {
  throw new Error("Run from the project root. Use replay or record <new-file.json>.");
}

const reference = JSON.parse(readFileSync(new URL("./web-pixel.json", import.meta.url), "utf8"));
const cases = reference.scenarios;
assert.ok(Array.isArray(cases) && cases.length, "Missing scenarios");
const ids = new Set();
for (const scenario of cases) {
  const { id, input } = scenario;
  assert.ok(typeof id === "string" && id.trim() && !ids.has(id), "Missing or duplicate case ID");
  assert.ok(typeof input?.name === "string" && Object.hasOwn(scenario, "expected"), id);
  ids.add(id);
}

const mapper = "extensions/my-web-pixel-ext/src/ga4.js";
const { buildGa4Payload } = await import(pathToFileURL(resolve(mapper)));
if (mode === "record") {
  // Use a clean mapper so the recorded revision identifies the actual implementation.
  const git = (...args) => execFileSync("git", ["-c", "core.fsmonitor=false", ...args], { encoding: "utf8" }).trim();
  assert.equal(git("status", "--porcelain", "--", mapper), "", "Record from a clean mapper");
  const source = git("rev-parse", "HEAD");
  const scenarios = cases.map(({ id, input }) => {
    const expected = buildGa4Payload(structuredClone(input));
    assert.notEqual(expected, undefined, id);
    return { id, input, expected };
  });
  writeFileSync(output, JSON.stringify({ source, scenarios }, null, 2) + "\n", { flag: "wx" });
  console.log("Recorded", scenarios.length, "cases from", source, "in", output);
} else {
  for (const { id, input, expected } of cases) {
    test(id, () => assert.deepStrictEqual(buildGa4Payload(input), expected));
  }
}
