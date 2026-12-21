/** Optional test of the same generated entry in a disposable, fictional Home Assistant. */
import assert from "node:assert/strict";
import { mkdir, realpath } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { chromium } from "playwright";

const localRoot = await realpath(resolve(".local"));
const state = await realpath(
  resolve(process.env.HARBORLINE_STORAGE ?? ".local/playwright.json"),
);
assert(
  state.startsWith(localRoot + sep),
  "Keep authenticated storage state in .local",
);
const origin = new URL(
  process.env.HARBORLINE_TEST_ORIGIN ?? "http://127.0.0.1:8123",
);
assert(
  ["127.0.0.1", "localhost", "[::1]"].includes(origin.hostname) &&
    ["http:", "https:"].includes(origin.protocol) &&
    !origin.username &&
    !origin.password,
  "Use an isolated loopback instance",
);
const route = process.env.HARBORLINE_TEST_ROUTE ?? "lovelace-harborline";
assert.match(route, /^[a-z0-9-]+$/);
const nativeLayout = process.env.HARBORLINE_NATIVE_LAYOUT === "1";
const nativePath = "/" + route + "/native-layout-comparison";
const proofRoot = resolve(".local/render-proof");
await mkdir(proofRoot, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.HARBORLINE_CHROMIUM || undefined,
});
const views = {
  home: { card: "harborline-ui-home-calendar", drawers: ["View calendar"] },
  security: {
    card: "harborline-ui-security-alarm-panel",
    drawers: ["Open security activity"],
  },
  weather: { card: "harborline-weather-feature", drawers: [] },
  appliances: {
    card: "harborline-appliance-cycle-card",
    drawers: [
      "Open Demo washer details",
      "Open Demo dryer details",
      "Open Demo dishwasher details",
    ],
  },
} as const;
try {
  for (const [width, colorScheme] of [
    [390, "dark"],
    [390, "light"],
    [1366, "dark"],
    [1366, "light"],
  ] as const) {
    const context = await browser.newContext({
      storageState: state,
      viewport: { width, height: 900 },
      colorScheme,
      hasTouch: width === 390,
      isMobile: width === 390,
    });
    const deviceWrites: string[] = [];
    const mockedClimateCalls: Record<string, unknown>[] = [];
    let checkingNativeControls = false;
    // No third-party network, and only the documented weather forecast read is a permitted service endpoint.
    await context.route("**/*", (r) => {
      const url = new URL(r.request().url());
      if (url.origin !== origin.origin) return r.abort();
      if (
        url.pathname.startsWith("/api/services/") &&
        url.pathname !== "/api/services/weather/get_forecasts"
      ) {
        deviceWrites.push(url.pathname);
        return r.abort();
      }
      return r.continue();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(14_000);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.routeWebSocket("**/*", (ws) => {
      if (new URL(ws.url()).host !== origin.host) {
        ws.close();
        return;
      }
      const transport = ws.connectToServer();
      ws.onMessage((message) => {
        if (typeof message === "string") {
          const data = JSON.parse(message);
          if (data?.type === "call_service") {
            const target =
              data.target?.entity_id ?? data.service_data?.entity_id;
            if (
              checkingNativeControls &&
              data.domain === "climate" &&
              (target === "climate.harborline_example_studio" ||
                (Array.isArray(target) &&
                  target.length === 1 &&
                  target[0] === "climate.harborline_example_studio")) &&
              ["set_temperature", "set_hvac_mode"].includes(data.service)
            ) {
              mockedClimateCalls.push(data);
              ws.send(
                JSON.stringify({
                  id: data.id,
                  type: "result",
                  success: true,
                  result: { context: {}, response: null },
                }),
              );
              return;
            }
            if (data.domain !== "weather" || data.service !== "get_forecasts") {
              deviceWrites.push(`${data.domain}/${data.service}`);
              return;
            }
          }
        }
        transport.send(message);
      });
    });
    const nativeNavigation = process.env.HARBORLINE_NATIVE_NAVIGATION === "1";
    if (nativeNavigation)
      await page.goto(new URL(`/${route}/home`, origin).href);
    for (const [view, check] of Object.entries(views)) {
      if (nativeNavigation && view !== "home") {
        // Follow the native Lovelace view tab, not a synthetic click on our card.
        const href = `/${route}/${view}`;
        const name = view[0].toUpperCase() + view.slice(1);
        const tab = page
          .getByRole("tab", { name, exact: true })
          .or(page.locator(`a[href="${href}"]`))
          .filter({ visible: true })
          .first();
        await tab.click();
        await page.waitForURL((url) => url.pathname === href);
      } else if (!nativeNavigation) {
        await page.goto(new URL(`/${route}/${view}`, origin).href);
      }
      await page.locator(check.card).first().waitFor({ state: "visible" });
      const proof = `${view}-${width}-${colorScheme}`;
      await page.screenshot({
        path: resolve(proofRoot, proof + ".png"),
        animations: "disabled",
      });
      for (const name of check.drawers) {
        await page.getByRole("button", { name, exact: true }).first().click();
        const dialog = page.getByRole("dialog").first();
        await dialog.waitFor({ state: "visible" });
        assert(
          await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 2),
          `${proof} ${name}: overflow`,
        );
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden" });
      }
      console.log("PASS", proof);
    }
    if (nativeLayout) {
      await page.goto(new URL(nativePath, origin).href);
      const studio = page
        .locator("hui-tile-card")
        .filter({ hasText: "Demo studio" });
      const unavailable = page
        .locator("hui-tile-card")
        .filter({ hasText: "Demo unavailable zone" });
      const target = studio.locator(
        "hui-target-temperature-card-feature ha-control-number-buttons",
      );
      const mode = studio.locator(
        "hui-climate-hvac-modes-card-feature ha-control-select",
      );
      await studio.getByText(/66/).first().waitFor({ state: "visible" });
      await unavailable
        .getByText("Unavailable", { exact: true })
        .waitFor({ state: "visible" });
      assert.equal(
        await unavailable
          .locator(
            "hui-target-temperature-card-feature, hui-climate-hvac-modes-card-feature",
          )
          .count(),
        0,
      );
      await target.waitFor({ state: "visible" });
      await mode.waitFor({ state: "visible" });
      await page
        .locator("hui-entities-card")
        .getByText("Demo refrigerator")
        .waitFor();
      await page
        .locator("hui-entities-card")
        .getByText("Demo freezer")
        .waitFor();
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 2,
        ),
        "Native view must not widen the viewport",
      );
      const proof = ["native-layout", width, colorScheme].join("-");
      await page.screenshot({
        path: resolve(proofRoot, proof + ".png"),
        animations: "disabled",
      });
      const graph = page.locator("hui-history-graph-card");
      await graph.scrollIntoViewIfNeeded();
      const chart = graph.locator("state-history-charts");
      await chart.waitFor({ state: "visible" });
      await chart.locator("canvas").first().waitFor({ state: "visible" });
      await page.screenshot({
        path: resolve(proofRoot, proof + "-history.png"),
        animations: "disabled",
      });
      checkingNativeControls = true;
      for (const [control, value] of [
        [target, 69],
        [mode, "off"],
      ] as const) {
        await control.evaluate(
          (element, nextValue) =>
            element.dispatchEvent(
              new CustomEvent("value-changed", {
                detail: { value: nextValue },
                bubbles: true,
                composed: true,
              }),
            ),
          value,
        );
      }
      for (let i = 0; i < 30 && mockedClimateCalls.length < 2; i += 1)
        await new Promise((resolve) => setTimeout(resolve, 100));
      assert.deepEqual(mockedClimateCalls.map((call) => call.service).sort(), [
        "set_hvac_mode",
        "set_temperature",
      ]);
      const services = Object.fromEntries(
        mockedClimateCalls.map((call) => [call.service, call.service_data]),
      ) as Record<string, Record<string, unknown>>;
      assert.equal(services.set_temperature.temperature, 69);
      assert.equal(services.set_hvac_mode.hvac_mode, "off");
      console.log(
        "PASS",
        proof,
        "two intercepted native commands, no live services",
      );
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(deviceWrites, []);
    await context.close();
  }
} finally {
  await browser.close();
}
