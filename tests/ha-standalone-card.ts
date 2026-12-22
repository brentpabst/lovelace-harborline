/** Browser verification against a synthetic, one-card, local Home Assistant. */
import assert from "node:assert/strict";
import { realpath } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { chromium } from "playwright";
import {
  currentWeatherArtifact,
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
const current = artifact === currentWeatherArtifact;
const browser = await chromium.launch({
  executablePath: process.env.HARBORLINE_CHROMIUM || undefined,
});
try {
  for (const [width, colorScheme] of [
    [390, "dark"],
    [1366, "light"],
  ] as const) {
    const context = await browser.newContext({
      storageState: storage,
      viewport: { width, height: 850 },
      colorScheme,
      hasTouch: width === 390,
      isMobile: width === 390,
    });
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
      const temp = card.locator(current ? ".wx-now .temp" : ".wx-main-temp");
      await temp.waitFor({ state: "visible", timeout: 25000 });
      assert(
        Number.isFinite(Number.parseFloat(await temp.innerText())),
        "HA should supply a numeric weather reading",
      );
    } else if (artifact.tag === "harborline-ui-home-calendar") {
      await card
        .getByText("Fixture calendar", { exact: true })
        .first()
        .waitFor();
      await card.getByRole("button", { name: "View calendar" }).click();
      const drawer = card.getByRole("dialog");
      await drawer.waitFor();
      await page.keyboard.press("Escape");
      await drawer.waitFor({ state: "hidden" });
    } else if (artifact.tag === "harborline-ui-home-assist") {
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
      await card.getByRole("button", { name: /fixture assist/i }).click();
      const body = page.locator("body");
      assert.equal(await body.getAttribute("data-action"), "assist");
      assert.equal(await body.getAttribute("data-listening"), "false");
    } else if (artifact.tag === "harborline-ui-home-security") {
      await card
        .getByText("Fixture security", { exact: true })
        .first()
        .waitFor();
      await card
        .getByText(/Disarmed/)
        .first()
        .waitFor();
    } else if (artifact.tag === "harborline-ui-security-entry-points") {
      await card.getByText("Fixture door", { exact: true }).first().waitFor();
      await card.getByText("Unavailable", { exact: true }).first().waitFor();
      assert.equal(
        await card.locator(".entry-sensor-action button").count(),
        0,
      );
    } else if (
      artifact.tag === "harborline-ui-home-team-scoreboard" ||
      artifact.tag === "harborline-ui-home-team-tracker"
    ) {
      await card
        .getByRole("button", { name: /open game details|EXA vs EXB/i })
        .click();
      const drawer = card.getByRole("dialog", { name: "Game details" });
      await drawer.getByText("EXA", { exact: true }).first().waitFor();
      await page.keyboard.press("Escape");
      await drawer.waitFor({ state: "hidden" });
    } else if (artifact.tag === "harborline-ui-home-weather-alert-banner") {
      await card.getByRole("button", { name: /NWS alert active/ }).click();
      const drawer = card.getByRole("dialog", { name: "Weather alerts" });
      await drawer.waitFor();
      await page.keyboard.press("Escape");
      await drawer.waitFor({ state: "hidden" });
    } else if (artifact.tag === "harborline-ui-station-history") {
      const chart = card.getByRole("img", {
        name: "Temperature & dew point · last 24 hours",
      });
      await chart.waitFor();
      await card.getByRole("button", { name: "6h", exact: true }).click();
      await card
        .getByRole("img", { name: "Temperature & dew point · last 6 hours" })
        .waitFor();
    } else if (artifact.tag === "harborline-weather-trend") {
      const chart = card.getByRole("img", { name: "Wind speed over 6 hours" });
      await chart.waitFor();
      assert.match(
        (await chart.locator(".wx-mini-line").getAttribute("d")) ?? "",
        /L/,
      );
      assert.equal(await cards.count(), 2);
      const sky = cards.nth(1).locator(".wx-sky-grid");
      await sky.getByText("125 lx", { exact: true }).waitFor();
    } else if (artifact.tag === "harborline-ui-station-camera") {
      await card.locator(".wx-camera-mount hui-picture-entity-card").waitFor();
    } else if (artifact.tag === "harborline-ui-station-rain") {
      const today = card.locator(".wx-rain-pair").getByText(/0\.31/);
      await today.waitFor();
      await card.getByText("No last-strike reading available").waitFor();
    } else if (artifact.tag === "harborline-ui-station-forecast") {
      await card.getByText("Next 24 hours", { exact: true }).waitFor();
      const forecast = card.locator(".wx-fcast-hourly li");
      await forecast.first().waitFor();
      assert(
        (await forecast.count()) >= 10,
        "The native hourly forecast supplies rows",
      );
      assert.match(await forecast.first().innerText(), /°/);
    } else if (artifact.tag === "harborline-security-cameras") {
      await card.getByText("Camera unavailable", { exact: true }).waitFor();
      assert.equal(await card.locator("ha-camera-stream").count(), 0);
    } else if (artifact.tag === "harborline-security-timeline") {
      const events = card.getByRole("list", { name: "Recorded events" });
      await events
        .getByText(/Standalone contact/)
        .first()
        .waitFor({ timeout: 30000 });
      assert.match(await events.innerText(), /opened/i);
    } else if (artifact.tag === "harborline-page-heading") {
      await card.getByRole("heading", { name: "Standalone header" }).waitFor();
      const native = card.locator("hui-tile-card");
      await native.waitFor();
      await native
        .getByText("Native fallback reading", { exact: true })
        .waitFor();
      assert.equal(await card.locator("mushroom-entity-card").count(), 0);
    } else if (artifact.tag === "harborline-ui-home-desktop-climate") {
      const reading = card.locator(".desk-climate-reading");
      await reading.waitFor();
      assert.match(await reading.innerText(), /66/);
    } else if (artifact.tag === "harborline-ui-security-alarm-panel") {
      await card
        .getByText("Alarm controls are read-only.", { exact: true })
        .waitFor();
      assert.equal(
        await card.getByRole("button", { name: "Keypad" }).isDisabled(),
        true,
      );
    } else if (artifact.tag === "harborline-appliance-cycle-card") {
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
    ];
    assert.deepEqual(
      await page.evaluate(
        (tags) => tags.filter((tag) => customElements.get(tag)),
        siblings,
      ),
      [],
    );
    if (current) {
      await card
        .getByRole("button", { name: "Weather details", exact: true })
        .click();
      const drawer = card.getByRole("dialog");
      await drawer.waitFor({ state: "visible" });
      await page.keyboard.press("Escape");
      await drawer.waitFor({ state: "hidden" });
    }
    assert.deepEqual(writes, [], "No hardware writes are allowed");
    assert.deepEqual(errors, [], artifact.tag + " " + width);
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
