// Playwright adapter for an English development store. The test suite supplies its own page.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

export async function replayAdminLink(page, appFrame, storeRoot) {
  const scenario = JSON.parse(readFileSync(new URL("./admin-link.json", import.meta.url), "utf8"));
  const { productId, title } = scenario.fixture;
  const product = new URL(storeRoot.replace(/\/$/, "") + "/products/" + productId);
  const onProduct = url => url.origin === product.origin && url.pathname === product.pathname;
  const actions = {
    openProduct: async () => {
      await page.goto(product.href);
      await page.waitForURL(onProduct);
    },
    openMenu: step => page.getByRole("button", { name: step.label, exact: true }).click(),
    filter: step => page.getByPlaceholder(step.placeholder).fill(step.value),
    select: step => page.getByText(step.label, { exact: true }).click(),
    checkDetails: async () => {
      await page.waitForURL(url => url.pathname.replace(/\/$/, "").endsWith(scenario.expected.appPath));
      const badge = appFrame.locator('s-badge[tone="info"]');
      assert.equal((await badge.innerText()).trim(), productId);
      const { response } = JSON.parse(await appFrame.locator("pre").innerText());
      assert.deepEqual(response.errors ?? [], scenario.expected.graphqlErrors);
      assert.equal(response.data.product.id, "gid://shopify/Product/" + productId);
      assert.equal(response.data.product.title, title);
    },
    return: async step => {
      await appFrame.getByText(step.label, { exact: true }).click();
      await page.waitForURL(onProduct);
    },
  };

  assert.deepEqual(scenario.steps.map(step => step.action), Object.keys(actions));
  for (const step of scenario.steps) await actions[step.action](step);
}
