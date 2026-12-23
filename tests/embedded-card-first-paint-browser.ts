/** Exercise cold navigation with the real wrapper module and a deliberately delayed CSS/leaf registration. */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { chromium, webkit } from "playwright";
import { unzipSync } from "fflate";

const zip = process.argv[2]
  ? unzipSync(await readFile(process.argv[2]))
  : undefined;
const fixture = `
<main></main><script type="module">
import "/dist/ui/embedded-card.mjs";
const mount = (config, width) => {
  const el = document.createElement("harborline-card");
  el.style.width = width + "px";
  el.setConfig(config);
  el.hass = {states:{}};
  document.querySelector("main").append(el);
  return el;
};
window.mountCards = () => {
  document.querySelector("main").replaceChildren();
  mount({variant:"accent",title:"Calendar preview",details:"Upcoming",card:{type:"custom:fixture-calendar"}}, 320);
  mount({variant:"pill",title:"Compact status",details:"All ready",wide_card:{type:"custom:harborline-fixture-child"}}, 320);
  mount({variant:"pill",title:"Phone status",details:"All ready",wide_card:{type:"custom:harborline-fixture-child"}}, 160);
  mount({variant:"pill",title:"Missing wide child",wide_card:{type:"custom:harborline-fixture-missing"}}, 320);
};
class Calendar extends HTMLElement { setConfig() { this.textContent = "Calendar events"; } }
customElements.define("fixture-calendar", Calendar);
window.registerLeaf = () => {
  if (customElements.get("harborline-fixture-child")) return;
  class Leaf extends HTMLElement { setConfig() { this.style.display="block"; this.style.height="180px"; this.textContent="Full child content"; } }
  customElements.define("harborline-fixture-child", Leaf);
};
window.mountHung = () => {
  document.querySelector("main").replaceChildren();
  window.loadCardHelpers = () => new Promise(resolve => {
    window.resolveHelper = () => resolve({createCardElement() {
      throw new Error("Superseded helper must not create a child");
    }});
  });
  mount({variant:"pill",title:"Helper fallback",wide_card:{type:"picture-entity",entity:"camera.fixture"}},320);
};
window.mountCards();
</script>`;
const server = createServer(async (request, response) => {
  const path = request.url ?? "/";
  if (path.startsWith("/dist/")) {
    try {
      const file = path.slice(6);
      const data = zip
        ? zip[file]
        : await readFile(new URL(".." + path, import.meta.url));
      if (!data) return void response.writeHead(404).end();
      response
        .writeHead(200, {
          "Content-Type": path.endsWith(".css")
            ? "text/css"
            : "text/javascript",
          "Cache-Control": "no-store",
        })
        .end(data);
    } catch {
      response.writeHead(404).end();
    }
    return;
  }
  response.writeHead(200, { "Content-Type": "text/html" }).end(fixture);
});
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
try {
  const address = server.address();
  assert(address && typeof address !== "string");
  const browser = process.env.HARBORLINE_EMBEDDED_WEBKIT
    ? await webkit.launch()
    : await chromium.launch({
        executablePath:
          process.env.HARBORLINE_CHROMIUM_PATH ||
          process.env.HARBORLINE_CHROMIUM,
        args: ["--no-sandbox"],
      });
  try {
    for (const colorScheme of ["light", "dark"] as const) {
      const page = await browser.newPage({
        viewport: { width: 1366, height: 900 },
        colorScheme,
      });
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      let release!: () => void;
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route("**/styles/theme.css", async (route) => {
        await held;
        await route.continue();
      });
      await page.goto(`http://127.0.0.1:${address.port}`, {
        waitUntil: "domcontentloaded",
      });
      const cards = page.locator("harborline-card");
      await cards.nth(3).waitFor({ state: "attached" });
      const accent = cards.nth(0).locator("ha-card.embedded-card");
      const wide = cards.nth(1).locator("ha-card.embedded-card");
      const phone = cards.nth(2).locator("ha-card.embedded-card");
      assert(
        !(await accent.isVisible()),
        "Accent content must not flash before its stylesheet loads",
      );
      assert(
        !(await wide.isVisible()),
        "Wide placement must not flash a compact pill before registration",
      );
      assert(await cards.nth(0).locator(".embedded-card-loading").isVisible());
      assert(await cards.nth(1).locator(".embedded-card-loading").isVisible());
      release();
      await accent.waitFor({ state: "visible" });
      assert.match(
        await accent.evaluate((el) => getComputedStyle(el).backgroundImage),
        /data:image\/svg\+xml/,
      );
      await phone.waitFor({ state: "visible" });
      assert(
        !(await wide.isVisible()),
        "Wide child loading is independent of CSS completion",
      );
      // Cross the breakpoint before registration; the pending desktop mount
      // must not replace the newly selected phone presentation.
      await cards.nth(1).evaluate((el) => {
        (el as HTMLElement).style.width = "160px";
      });
      await wide.waitFor({ state: "visible" });
      await page.evaluate(() =>
        (window as unknown as { registerLeaf: () => void }).registerLeaf(),
      );
      assert(await wide.isVisible());
      assert.equal(
        await cards.nth(1).locator("harborline-fixture-child").count(),
        0,
      );
      await cards.nth(1).evaluate((el) => {
        (el as HTMLElement).style.width = "320px";
      });
      await cards
        .nth(1)
        .getByText("Full child content")
        .waitFor({ state: "visible" });
      assert(!(await wide.isVisible()));
      await cards.nth(1).evaluate((el) => {
        (el as HTMLElement).style.width = "160px";
      });
      await wide.waitFor({ state: "visible" });
      await cards.nth(1).evaluate((el) => {
        (el as HTMLElement).style.width = "320px";
      });
      await cards
        .nth(1)
        .getByText("Full child content")
        .waitFor({ state: "visible" });
      await cards
        .nth(3)
        .locator("ha-card.embedded-card")
        .waitFor({ state: "visible", timeout: 7000 });
      // Recreate the view, as Lovelace does on navigation.
      await page.evaluate(() =>
        (window as unknown as { mountCards: () => void }).mountCards(),
      );
      await cards
        .nth(0)
        .locator("ha-card.embedded-card")
        .waitFor({ state: "visible" });
      await cards
        .nth(1)
        .getByText("Full child content")
        .waitFor({ state: "visible" });
      assert(!(await wide.isVisible()));
      await page.evaluate(() =>
        (window as unknown as { mountHung: () => void }).mountHung(),
      );
      const hung = cards.nth(0);
      await hung
        .locator(".embedded-card-loading")
        .waitFor({ state: "visible" });
      await hung
        .locator(".card-header__title")
        .waitFor({ state: "visible", timeout: 8000 });
      assert.equal(await hung.getAttribute("aria-busy"), null);
      await page.evaluate(() =>
        (window as unknown as { resolveHelper: () => void }).resolveHelper(),
      );
      assert(await hung.locator(".card-header__title").isVisible());
      assert.deepEqual(errors, []);
      await page.close();

      const failedPage = await browser.newPage({ colorScheme });
      await failedPage.route("**/styles/theme.css", (route) => route.abort());
      await failedPage.goto(`http://127.0.0.1:${address.port}`, {
        waitUntil: "domcontentloaded",
      });
      const failedAccent = failedPage.locator("harborline-card").nth(0);
      await failedAccent
        .locator("ha-card.embedded-card")
        .waitFor({ state: "visible" });
      assert.equal(
        await failedAccent.getAttribute("data-harborline-style-fallback"),
        "",
      );
      assert.equal(await failedAccent.getAttribute("aria-busy"), null);
      assert(await failedAccent.getByText("Calendar preview").isVisible());
      await failedPage.close();
    }
  } finally {
    await browser.close();
  }
} finally {
  server.close();
}
