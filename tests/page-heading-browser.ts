import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { unzipSync } from "fflate";
import { chromium } from "playwright";

const zipArg = process.argv[2];
const archive = zipArg ? unzipSync(await readFile(zipArg)) : undefined;
const fixture = `<!doctype html>
<html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body>
<main id="view"></main>
<script type="module">
  import "/dist/ui/page-heading.mjs";
  const view = document.querySelector("#view");
  const created = [];
  class FixtureCard extends HTMLElement {
    setConfig(config) {
      this.config = config;
      const button = document.createElement("button");
      button.textContent = config.name || config.entity;
      button.addEventListener("click", () => this.dataset.activated = "true");
      this.replaceChildren(button);
    }
  }
  class FixtureTile extends FixtureCard {}
  class FixtureButton extends FixtureCard {}
  class FixtureCustom extends FixtureCard {}
  for (const [type, definition] of [
    ["hui-tile-card", FixtureTile],
    ["hui-button-card", FixtureButton],
  ]) customElements.define(type, definition);
  if (location.pathname === "/installed")
    customElements.define("mushroom-entity-card", FixtureCustom);
  window.loadCardHelpers = async () => ({
    createCardElement(config) {
      const tag = config.type === "invalid" || config.entity === "sensor.invalid"
        ? "hui-error-card"
        : config.type.replace(/^custom:/, "") === "mushroom-entity-card"
          ? "mushroom-entity-card"
          : "hui-" + config.type + "-card";
      const child = document.createElement(tag);
      child.setConfig?.(config);
      created.push(child);
      return child;
    },
  });

  const header = (config) => {
    const el = document.createElement("harborline-page-heading");
    el.setConfig(config);
    el.hass = { config: { time_zone: "Pacific/Honolulu" }, states: {} };
    view.append(el);
    return el;
  };
  const plain = header({ title: "The same heading" });
  const optional = header({
    title: "Controls",
    subtitle: "Conditions",
    slots: {
      status: { type: "custom:mushroom-entity-card", entity: "sensor.fixture_custom" },
      actions: { type: "button", name: "Inspect", tap_action: { action: "more-info" } },
    },
    fallbacks: location.pathname === "/fallback" ? {
      status: {
        card: { type: "tile", name: "Native fallback", entity: "sensor.fixture_fallback" },
      }
    } : { status: { label: "Reading unavailable" } },
  });
  if (location.pathname === "/activity-missing") {
    const activity = {
      type: "custom:harborline-security-timeline",
      sources: [{ entity: "binary_sensor.fixture_contact", role: "door" }],
    };
    header({ title: "Activity absent", slots: { actions: activity } });
    header({
      title: "Activity fallback",
      slots: { actions: activity },
      fallbacks: {
        actions: { card: { type: "button", name: "Native action fallback" } },
      },
    });
  }
  window.fixture = { plain, optional, created };
</script>
</body></html>`;

const server = createServer(async (request, response) => {
  const path = request.url ?? "/";
  if (path.startsWith("/dist/")) {
    try {
      const file = path.slice(6);
      const bytes = archive
        ? Object.hasOwn(archive, file) && archive[file]
        : await readFile(new URL(".." + path, import.meta.url));
      if (!bytes) {
        response.writeHead(404).end();
        return;
      }
      response.writeHead(200, {
        "Content-Type": path.endsWith(".css") ? "text/css" : "text/javascript",
      });
      response.end(bytes);
    } catch {
      response.writeHead(404).end();
    }
    return;
  }
  response.writeHead(200, { "Content-Type": "text/html" });
  response.end(fixture);
});

await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
try {
  const address = server.address();
  assert(address && typeof address !== "string");
  const browser = await chromium.launch({
    executablePath:
      process.env.HARBORLINE_CHROMIUM_PATH || process.env.HARBORLINE_CHROMIUM,
    args: ["--no-sandbox"],
  });
  try {
    for (const viewport of [
      { width: 390, height: 840 },
      { width: 1440, height: 900 },
    ]) {
      const page = await browser.newPage({
        viewport,
        colorScheme: viewport.width === 390 ? "dark" : "light",
      });
      const failed: string[] = [];
      page.on("pageerror", (error) => failed.push(error.message));
      page.on("response", (response) => {
        if (response.status() >= 400) failed.push(response.url());
      });
      for (const route of ["installed", "fallback", "absent"]) {
        await page.goto(`http://127.0.0.1:${address.port}/${route}`);
        const [plain, optional] = await page
          .locator("harborline-page-heading")
          .all();
        assert.equal(
          await plain.locator("h1").textContent(),
          "The same heading",
        );
        assert.equal(
          await plain.locator("[data-heading-slot]:visible").count(),
          0,
        );
        assert.equal(await optional.locator("h1").textContent(), "Controls");
        const status = optional.locator('[data-heading-slot="status"]');
        await status.waitFor({ state: "visible" });
        if (route === "installed") {
          assert.equal(await status.locator("mushroom-entity-card").count(), 1);
        } else if (route === "fallback") {
          assert.equal(await status.locator("hui-tile-card").count(), 1);
          assert.equal(
            await status
              .getByRole("button", { name: "Native fallback" })
              .count(),
            1,
          );
        } else {
          assert.equal(await status.locator("button").count(), 0);
          assert.equal(await status.textContent(), "Reading unavailable");
        }
        assert.equal(
          await page.evaluate(() => !!customElements.get("harborline-page")),
          false,
        );
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );

        const action = optional.getByRole("button", { name: "Inspect" });
        await action.waitFor({ state: "visible" });
        await page.keyboard.press("Tab");
        if (route !== "absent") await page.keyboard.press("Tab");
        assert.equal(await action.evaluate((el) => el.matches(":focus")), true);
        await page.keyboard.press("Enter");
        assert.equal(
          await optional
            .locator("hui-button-card")
            .getAttribute("data-activated"),
          "true",
        );

        await optional.evaluate((element) => {
          const header = element as HTMLElement & {
            setConfig(config: object): void;
          };
          header.setConfig({
            title: "Renamed",
            slots: { status: { type: "tile", entity: "sensor.invalid" } },
          });
        });
        await status.waitFor({ state: "visible" });
        assert.equal(await status.textContent(), "Status unavailable");
        assert.equal(
          await optional.locator('[data-heading-slot="actions"]').isHidden(),
          true,
        );
        assert.equal(
          await plain.locator("h1").textContent(),
          "The same heading",
        );
      }
      await page.goto(`http://127.0.0.1:${address.port}/activity-missing`);
      const absent = page.locator("harborline-page-heading").filter({
        has: page.getByRole("heading", {
          name: "Activity absent",
          exact: true,
        }),
      });
      const fallback = page.locator("harborline-page-heading").filter({
        has: page.getByRole("heading", {
          name: "Activity fallback",
          exact: true,
        }),
      });
      await absent
        .getByText("Action unavailable", { exact: true })
        .waitFor({ state: "visible" });
      assert.equal(await absent.getByRole("button").count(), 0);
      await fallback
        .getByRole("button", { name: "Native action fallback", exact: true })
        .waitFor({ state: "visible" });
      assert.equal(
        await page
          .getByRole("button", { name: "Open security activity" })
          .count(),
        0,
      );
      assert.equal(
        await page.locator("harborline-security-timeline").count(),
        0,
      );
      assert.equal(
        await page.evaluate(() =>
          Boolean(customElements.get("harborline-security-timeline")),
        ),
        false,
      );
      assert.deepEqual(failed, []);
      await page.close();
    }
  } finally {
    await browser.close();
  }
} finally {
  server.close();
}

console.log(
  "Header fixture passed: 2 widths × 4 routes, native and custom children, missing Activity and Button fallback, focus, and independent instances.",
);
