/** Browser verification against a synthetic, one-card, local Home Assistant. */
import assert from "node:assert/strict";
import { mkdir, realpath } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { chromium } from "playwright";
import type { LovelaceCard } from "../src/types.js";
import {
  standaloneArtifacts,
  weatherArtifacts,
} from "../scripts/package-card.ts";

const origin = new URL(process.env.HARBORLINE_TEST_ORIGIN ?? "");
assert(origin.protocol === "http:" && origin.hostname === "127.0.0.1");
assert(!origin.username && !origin.password);
const localRoot = await realpath(resolve(".local"));
const storage = await realpath(
  resolve(process.env.HARBORLINE_STORAGE ?? ".local/playwright.json"),
);
assert(storage.startsWith(localRoot + sep));
const artifact = standaloneArtifacts.find(
  ({ tag }) => tag === process.env.HARBORLINE_STANDALONE,
);
assert(artifact, "Select exactly one standalone test artifact");
const route = process.env.HARBORLINE_TEST_ROUTE ?? "";
assert.match(route, /^[a-z0-9-]+$/);
const browser = await chromium.launch({
  executablePath: process.env.HARBORLINE_CHROMIUM || undefined,
});
try {
  const viewports =
    artifact.tag === "harborline-card" ||
    artifact.tag === "harborline-header" ||
    artifact.tag === "harborline-climate" ||
    artifact.tag === "harborline-tv"
      ? ([
          [390, "dark"],
          [390, "light"],
          [800, "dark"],
          [800, "light"],
          [1366, "dark"],
          [1366, "light"],
        ] as const)
      : ([
          [390, "dark"],
          [1366, "light"],
        ] as const);
  for (const [width, colorScheme] of viewports) {
    const context = await browser.newContext({
      storageState: storage,
      viewport: { width, height: 850 },
      colorScheme,
      hasTouch: width === 390,
      isMobile: width === 390,
    });
    if (process.env.HARBORLINE_VERIFY_THEME === "1") {
      await context.addInitScript((dark) => {
        window.localStorage.setItem(
          "selectedTheme",
          JSON.stringify({ theme: "Harborline", dark }),
        );
      }, colorScheme === "dark");
    }
    const errors: string[] = [];
    const writes: string[] = [];
    await context.route("**/*", (r) => {
      const request = r.request();
      const url = new URL(request.url());
      if (url.origin !== origin.origin) return r.abort();
      if (
        url.pathname.startsWith("/api/services/") &&
        !url.pathname.endsWith("/weather/get_forecasts")
      ) {
        writes.push(url.pathname);
        return r.abort();
      }
      return r.continue();
    });
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("response", (response) => {
      if (
        response.url().includes("/local/harborline/") &&
        response.status() >= 400
      )
        errors.push(String(response.status()) + " " + response.url());
    });
    await page.goto(new URL("/" + route + "/home", origin).href);
    const cards = page.locator(artifact.tag);
    const card = cards.first();
    await card.waitFor({ state: "visible", timeout: 45000 });
    if (weatherArtifacts.some(({ tag }) => tag === artifact.tag)) {
      const temp = card.locator(".wx-main-temp");
      await temp.waitFor({ state: "visible", timeout: 25000 });
      assert(
        Number.isFinite(Number.parseFloat(await temp.innerText())),
        "HA should supply a numeric weather reading",
      );
    } else if (artifact.tag === "harborline-security-summary") {
      await card
        .getByText("Fixture security", { exact: true })
        .first()
        .waitFor();
      await card
        .getByText(/Disarmed/)
        .first()
        .waitFor();
    } else if (artifact.tag === "harborline-security-entry") {
      await card.getByText("Fixture door", { exact: true }).first().waitFor();
      await card.getByText("Unavailable", { exact: true }).first().waitFor();
      const attention = card.getByRole("heading", { name: /^Needs attention/ });
      if (await attention.isVisible()) {
        await card
          .getByRole("button", { name: "All entry points ›", exact: true })
          .click();
      }
      await card
        .getByRole("heading", { name: "Exterior Entry Points", exact: true })
        .waitFor();
      assert.equal(
        await card.locator(".entry-sensor-action button").count(),
        0,
      );
    } else if (artifact.tag === "harborline-team-scoreboard") {
      await card
        .getByRole("button", { name: /open game details|EXA vs EXB/i })
        .click();
      const drawer = card.getByRole("dialog", { name: "Game Details" });
      await drawer.getByText("EXA", { exact: true }).first().waitFor();
      await page.keyboard.press("Escape");
      await drawer.waitFor({ state: "hidden" });
      // Exercise the consolidated pill on the same real HA card and entity.
      await card.evaluate((element) => {
        const scoreboard = element as LovelaceCard;
        scoreboard.setConfig({
          entity: "sensor.harborline_example_scoreboard",
          presentation: "auto",
        });
        scoreboard.style.inlineSize = "175px";
      });
      const pill = card.locator(".home-status-pill");
      await pill.waitFor();
      await pill.click();
      await drawer.getByText("EXA", { exact: true }).first().waitFor();
      await page.keyboard.press("Escape");
      await drawer.waitFor({ state: "hidden" });
      await card.evaluate((element) => {
        (element as HTMLElement).style.inlineSize = "344px";
      });
      await card.locator(".scoreboard").waitFor();
      assert.equal(await cards.count(), 1);
    } else if (artifact.tag === "harborline-weather-alerts") {
      await card.getByRole("button", { name: /NWS alert active/ }).click();
      const drawer = card.getByRole("dialog", { name: "Weather Alerts" });
      await drawer.waitFor();
      await page.keyboard.press("Escape");
      await drawer.waitFor({ state: "hidden" });

      // Empty nested alerts must never hide their native Sections placement:
      // that placement belongs to the entire stack (including its sibling).
      assert.equal(await cards.count(), 2);
      const nested = cards.nth(1);
      const sibling = page.getByText("Fixture alert sibling stays visible", {
        exact: true,
      });
      await nested
        .and(page.locator("[data-alert-hidden]"))
        .waitFor({ state: "attached" });
      await sibling.waitFor({ state: "visible" });
      assert.equal(
        await page.locator("[data-harborline-alert-empty]").count(),
        0,
        "Nested empty alert must not collapse a Sections wrapper",
      );
      const configureAlert = (target: typeof card, nws: string) =>
        target.evaluate((element, entity) => {
          (element as LovelaceCard).setConfig({ nws: entity });
        }, nws);
      const active = "sensor.harborline_example_active_alerts";
      const empty = "sensor.harborline_example_alert_feed";
      await configureAlert(nested, active);
      await nested
        .getByRole("button", { name: /NWS alert active/ })
        .waitFor({ state: "visible" });
      await configureAlert(nested, empty);
      await nested.waitFor({ state: "hidden" });
      await sibling.waitFor({ state: "visible" });

      // A direct alert owns its own placement and still removes the empty
      // grid row, then restores that row when an alert reappears.
      await configureAlert(card, empty);
      const collapsed = page.locator("[data-harborline-alert-empty]");
      await collapsed.waitFor({ state: "attached" });
      await collapsed.waitFor({ state: "hidden" });
      assert.equal(await collapsed.count(), 1);
      await sibling.waitFor({ state: "visible" });
      await configureAlert(card, active);
      await collapsed.waitFor({ state: "detached" });
      await card
        .getByRole("button", { name: /NWS alert active/ })
        .waitFor({ state: "visible" });
    } else if (artifact.tag === "harborline-weather-history") {
      await card
        .getByRole("heading", { name: "Station History", exact: true })
        .waitFor();
      const chart = card.getByRole("img", {
        name: "Temperature & Dew Point · last 24 hours",
      });
      await chart.waitFor();
      await card.getByRole("button", { name: "6h", exact: true }).click();
      await card
        .getByRole("img", { name: "Temperature & Dew Point · last 6 hours" })
        .waitFor();
    } else if (artifact.tag === "harborline-weather-details") {
      const chart = card.getByRole("img", { name: "Wind speed over 6 hours" });
      await chart.waitFor();
      assert.match(
        (await chart.locator(".wx-mini-line").getAttribute("d")) ?? "",
        /L/,
      );
      assert.equal(await cards.count(), 2);
      await cards
        .nth(1)
        .getByRole("heading", { name: "Sky & Sunlight", exact: true })
        .waitFor();
      const sky = cards.nth(1).locator(".wx-sky-grid");
      await sky.getByText("125 lx", { exact: true }).waitFor();
    } else if (artifact.tag === "harborline-air-quality") {
      await card
        .getByRole("heading", { name: "Outdoor Air Quality", exact: true })
        .waitFor();
      await card.getByRole("img", { name: "US AQI 42, Good" }).waitFor();
      await card.getByText("7.5 µg/m³", { exact: true }).waitFor();
      await card.getByText("0.032 ppm", { exact: true }).waitFor();
    } else if (artifact.tag === "harborline-weather-rain") {
      await card
        .getByRole("heading", { name: "Rain & Lightning", exact: true })
        .waitFor();
      const today = card.locator(".wx-rain-pair").getByText(/0\.31/);
      await today.waitFor();
      await card.getByText("No last-strike reading available").waitFor();
    } else if (artifact.tag === "harborline-moon") {
      await card.getByText(/^[0-9]+% illuminated$/).waitFor();
      assert.equal(await card.locator(".moon-disk").count(), 1);
    } else if (artifact.tag === "harborline-weather-forecast") {
      await card.getByText("Next 24 Hours", { exact: true }).waitFor();
      const forecast = card.locator(".wx-fcast-hourly li");
      await forecast.first().waitFor();
      assert(
        (await forecast.count()) >= 10,
        "The native hourly forecast supplies rows",
      );
      assert.match(await forecast.first().innerText(), /°/);
      await forecast.first().locator(".wx-forecast-plot svg").waitFor();
      assert.equal(
        await forecast.first().locator(".wx-forecast-chance").count(),
        1,
      );
      assert.equal(
        await card.locator(".wx-fcast-hourly").getAttribute("tabindex"),
        "0",
        "Native forecast strip can receive keyboard focus",
      );
    } else if (artifact.tag === "harborline-security-cameras") {
      await card
        .getByRole("heading", { name: "Exterior Cameras", exact: true })
        .waitFor();
      await card.getByText("Camera unavailable", { exact: true }).waitFor();
      assert.equal(await card.locator("ha-camera-stream").count(), 0);
    } else if (artifact.tag === "harborline-security-timeline") {
      await card
        .getByRole("heading", { name: "Recent Activity", exact: true })
        .waitFor();
      const events = card.getByRole("list", { name: "Recorded Events" });
      await events
        .getByText(/Standalone contact/)
        .first()
        .waitFor({ timeout: 30000 });
      assert.match(await events.innerText(), /opened/i);
    } else if (artifact.tag === "harborline-card") {
      const detailsTrigger = card.getByRole("button", {
        name: "Open reading details",
        exact: true,
      });
      await verifyConfiguredTrigger(detailsTrigger, "mdi:information-outline");
      await detailsTrigger.click();
      const configured = card.getByRole("dialog", { name: "Reading details" });
      await configured
        .getByText("Fictional reading notes", { exact: true })
        .waitFor();
      await mkdir(".local/render-proof", { recursive: true });
      await page.screenshot({
        path:
          ".local/render-proof/configurable-drawer-" +
          width +
          "-" +
          colorScheme +
          ".png",
      });
      await page.keyboard.press("Escape");
      await configured.waitFor({ state: "hidden" });
      await page.waitForURL((url) => !url.hash);
      assert(await detailsTrigger.evaluate((el) => el.matches(":focus")));

      await card
        .getByRole("heading", { name: "Fixture temperatures" })
        .waitFor();
      if (!process.env.HARBORLINE_TEST_MINI_GRAPH_MODULE) {
        const description = card.getByText("Fixture history", { exact: true });
        await description.waitFor();
        assert(
          await description.evaluate(
            (el) =>
              el.parentElement?.hasAttribute("data-harborline-card-content") &&
              !el.closest("header"),
          ),
          "Supporting copy must not enlarge the standard 36px heading row",
        );
      }
      assert.equal(
        await card
          .locator(
            "[data-harborline-pattern='card-header'] [data-harborline-title]",
          )
          .evaluate((el) => getComputedStyle(el).textTransform),
        "uppercase",
      );
      assert.equal(
        await card.locator(".card-header__icon").getAttribute("icon"),
        "mdi:thermometer",
      );
      await card
        .getByRole("button", { name: "Open Fixture temperatures details" })
        .click();
      const shellInfo = page.locator("ha-more-info-dialog").getByRole("dialog");
      await shellInfo.waitFor();
      await page.keyboard.press("Escape");
      await shellInfo.waitFor({ state: "hidden" });
      const graph = card.locator("mini-graph-card");
      const fallback = card.getByRole("status");
      if (process.env.HARBORLINE_TEST_MINI_GRAPH_MODULE) {
        await graph.waitFor({ state: "visible" });
        const reading = graph.locator(".state__value").first();
        await reading.waitFor({ state: "visible" });
        assert.equal(Number.parseFloat(await reading.innerText()), 67);
        const readout = await reading.evaluate((el) => ({
          font: Number.parseFloat(getComputedStyle(el).fontSize),
          start: el.getBoundingClientRect().x,
        }));
        const shellX = await card
          .locator("ha-card.embedded-card")
          .evaluate((el) => el.getBoundingClientRect().x);
        assert(Math.abs(readout.font - 31.92) < 0.3);
        assert(Math.abs(readout.start - shellX - 17) <= 1);
        assert.equal(
          (await graph.locator(".state__uom").first().innerText()).trim(),
          "°F",
        );
        assert.equal(
          await graph.getByText("Fixture trend", { exact: true }).count(),
          0,
        );
        assert.equal(await graph.locator(".graph__legend").count(), 0);
        const trend = graph
          .locator(".graph__container__svg path[stroke][d]")
          .first();
        await trend.waitFor({ state: "attached", timeout: 30000 });
        await graph
          .locator(".graph__container__svg")
          .waitFor({ state: "visible" });
        assert(
          (await trend.getAttribute("d"))?.startsWith("M"),
          "Recorder data created a real SVG trend path",
        );
        assert.equal(await fallback.isVisible(), false);
        const wrapperWidth = await card
          .locator("ha-card.embedded-card")
          .evaluate((el) => el.getBoundingClientRect().width);
        const contentWidth = await card
          .locator(".embedded-card-content")
          .evaluate((el) => el.getBoundingClientRect().width);
        assert(
          contentWidth >= wrapperWidth - 4,
          "Full-bleed graph reaches the outer surface edges",
        );
        const graphBottom = await graph
          .locator(".graph__container__svg")
          .evaluate((el) => el.getBoundingClientRect().bottom);
        const surfaceBottom = await card
          .locator("ha-card.embedded-card")
          .evaluate((el) => el.getBoundingClientRect().bottom);
        assert(
          Math.abs(surfaceBottom - graphBottom) <= 4,
          "Graph extends to the rounded bottom edge",
        );
      } else {
        await fallback.waitFor();
        assert.equal(await fallback.innerText(), "Fixture graph unavailable");
        assert.equal(await graph.count(), 0);
        const inset = await fallback.evaluate((el) => {
          const style = getComputedStyle(el);
          return [
            style.paddingBlockStart,
            style.paddingBlockEnd,
            style.paddingInlineStart,
            style.paddingInlineEnd,
          ];
        });
        assert.deepEqual(
          inset,
          width > 1049
            ? ["16px", "16px", "18px", "18px"]
            : ["11px", "11px", "15px", "15px"],
          "Missing child gets standard insets instead of touching the full-bleed edge",
        );
      }
      const history = cards.nth(2).locator("hui-history-graph-card");
      await history.locator("state-history-charts canvas").first().waitFor({
        state: "visible",
        timeout: 30000,
      });
      const second = cards.nth(1);
      const tile = second.locator("hui-tile-card");
      const originalUrl = page.url();
      await tile.getByText("Fixture native tile", { exact: true }).waitFor();
      await tile.locator("ha-tile-container").click();
      const info = page.locator("ha-more-info-dialog").getByRole("dialog");
      await info.waitFor();
      await page.keyboard.press("Escape");
      await info.waitFor({ state: "hidden" });
      assert.equal(
        page.url(),
        originalUrl,
        "Tile gesture must not also trigger shell navigation",
      );
      await second
        .getByRole("button", { name: "Fixture native shell" })
        .press("Space");
      await page.waitForURL((url) => url.hash === "#fixture-linked-content");
      // The generic base also composes the former Assist and sky-camera cards.
      await page.evaluate(() =>
        document.addEventListener(
          "hass-action",
          (event) => {
            const action = (event as CustomEvent).detail.config.tap_action;
            document.body.dataset.action = action.action;
            document.body.dataset.listening = String(action.start_listening);
            event.stopImmediatePropagation();
          },
          { capture: true, once: true },
        ),
      );
      const assist = cards.filter({ hasText: "Fixture Assist" });
      assert.equal(await assist.count(), 1);
      await assist.getByRole("button", { name: /fixture assist/i }).click();
      const body = page.locator("body");
      assert.equal(await body.getAttribute("data-action"), "assist");
      assert.equal(await body.getAttribute("data-listening"), "false");
      const camera = cards.filter({ hasText: "Standalone sky camera" });
      assert.equal(await camera.count(), 1);
      const frame = camera.locator(".embedded-card-content");
      const native = frame.locator("hui-picture-entity-card");
      const placeholder = native.locator("hui-image ha-camera-placeholder");
      await placeholder.waitFor({ state: "attached" });
      await frame.evaluate(
        async (mount, expectedRatio) => {
          const deadline = performance.now() + 5_000;
          const size = (box?: DOMRect) =>
            box && { x: box.x, y: box.y, w: box.width, h: box.height };
          while (true) {
            const target = mount.getBoundingClientRect();
            const image = mount
              .querySelector("hui-picture-entity-card")
              ?.shadowRoot?.querySelector("hui-image");
            const fallback = image?.shadowRoot?.querySelector(
              "ha-camera-placeholder",
            );
            const area = fallback?.getBoundingClientRect();
            const glyph = fallback?.shadowRoot
              ?.querySelector("ha-svg-icon")
              ?.getBoundingClientRect();
            if (
              area &&
              glyph &&
              target.width >= 100 &&
              target.height >= 70 &&
              Math.abs(target.width / target.height - expectedRatio) < 0.04 &&
              glyph.width > 0 &&
              glyph.height > 0 &&
              Math.abs(target.width - area.width) < 4 &&
              Math.abs(target.height - area.height) < 4 &&
              Math.abs(
                target.x + target.width / 2 - glyph.x - glyph.width / 2,
              ) < 4 &&
              Math.abs(
                target.y + target.height / 2 - glyph.y - glyph.height / 2,
              ) < 4
            )
              return;
            if (performance.now() >= deadline)
              throw Error(
                "Native unavailable camera must fill the frame and show its entire centered glyph: " +
                  JSON.stringify({
                    frame: size(target),
                    native: size(image?.getBoundingClientRect()),
                    placeholder: size(area),
                    glyph: size(glyph),
                  }),
              );
            await new Promise<void>((resolve) =>
              requestAnimationFrame(() => resolve()),
            );
          }
        },
        width <= 700 ? 4 / 3 : 1.1,
      );
      assert.equal(await native.locator("ha-camera-stream").count(), 0);
      const shared = cards.filter({
        hasText: "Fixture shared native controls",
      });
      await shared
        .locator("hui-tile-card")
        .first()
        .locator("style[data-harborline-native-controls]")
        .first()
        .waitFor({ state: "attached" });
      const nativeTiles = shared.locator("hui-tile-card");
      assert.equal(await nativeTiles.count(), 3);
      const selector = nativeTiles.nth(0);
      await selector
        .locator("ha-control-select")
        .locator("style[data-harborline-native-controls]")
        .first()
        .waitFor({ state: "attached" });
      assert.equal(await selector.locator("ha-tile-info").isVisible(), false);
      const poolMode = selector
        .locator("ha-control-select")
        .getByRole("radio", { name: "Pool", exact: true });
      await poolMode.waitFor({ state: "visible" });
      assert.equal(await poolMode.getAttribute("aria-checked"), "true");
      await selector
        .locator("ha-control-select")
        .getByRole("radio", { name: "Spa", exact: true })
        .waitFor({ state: "visible" });
      const inline = nativeTiles.nth(1);
      assert.equal(
        await inline
          .locator("ha-tile-info")
          .getByText("Fixture Setpoint", { exact: true })
          .isVisible(),
        true,
      );
      assert.equal(await inline.locator("ha-tile-icon").isVisible(), false);
      const inactive = nativeTiles.nth(2);
      assert.equal(
        await inactive
          .locator("ha-card")
          .evaluate((element) => getComputedStyle(element).opacity),
        "0.66",
      );
      await shared
        .locator("ha-markdown")
        .locator("style[data-harborline-native-controls]")
        .first()
        .waitFor({ state: "attached" });
      const bounds = await shared.boundingBox();
      const visibleTiles = await nativeTiles.all();
      for (const visibleTile of visibleTiles) {
        const tileBounds = await visibleTile.boundingBox();
        assert.ok(
          bounds &&
            tileBounds &&
            tileBounds.x >= bounds.x &&
            tileBounds.x + tileBounds.width <= bounds.x + bounds.width + 1,
          "Native controls stay within the shared shell",
        );
      }
      await mkdir(".local/render-proof", { recursive: true });
      await shared.screenshot({
        path: resolve(
          ".local/render-proof",
          `native-shared-controls-${width}-${colorScheme}.png`,
        ),
        animations: "disabled",
      });
      const refrigeration = cards.filter({ hasText: "Fixture Refrigeration" });
      const nativeEntities = refrigeration.locator("hui-entities-card");
      await nativeEntities.getByText("Fixture Temperature").waitFor();
      assert.equal(
        await refrigeration.evaluate(
          (el) => el.shadowRoot!.querySelectorAll("header").length,
        ),
        1,
      );
      const missing = cards.filter({ hasText: "Fixture unassigned camera" });
      assert.equal(await missing.count(), 1);
      await missing.getByText("Choose a camera entity.").waitFor();
      assert.equal(await missing.locator("hui-picture-entity-card").count(), 0);
      await mkdir(".local/render-proof", { recursive: true });
      await frame.screenshot({
        path: resolve(
          ".local/render-proof",
          `station-camera-${width}-${colorScheme}.png`,
        ),
        animations: "disabled",
      });
      const palette = await card.evaluate(async (host) => {
        await document.fonts.ready;
        const shell = host.shadowRoot?.querySelector("ha-card");
        const header = host.shadowRoot?.querySelector("header");
        const title = header?.querySelector("h2");
        const icon = header?.querySelector("ha-icon");
        if (!shell || !header || !title || !icon)
          throw Error("Missing shared card chrome");
        const rgb = (value: string) => {
          const channels = value
            .match(/\d+(?:\.\d+)?/g)
            ?.slice(0, 3)
            .map(Number);
          if (!channels || channels.length !== 3)
            throw Error("Unexpected palette: " + value);
          return channels.map((channel) => {
            const unit = channel / 255;
            return unit <= 0.04045
              ? unit / 12.92
              : ((unit + 0.055) / 1.055) ** 2.4;
          });
        };
        const luminance = (value: string) => {
          const [r, g, b] = rgb(value);
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const background = luminance(getComputedStyle(shell).backgroundColor);
        const foreground = luminance(getComputedStyle(title).color);
        const type = getComputedStyle(title);
        const bounds = shell.getBoundingClientRect();
        const iconBox = icon.getBoundingClientRect();
        const titleBox = title.getBoundingClientRect();
        return {
          iconX: iconBox.x - bounds.x,
          iconY: iconBox.y - bounds.y,
          titleX: titleBox.x - bounds.x,
          titleY: titleBox.y - bounds.y,
          fontFamily: type.fontFamily,
          fontWeight: type.fontWeight,
          localFontLoaded: [...document.fonts].some(
            (font) =>
              font.family.includes("Harborline Lato") &&
              font.status === "loaded",
          ),
          background,
          contrast:
            (Math.max(background, foreground) + 0.05) /
            (Math.min(background, foreground) + 0.05),
          headerHeight: header.getBoundingClientRect().height,
          iconSize: icon.getBoundingClientRect().width,
          iconGap:
            title.getBoundingClientRect().x -
            icon.getBoundingClientRect().right,
          fontSize: type.fontSize,
          lineHeight: type.lineHeight,
          tracking: type.letterSpacing,
        };
      });
      assert(
        palette.background < 0.3 === (colorScheme === "dark"),
        JSON.stringify(palette),
      );
      assert(palette.contrast >= 4.5, JSON.stringify(palette));
      assert.equal(palette.headerHeight, 36);
      assert.equal(palette.iconSize, 23);
      assert.equal(palette.iconGap, 10);
      assert.equal(palette.fontSize, "13px");
      assert.equal(palette.lineHeight, "20px");
      assert.equal(palette.fontWeight, "500");
      assert.equal(palette.iconX, width <= 1049 ? 16 : 19);
      assert.equal(palette.titleX, width <= 1049 ? 49 : 52);
      assert.equal(palette.iconY, width <= 1049 ? 18.5 : 23.5);
      assert.equal(palette.titleY, width <= 1049 ? 20 : 25);
      if (process.env.HARBORLINE_VERIFY_THEME === "1") {
        assert.match(palette.fontFamily, /Harborline Lato/);
        assert(
          palette.localFontLoaded,
          "The pinned theme's offline Lato font loaded",
        );
      }
      assert(Math.abs(Number.parseFloat(palette.tracking) - 0.585) < 0.02);
      assert(
        await card.evaluate((host) => {
          const shell = host.shadowRoot?.querySelector("ha-card");
          return shell && getComputedStyle(shell).borderTopLeftRadius !== "0px";
        }),
      );
    } else if (artifact.tag === "harborline-header") {
      await card.getByRole("heading", { name: "Standalone header" }).waitFor();
      const native = card.locator("hui-tile-card");
      await native.waitFor();
      await native
        .getByText("Native fallback reading", { exact: true })
        .waitFor();
      assert.equal(await card.locator("mushroom-entity-card").count(), 0);
      const headingTrigger = card.getByRole("button", {
        name: "Open heading details",
        exact: true,
      });
      await verifyConfiguredTrigger(headingTrigger, "mdi:white-balance-sunny");
      await headingTrigger.click();
      await card
        .getByRole("dialog", { name: "Heading details" })
        .getByText("Fictional heading notes", { exact: true })
        .waitFor();
      await page.keyboard.press("Escape");
      await page.waitForURL((url) => !url.hash);
      assert(await headingTrigger.evaluate((el) => el.matches(":focus")));
      const headingAction = card.locator("hui-button-card");
      await headingAction.click();
      const configured = card.getByRole("dialog", { name: "Heading details" });
      await configured
        .getByText("Fictional heading notes", { exact: true })
        .waitFor();
      await mkdir(".local/render-proof", { recursive: true });
      await page.screenshot({
        path:
          ".local/render-proof/configurable-drawer-" +
          width +
          "-" +
          colorScheme +
          ".png",
      });
      await page.keyboard.press("Escape");
      await configured.waitFor({ state: "hidden" });
      await page.waitForURL((url) => !url.hash);
      await page.goto(
        new URL("/" + route + "/home#fictional-heading-details", origin).href,
      );
      await configured
        .getByText("Fictional heading notes", { exact: true })
        .waitFor();
      await configured.getByRole("button", { name: /close/i }).click();
      await configured.waitFor({ state: "hidden" });
    } else if (artifact.tag === "harborline-tv") {
      await card.getByText(/Fixture feature/).waitFor();
      await card.locator(".tv-transport").waitFor();
      const source = card.locator("select[data-tv-source]");
      await source.waitFor();
      assert.match(await card.locator(".tv-state").innerText(), /Playing/i);
      const controls = await card.evaluate((host) => {
        const rgb = (value: string) => {
          const channels = value
            .match(/\d+(?:\.\d+)?/g)
            ?.slice(0, 3)
            .map(Number);
          if (!channels || channels.length !== 3)
            throw Error("Unexpected color: " + value);
          return channels.map((channel) => {
            const unit = channel / 255;
            return unit <= 0.04045
              ? unit / 12.92
              : ((unit + 0.055) / 1.055) ** 2.4;
          });
        };
        const luminance = (value: string) => {
          const [r, g, b] = rgb(value);
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const ratio = (a: string, b: string) => {
          const fg = luminance(a);
          const bg = luminance(b);
          return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
        };
        const root = host.shadowRoot!;
        const button = root.querySelector<HTMLButtonElement>(
          '.tv-transport button[data-action^="transport:"]',
        )!;
        const icon = button.querySelector("ha-icon")!;
        const btnStyle = getComputedStyle(button);
        const iconStyle = getComputedStyle(icon);
        const selectStyle = getComputedStyle(
          root.querySelector("select[data-tv-source]")!,
        );
        const rangeStyle = getComputedStyle(
          root.querySelector('input[type="range"]')!,
        );
        const powerOn = root.querySelector(
          'button[data-action="power:on"] ha-icon',
        );
        const powerOff = root.querySelector(
          'button[data-action="power:off"] ha-icon',
        );
        return {
          iconContrast: ratio(iconStyle.color, btnStyle.backgroundColor),
          selectAppearance: selectStyle.appearance,
          selectContrast: ratio(selectStyle.color, selectStyle.backgroundColor),
          accentColor: rangeStyle.accentColor,
          powerOnIcon: powerOn?.getAttribute("icon") ?? null,
          powerOffIcon: powerOff?.getAttribute("icon") ?? null,
          controlHeight: button.getBoundingClientRect().height,
        };
      });
      assert(controls.iconContrast >= 3, JSON.stringify(controls));
      assert.equal(controls.selectAppearance, "none");
      assert(controls.selectContrast >= 4.5, JSON.stringify(controls));
      assert(
        controls.accentColor.includes("rgb") ||
          controls.accentColor.includes("color("),
        JSON.stringify(controls),
      );
      assert.equal(controls.powerOnIcon, "mdi:power");
      assert.equal(controls.powerOffIcon, "mdi:power-off");
      assert(controls.controlHeight >= (width === 390 ? 44 : 34));
      if (width === 390 || width === 1366) {
        await mkdir(".local/render-proof", { recursive: true });
        const proofPath = (variant: "playing" | "minimal" | "drawer") =>
          resolve(
            ".local/render-proof",
            `tv-${variant}-${width}-${colorScheme}.png`,
          );
        await card.screenshot({
          path: proofPath("playing"),
          animations: "disabled",
        });
        await card.evaluate((host) => {
          (host as LovelaceCard).setConfig({
            entity: "media_player.harborline_example_bedroom",
            title: "Standalone TV",
            show_details: true,
          });
        });
        await card.getByText("Off", { exact: true }).waitFor();
        await card.screenshot({
          path: proofPath("minimal"),
          animations: "disabled",
        });
        await card.evaluate((host) => {
          (host as LovelaceCard).setConfig({
            entity: "media_player.harborline_example_living",
            title: "Standalone TV",
            show_details: true,
          });
        });
        await card.getByText(/Fixture feature/).waitFor();
        await card.locator('[data-action="tv-details"]').click();
        const drawer = card.getByRole("dialog");
        await drawer.waitFor({ state: "visible" });
        await drawer.locator(".tv-drawer-source").first().waitFor();
        const drawerControls = await card.evaluate((host) => {
          const rgb = (value: string) => {
            const channels = value
              .match(/\d+(?:\.\d+)?/g)
              ?.slice(0, 3)
              .map(Number);
            if (!channels || channels.length !== 3)
              throw Error("Unexpected color: " + value);
            return channels.map((channel) => {
              const unit = channel / 255;
              return unit <= 0.04045
                ? unit / 12.92
                : ((unit + 0.055) / 1.055) ** 2.4;
            });
          };
          const luminance = (value: string) => {
            const [r, g, b] = rgb(value);
            return 0.2126 * r + 0.7152 * g + 0.0722 * b;
          };
          const ratio = (a: string, b: string) => {
            const fg = luminance(a);
            const bg = luminance(b);
            return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
          };
          const dialog = host.shadowRoot!.querySelector("dialog[open]");
          if (!dialog) throw Error("TV details drawer did not open");
          const sourceBtn =
            dialog.querySelector<HTMLButtonElement>(".tv-drawer-source");
          const sound = dialog.querySelector<HTMLSelectElement>(
            "select[data-tv-sound]",
          );
          if (!sourceBtn || !sound)
            throw Error("Drawer source or sound controls missing");
          const btnStyle = getComputedStyle(sourceBtn);
          const soundStyle = getComputedStyle(sound);
          return {
            sourceContrast: ratio(btnStyle.color, btnStyle.backgroundColor),
            soundContrast: ratio(soundStyle.color, soundStyle.backgroundColor),
            sourceHeight: sourceBtn.getBoundingClientRect().height,
            sourceRadius: btnStyle.borderRadius,
          };
        });
        assert(
          drawerControls.sourceContrast >= 4.5,
          JSON.stringify(drawerControls),
        );
        assert(
          drawerControls.soundContrast >= 4.5,
          JSON.stringify(drawerControls),
        );
        assert(
          drawerControls.sourceHeight >= (width === 390 ? 44 : 34),
          JSON.stringify(drawerControls),
        );
        assert.notEqual(drawerControls.sourceRadius, "0px");
        await drawer.screenshot({
          path: proofPath("drawer"),
          animations: "disabled",
        });
        await page.keyboard.press("Escape");
        await drawer.waitFor({ state: "hidden" });
      }
    } else if (artifact.tag === "harborline-climate") {
      const reading = card.locator(".desk-climate-reading");
      await reading.waitFor();
      assert.match(await reading.innerText(), /66/);
      const stepper = card.locator(".desk-climate-stepper");
      const select = card.getByRole("combobox");
      await stepper.waitFor();
      await select.waitFor();
      assert.equal(await select.evaluate((el) => el.localName), "select");
      const heights = await card.evaluate((el) => {
        const zone = el.shadowRoot!.querySelector(".desk-climate-zone")!;
        const a = zone.querySelector(".desk-climate-stepper")!;
        const b = zone.querySelector("select")!;
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        return {
          stepper: ra.height,
          mode: rb.height,
          topDelta: Math.abs(ra.top - rb.top),
          appearance: getComputedStyle(b).appearance,
        };
      });
      assert(Math.abs(heights.stepper - heights.mode) < 1);
      assert(heights.mode >= (width === 390 ? 44 : 34));
      assert(heights.topDelta < 1);
      assert.equal(heights.appearance, "none");
    } else if (artifact.tag === "harborline-security-alarm") {
      await card
        .getByText("Alarm controls are read-only.", { exact: true })
        .waitFor();
      assert.equal(
        await card.getByRole("button", { name: "Keypad" }).isDisabled(),
        true,
      );
    } else if (artifact.tag === "harborline-appliances") {
      await card.getByText("Standalone washer", { exact: true }).waitFor();
      await card
        .getByRole("button", { name: "Open Standalone washer details" })
        .click();
      const drawer = card.getByRole("dialog");
      await drawer.waitFor();
      await page.keyboard.press("Escape");
      await drawer.waitFor({ state: "hidden" });
    } else {
      assert.fail("Missing explicit native assertion for " + artifact.tag);
    }
    const siblings: string[] = [
      ...standaloneArtifacts
        .map(({ tag }) => tag)
        .filter((tag) => tag !== artifact.tag),
      "harborline-weather-feature",
      "harborline-page",
      "harborline-hockey-feature",
    ];
    assert.deepEqual(
      await page.evaluate(
        (tags) => tags.filter((tag) => customElements.get(tag)),
        siblings,
      ),
      [],
    );
    if (artifact.tag === "harborline-weather") {
      await card
        .getByRole("button", { name: "Weather Details", exact: true })
        .click();
      const drawer = card.getByRole("dialog");
      await drawer.waitFor({ state: "visible" });
      await page.keyboard.press("Escape");
      await drawer.waitFor({ state: "hidden" });
    }
    assert.deepEqual(writes, [], "No hardware writes are allowed");
    assert.deepEqual(errors, [], artifact.tag + " " + width);
    if (artifact.tag === "harborline-card") {
      await mkdir(".local/render-proof", { recursive: true });
      await page.screenshot({
        path:
          ".local/render-proof/embedded-card-" +
          width +
          "-" +
          colorScheme +
          ".png",
      });
    }
    console.log(
      "PASS native HA standalone card",
      artifact.tag,
      width,
      colorScheme,
    );
    await context.close();
  }
} finally {
  await browser.close();
}

async function verifyConfiguredTrigger(
  trigger: import("playwright").Locator,
  icon: string,
) {
  await trigger.waitFor();
  assert.equal(await trigger.locator("ha-icon").getAttribute("icon"), icon);
  await trigger.locator("ha-icon").waitFor();
  const style = await trigger.evaluate((el) => {
    const css = getComputedStyle(el);
    return {
      height: el.getBoundingClientRect().height,
      display: css.display,
      borderRadius: parseFloat(css.borderRadius),
      cursor: css.cursor,
    };
  });
  assert(style.height >= 44 && style.height <= 80, JSON.stringify(style));
  assert.equal(style.display, "inline-flex");
  assert(style.borderRadius >= 12);
  assert.equal(style.cursor, "pointer");
}
