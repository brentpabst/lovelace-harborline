/** Loopback browser smoke for the actual generated frontend entry, with fictional HA state. */
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { unzipSync } from "fflate";
import { chromium, webkit } from "playwright";
import type { Browser } from "playwright";
import { verifyApplianceDeviceFixtures } from "./appliance-device-browser.ts";
import { verifySecurityDeviceFixtures } from "./security-device-browser.ts";
import { checkDrawerScrollFixtures } from "./drawer-scroll-fixtures.ts";
import { checkStationHistoryScroll } from "./station-history-scroll-browser.ts";
import { checkWeatherAmbientFixtures } from "./weather-ambient-browser.ts";
import { checkWeatherAlertPill } from "./weather-alert-pill-browser.ts";
import { checkWeatherAlertLink } from "./weather-alert-link-browser.ts";
import { checkWeatherRainTransitions } from "./weather-consolidation-browser.ts";
import { checkVacuumAppliance } from "./vacuum-appliance-browser.ts";
import {
  checkSharedShellActions,
  checkSharedShellStyles,
} from "./shared-shell-browser.ts";
import { checkAppliancePresentation } from "./appliance-presentation-browser.ts";
import { checkTeamScoreboard } from "./team-scoreboard-browser.ts";
import { checkAdaptiveClimate } from "./adaptive-climate-browser.ts";
<<<<<<< HEAD
import { checkTvDrawer } from "./tv-drawer-browser.ts";
=======
import { checkCardDisconnectLifecycle } from "./card-disconnect-lifecycle-browser.ts";
>>>>>>> b4f03023646d3682f5d74fda92d00b90f16805a3df132a1d60f774bfba2b110a
import type { HomeAssistant, LovelaceCard } from "../src/types.js";
import {
  resolvePortableEngineSuite,
  runPortableWebKitCases,
} from "./portable-suite.ts";

const { values } = parseArgs({
  options: { zip: { type: "string" }, "engine-suite": { type: "string" } },
});
const engines = resolvePortableEngineSuite(
  values["engine-suite"],
  process.env.HARBORLINE_CLIMATE_WEBKIT,
  process.env.HARBORLINE_WIKI_ARTIFACTS,
);
const archive = values.zip ? unzipSync(await readFile(values.zip)) : undefined;
const dist = resolve("dist");
const hacs = "/hacsfiles/lovelace-harborline/";
const manual = "/local/harborline-test/";
const server = createServer(async (request, response) => {
  const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
  if (pathname === "/cache-proof-old" || pathname === "/cache-proof-new") {
    response.setHeader("Content-Type", "text/html");
    response.end(
      pathname.endsWith("-old")
        ? `<link rel="stylesheet" href="${hacs}styles/theme.css"><script type="module" src="${hacs}ui/drawers.mjs"></script>`
        : `<script type="module" src="${hacs}harborline.js?v=upgraded"></script>`,
    );
    return;
  }
  const prefix = [hacs, manual].find((candidate) =>
    pathname.startsWith(candidate),
  );
  if (!prefix) {
    const entry = pathname.startsWith("/ordinary-dashboard/") ? manual : hacs;
    response.setHeader("Content-Type", "text/html");
    response.end(
      `<!doctype html><meta name="viewport" content="width=device-width"><main></main><script type="module" src="${entry}harborline.js"></script>`,
    );
    return;
  }
  const file = resolve(dist, pathname.slice(prefix.length));
  if (!file.startsWith(dist + sep)) {
    response.writeHead(404).end();
    return;
  }
  try {
    const asset = pathname.slice(prefix.length);
    if (
      archive &&
      [hacs + "ui/drawers.mjs", hacs + "styles/theme.css"].includes(pathname)
    ) {
      response.setHeader(
        "Cache-Control",
        "public, max-age=31536000, immutable",
      );
      response.setHeader(
        "Content-Type",
        asset.endsWith(".css") ? "text/css" : "text/javascript",
      );
      response.end(
        asset.endsWith(".css")
          ? ":root { --stale-harborline: yes; }"
          : "window.harborlineOldDrawer = true; export const obsolete = true;",
      );
      return;
    }
    const body = archive
      ? Object.hasOwn(archive, asset)
        ? archive[asset]
        : undefined
      : await readFile(file);
    if (!body) {
      response.writeHead(404).end();
      return;
    }
    response.setHeader(
      "Content-Type",
      extname(file) === ".css" ? "text/css" : "text/javascript",
    );
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert(address && typeof address === "object");
const origin = new URL(`http://127.0.0.1:${address.port}`);
const matrix = [
  [390, false, "default", "#ffffff"],
  [1366, true, "default", "#202020"],
  [390, true, "other", "#282130"],
  [1366, false, "other", "#e7efe8"],
  [390, false, "harborline", "#fffdfa"],
  [390, true, "harborline", "#1b283a"],
  [1366, false, "harborline", "#fffdfa"],
  [1366, true, "harborline", "#1b283a"],
  [390, true, "default", "#202020"],
  [1366, false, "default", "#ffffff"],
] as const;
const controls = [
  ["View calendar", "Calendar / Home"],
  ["Open security activity", "Activity / Security"],
  ["Weather Details", "Weather"],
  ["Open Demo washer details", "Washer / Appliances"],
  ["Open Demo dryer details", "Dryer / Appliances"],
  ["Open Demo dishwasher details", "Dishwasher / Appliances"],
] as const;
// Walk only the Lovelace composition keys, not arbitrary data or action objects.
function contrastRatio(a: string, b: string): number {
  const luminance = (color: string) => {
    const rgb = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(color);
    assert(rgb, "Expected an opaque computed color, got " + color);
    const channels = rgb.slice(1).map((channel) => {
      const srgb = Number(channel) / 255;
      return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
    });
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  };
  const values = [luminance(a), luminance(b)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

function nestedHarborlineCards(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) return value.flatMap(nestedHarborlineCards);
  if (!value || typeof value !== "object") return [];
  const config = value as Record<string, unknown>;
  return [
    ...(typeof config.type === "string" &&
    config.type.startsWith("custom:harborline-")
      ? [config]
      : []),
    ...["sections", "cards", "card", "badges", "activity"].flatMap((key) =>
      nestedHarborlineCards(config[key]),
    ),
    ...["status", "actions"].flatMap((key) =>
      nestedHarborlineCards(
        config.slots && typeof config.slots === "object"
          ? (config.slots as Record<string, unknown>)[key]
          : null,
      ),
    ),
  ];
}

const visualProof = process.env.HARBORLINE_VISUAL_ARTIFACTS;
async function runWebKitSuite() {
  const engine = await webkit.launch();
  try {
    const artifacts = visualProof ? resolve(visualProof, "webkit") : undefined;
    if (artifacts) await mkdir(artifacts, { recursive: true });
    await checkWeatherAlertPill(
      engine,
      new URL("/ordinary-dashboard/alert-pill", origin),
    );
    await checkWeatherAlertLink(
      engine,
      new URL("/ordinary-dashboard/alert-link", origin),
    );
    await checkStationHistoryScroll(engine, origin);
    await runPortableWebKitCases({
      scoreboard: () =>
        checkTeamScoreboard(
          engine,
          new URL("/ordinary-dashboard/team-scoreboard", origin),
        ),
      climate: () =>
        checkAdaptiveClimate(
          engine,
          new URL("/ordinary-dashboard/adaptive-climate", origin),
          artifacts,
        ),
      rain: () =>
        checkWeatherRainTransitions(
          engine,
          new URL("/ordinary-dashboard/rain", origin),
          artifacts,
        ),
      vacuum: () =>
        checkVacuumAppliance(
          engine,
          new URL("/ordinary-dashboard/vacuum-appliance", origin),
          artifacts,
        ),
    });
  } finally {
    await engine.close();
  }
}
async function runChromiumSuite(browser: Browser) {
  await checkWeatherAlertPill(
    browser,
    new URL("/ordinary-dashboard/alert-pill", origin),
  );
  await checkWeatherAlertLink(
    browser,
    new URL("/ordinary-dashboard/alert-link", origin),
  );
  if (archive) {
    const page = await browser.newPage();
    await page.goto(new URL("/cache-proof-old", origin).href);
    assert.equal(
      await page.evaluate(() =>
        getComputedStyle(document.documentElement)
          .getPropertyValue("--stale-harborline")
          .trim(),
      ),
      "yes",
      "The old stylesheet must be loaded into the browser cache",
    );
    assert.equal(
      await page.evaluate(() => Reflect.get(window, "harborlineOldDrawer")),
      true,
      "The old module must be loaded into the browser cache",
    );
    const errors: string[] = [];
    const urls: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (request) => urls.push(request.url()));
    // Same browser context and origin. Do not install request routing: it disables the cache.
    await page.goto(new URL("/cache-proof-new", origin).href);
    await page.waitForFunction(() => customElements.get("harborline-card"));
    assert.deepEqual(errors, []);
    const modules = urls
      .map((url) => new URL(url).pathname)
      .filter((url) => url.startsWith(hacs));
    assert(modules.includes(hacs + "harborline.js"));
    const children = modules.filter((url) => url !== hacs + "harborline.js");
    assert(children.some((url) => url.endsWith("/ui/drawers.mjs")));
    assert(children.some((url) => url.endsWith("/styles/theme.css")));
    assert(
      children.every((url) =>
        /^runtime-[a-f0-9]{24}\//.test(url.slice(hacs.length)),
      ),
    );
    assert.equal(
      await page.evaluate(() => Reflect.get(window, "harborlineOldDrawer")),
      undefined,
    );
    console.log("PASS upgraded ZIP bypasses warm legacy drawer module and CSS");
    await page.close();
  }
  for (const width of [390, 1366]) {
    const page = await browser.newPage({
      viewport: { width, height: 850 },
      hasTouch: width === 390,
    });
    await checkSharedShellActions(
      page,
      new URL("/shared-shell-contract", origin).href,
    );
    await page.close();
  }
  for (const route of ["lovelace-harborline", "ordinary-dashboard"]) {
    const cases: Array<readonly [...(typeof matrix)[number], boolean]> =
      matrix.map((item) => [...item, false] as const);
    if (route === "ordinary-dashboard")
      cases.push([...matrix[2], true] as const);
    for (const [width, dark, palette, color, brokenDrawerStyles] of cases) {
      const proof = `${route} ${palette} ${dark ? "dark" : "light"} ${width}`;
      const page = await browser.newPage({
        viewport: { width, height: 850 },
        colorScheme: dark ? "dark" : "light",
        hasTouch: width === 390,
      });
      const errors: string[] = [];
      const missing: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("response", (response) => {
        if (response.status() >= 400) missing.push(response.url());
      });
      await page.route("**/*", (request) =>
        new URL(request.request().url()).origin === origin.origin
          ? request.continue()
          : request.abort(),
      );
      // Cold desktop drawers must wait for their shared skin, just like mobile.
      const coldActivity =
        route === "ordinary-dashboard" &&
        width === 1366 &&
        palette === "harborline" &&
        dark;
      if (coldActivity) {
        await page.route("**/styles/drawers.css", async (request) => {
          await new Promise((resolve) => setTimeout(resolve, 350));
          await request.continue();
        });
      }
      const activityPaging =
        route === "ordinary-dashboard" &&
        width === 390 &&
        palette === "harborline" &&
        dark;
      let blockedStyles = 0;
      if (brokenDrawerStyles) {
        await page.route("**/styles/drawers.css", async (request) => {
          blockedStyles += 1;
          await request.abort("failed");
        });
      }
      const canonicalSecurity = true;
      await page.goto(new URL(`/${route}/home`, origin).href);
      await page.evaluate(
        async ({ dark, color, palette, activityPaging }) => {
          const view = document.querySelector("main");
          if (!view) throw Error("Missing render fixture mount");
          for (const [name, value] of Object.entries({
            "--ha-card-background": color,
            "--primary-text-color": dark ? "#eeeeee" : "#181818",
            "--secondary-text-color": dark ? "#bbbbbb" : "#444444",
            "--ha-card-border-radius": "17px",
            "--primary-color": dark ? "#b9d3f9" : "#203a60",
          }))
            view.style.setProperty(name, value);
          if (innerWidth <= 600) {
            view.style.setProperty("--harborline-safe-area-top", "47px");
            view.style.setProperty("--harborline-safe-area-bottom", "34px");
            view.style.setProperty("--harborline-safe-area-left", "6px");
            view.style.setProperty("--harborline-safe-area-right", "8px");
          }
          if (palette === "harborline") {
            const tokens = {
              "--harborline-radius-card": "22px",
              "--harborline-radius-hero": "24px",
              "--harborline-drawer-surface": dark ? "#142135" : "#f6f8fc",
              "--harborline-drawer-raised": dark ? "#1a2a40" : "#e8eff7",
              "--harborline-drawer-ink": dark ? "#eff4fb" : "#132740",
              "--harborline-drawer-muted": dark ? "#b6c3d3" : "#485f79",
              "--harborline-drawer-line": dark ? "#384b65" : "#b7cade",
              "--harborline-drawer-accent": dark ? "#8bc7ff" : "#1b5e9b",
            };
            for (const [key, value] of Object.entries(tokens))
              view.style.setProperty(key, value);
          }
          // The real HA shell styles direct children with its reserved header class.
          if (!customElements.get("ha-card")) {
            customElements.define(
              "ha-card",
              class extends HTMLElement {
                constructor() {
                  super();
                  this.attachShadow({ mode: "open" }).innerHTML =
                    "<style>::slotted(.card-header) { padding: 20px 16px 24px; }</style><slot></slot>";
                }
              },
            );
          }
          const weather = "weather.harborline_example_forecast";
          const contact = "binary_sensor.harborline_example_contact";
          const contactLabel = activityPaging
            ? "Demo contact " + "LongUnbrokenFixtureLabel".repeat(5)
            : "Demo contact";
          const hass: HomeAssistant = {
            states: {
              [weather]: {
                state: "sunny",
                attributes: {
                  temperature: 7,
                  temperature_unit: "°C",
                  wind_speed: 0,
                },
              },
              [contact]: { state: "on", attributes: { device_class: "door" } },
              "sensor.harborline_example_washer": {
                state: "off",
                attributes: {},
              },
              "sensor.harborline_example_dryer": {
                state: "off",
                attributes: {},
              },
              "sensor.harborline_example_dishwasher": {
                state: "off",
                attributes: {},
              },
              "sensor.harborline_example_rinse_aid": {
                state: "71",
                attributes: { unit_of_measurement: "%" },
              },
              "sensor.harborline_example_powerdisk": {
                state: "42",
                attributes: { unit_of_measurement: "%" },
              },
            },
            themes: { darkMode: dark },
            config: { time_zone: "UTC", unit_system: { temperature: "°C" } },
            locale: { language: "en" },
            callApi: async <T>(
              method: string,
              path: string,
              params?: unknown,
            ) => {
              if (method === "GET" && path.startsWith("calendars/")) {
                const at = (offset: number) => {
                  const date = new Date();
                  date.setUTCDate(date.getUTCDate() + offset);
                  return date.toISOString().slice(0, 10);
                };
                return [
                  {
                    summary: "Fixture: morning",
                    start: { date: at(0) },
                    end: { date: at(1) },
                  },
                  {
                    summary: "Fixture: evening",
                    start: { date: at(0) },
                    end: { date: at(1) },
                  },
                  {
                    summary: "Fixture: tomorrow",
                    start: { date: at(1) },
                    end: { date: at(2) },
                  },
                ] as T;
              }
              if (
                method !== "POST" ||
                !path.startsWith("services/weather/get_forecasts")
              )
                return [] as T;
              if ((params as { type: string }).type === "hourly")
                return new Promise<T>(() => {});
              return {
                service_response: {
                  [weather]: {
                    forecast: [
                      {
                        datetime: new Date().toISOString(),
                        temperature: 8,
                        templow: 0,
                      },
                    ],
                  },
                },
              } as T;
            },
            callWS: async <T>(message: Record<string, unknown>) => {
              if (message.type !== "history/history_during_period")
                return {} as T;
              const now = Date.now();
              if (activityPaging)
                return {
                  [contact]: Array.from({ length: 41 }, (_, i) => ({
                    s: i % 2 ? "on" : "off",
                    lc: new Date(now - (41 - i) * 30_000).toISOString(),
                  })),
                } as T;
              return {
                [contact]: [
                  { s: "off", lc: new Date(now - 60_000).toISOString() },
                  { s: "on", lc: new Date(now - 30_000).toISOString() },
                ],
              } as T;
            },
            callService: async () => {
              throw Error("Fixture attempted a device service");
            },
          };
          const activity = {
            type: "custom:harborline-security-timeline",
            sources: [{ entity: contact, role: "door", label: contactLabel }],
            ...(palette === "harborline"
              ? { icon: "mdi:shield-check-outline" }
              : {}),
          };
          const cards: [string, Record<string, unknown>][] = [
            [
              "harborline-card",
              {
                variant: "accent",
                title: "Coming up",
                details: "Family calendar",
                whole_card_action: true,
                unavailable_text: "Calendar Card Pro unavailable",
                card: {
                  type: "custom:calendar-card-pro",
                  entities: [{ entity: "calendar.harborline_example_events" }],
                },
                drawer: {
                  id: "fixture-calendar",
                  title: "Calendar",
                  trigger_label: "View calendar",
                  ...(palette === "harborline"
                    ? { icon: "mdi:calendar-blank-outline" }
                    : {}),
                  unavailable_text: "Calendar Card Pro unavailable",
                  card: {
                    type: "custom:calendar-card-pro",
                    entities: [
                      { entity: "calendar.harborline_example_events" },
                    ],
                    days_to_show: 7,
                  },
                },
              },
            ],
            [
              "harborline-climate",
              {
                zones: [
                  {
                    entity: "climate.harborline_example_zone",
                    label: "Demo climate",
                  },
                ],
              },
            ],
            [
              "harborline-header",
              { title: "Security", slots: { actions: activity } },
            ],
            [
              "harborline-weather",
              {
                entity: weather,
                whole_card_action: true,
              },
            ],
            [
              "harborline-appliances",
              {
                kind: "washer",
                title: "Demo washer",
                entity: "sensor.harborline_example_washer",
              },
            ],
            [
              "harborline-appliances",
              {
                kind: "dryer",
                title: "Demo dryer",
                entity: "sensor.harborline_example_dryer",
              },
            ],
            [
              "harborline-appliances",
              {
                kind: "dishwasher",
                title: "Demo dishwasher",
                entity: "sensor.harborline_example_dishwasher",
                supplies: {
                  rinse_aid: "sensor.harborline_example_rinse_aid",
                  powerdisk: "sensor.harborline_example_powerdisk",
                },
              },
            ],
          ];
          for (const [tag, config] of cards) {
            await customElements.whenDefined(tag);
            const card = document.createElement(tag) as LovelaceCard;
            card.setConfig(config);
            card.hass = hass;
            view.append(card);
          }
        },
        { dark, color, palette, activityPaging },
      );
      for (const tag of [
        "harborline-card",
        "harborline-climate",
        "harborline-weather",
      ]) {
        const heading = page.locator(tag).locator("ha-card > header");
        await heading.waitFor({ state: "visible" });
        assert.equal(
          await heading.evaluate((header) => getComputedStyle(header).padding),
          "0px",
          proof + " " + tag,
        );
        const height = await heading.evaluate(
          (header) => header.getBoundingClientRect().height,
        );
        if (tag === "harborline-card")
          assert(height <= 22, proof + " compact hero header rhythm " + tag);
        else
          assert.equal(
            height,
            20,
            proof + " compact standard header rhythm " + tag,
          );
      }
      await page.waitForFunction(() =>
        [...document.querySelectorAll("main > harborline-appliances")].every(
          (host) => {
            const link = host.shadowRoot?.querySelector<HTMLLinkElement>(
              'link[href$="/styles/appliance-drawer.css"]',
            );
            return Boolean(link?.sheet);
          },
        ),
      );
      for (const kind of ["washer", "dryer", "dishwasher"]) {
        const card = page.locator("ha-card.cycle-card[data-kind=" + kind + "]");
        await card.waitFor({ state: "visible" });
        assert.equal(await card.getAttribute("data-mode"), "off", proof);
        const compact = await card.evaluate((el) => {
          const label = el.querySelector(".eyebrow");
          return {
            height: el.getBoundingClientRect().height,
            label: label ? getComputedStyle(label).display : "none",
            divider: getComputedStyle(el.querySelector(".body")!)
              .borderBottomWidth,
          };
        });
        assert.equal(compact.label, "none", proof + " compact " + kind);
        assert.equal(
          compact.divider,
          "0px",
          proof + " compact divider " + kind,
        );
        assert(
          compact.height <= 150,
          proof + " compact card height " + kind + ": " + compact.height,
        );
      }
      const range = page.locator("harborline-weather .wx-condition-range");
      await range.waitFor({ state: "visible", timeout: 3500 });
      assert.equal((await range.innerText()).trim(), "H 8° · L 0°", proof);
      const orderedControls = coldActivity
        ? [controls[1], controls[0], ...controls.slice(2)]
        : controls;
      for (const [button, surface] of orderedControls) {
        if (brokenDrawerStyles && surface !== "Activity / Security") continue;
        const label = `${proof} ${surface}`;
        const trigger = page.getByRole("button", { name: button, exact: true });
        if (surface === "Activity / Security") {
          assert.equal(
            await page
              .getByRole("heading", { name: "Security", level: 1 })
              .count(),
            1,
          );
          assert.equal(
            await page.locator("harborline-security-timeline").count(),
            0,
          );
          assert.equal(await trigger.getAttribute("aria-haspopup"), "dialog");
        }
        if (surface === "Calendar / Home" || surface.endsWith("/ Appliances")) {
          const tag =
            surface === "Calendar / Home"
              ? "harborline-card"
              : "harborline-appliances";
          const base = page
            .locator(tag)
            .locator("ha-card[data-harborline-card]")
            .filter({ has: trigger });
          await base.waitFor({ state: "visible" });
          assert.equal(
            await base.locator(".card-surface__trigger").count(),
            1,
            label,
          );
          assert.equal(
            await base.evaluate((el) => getComputedStyle(el).cursor),
            "pointer",
            label,
          );
          await base.scrollIntoViewIfNeeded();
          await page.mouse.move(0, 0);
          const bounds = await base.boundingBox();
          assert(bounds, label);
          if (width > 700) {
            const feedback = () =>
              trigger.evaluate((el) => ({
                background: getComputedStyle(el).backgroundColor,
                opacity: getComputedStyle(el.querySelector("svg")!).opacity,
              }));
            const before = await feedback();
            await page.mouse.move(bounds.x + 14, bounds.y + 30);
            const hovered = await feedback();
            assert.equal(
              hovered.background,
              before.background,
              label + " card hover must not paint a detached disclosure button",
            );
            assert.equal(hovered.opacity, "1", label + " arrow must brighten");
            assert.notEqual(hovered.opacity, before.opacity, label);
            await trigger.hover();
            assert.deepEqual(await feedback(), hovered, label + " arrow hover");
            await page.mouse.move(0, 0);
            assert.deepEqual(
              await feedback(),
              before,
              label + " pointer leave",
            );
          }
          await page.mouse.click(bounds.x + 14, bounds.y + 30);
        } else {
          await trigger.click();
        }
        const dialog = page.getByRole("dialog").first();
        await dialog.waitFor({ state: "visible" });
        if (brokenDrawerStyles) {
          assert(blockedStyles > 0, "The stylesheet failure must be injected");
          await dialog
            .getByRole("list", { name: "Recorded Events" })
            .waitFor({ state: "visible" });
          await page.keyboard.press("Escape");
          await dialog.waitFor({ state: "hidden" });
          continue;
        }
        const inline = await dialog.evaluate((item) => ({
          styled:
            item.classList.contains("harborline-detail-drawer") ||
            item.classList.contains("harborline-appliance-sheet") ||
            item.hasAttribute("data-harborline-shared-drawer"),
          color: getComputedStyle(item).backgroundColor,
          overflow: item.scrollWidth - item.clientWidth,
          outerOverflow: getComputedStyle(item).overflowY,
        }));
        assert(inline.styled, label);
        const drawerColor =
          palette === "harborline" ? (dark ? "#142135" : "#f6f8fc") : color;
        const channels = drawerColor.slice(1).match(/../g);
        assert(channels);
        assert.equal(
          inline.color,
          `rgb(${channels.map((part) => parseInt(part, 16)).join(", ")})`,
          label,
        );
        if (surface === "Calendar / Home") {
          const missing = dialog.getByText("Calendar Card Pro unavailable", {
            exact: true,
          });
          await missing.waitFor();
          assert.equal(await dialog.locator("calendar-card-pro").count(), 0);
          const foreground = await missing.evaluate(
            (el) => getComputedStyle(el).color,
          );
          assert(
            contrastRatio(foreground, inline.color) >= 4.5,
            label + " unavailable calendar contrast",
          );
        }
        if (surface === "Dishwasher / Appliances") {
          await dialog.getByText("Rinse aid", { exact: true }).waitFor();
          await dialog.getByText("PowerDisk", { exact: true }).waitFor();
        }
        const close = dialog
          .locator("button.close-sheet, button.harborline-drawer-dismiss")
          .first();
        const closeBox = await close.boundingBox();
        if (closeBox && width > 700) {
          assert.equal(Math.round(closeBox.width), 44, label + " close target");
        }
        if (
          surface === "Calendar / Home" ||
          surface === "Activity / Security"
        ) {
          const chrome = await dialog.evaluate((el) => {
            const head = el.querySelector(".harborline-shared-drawer-head")!;
            const icon = head.querySelector(".sheet-device");
            return {
              icon: icon?.getAttribute("icon") ?? null,
              width: icon?.getBoundingClientRect().width ?? 0,
              titleInset:
                head.querySelector("h2")!.getBoundingClientRect().left -
                head.getBoundingClientRect().left,
              close: head
                .querySelector("button.close-sheet")!
                .getBoundingClientRect().width,
            };
          });
          const hasIcon = palette === "harborline";
          assert.equal(
            chrome.icon,
            hasIcon
              ? surface === "Calendar / Home"
                ? "mdi:calendar-blank-outline"
                : "mdi:shield-check-outline"
              : null,
            label + " exact configured drawer icon",
          );
          assert.equal(
            Math.round(chrome.width),
            hasIcon ? 44 : 0,
            label + " actual icon chrome width",
          );
          assert(
            hasIcon ? chrome.titleInset >= 55 : chrome.titleInset <= 1,
            label + " title uses reclaimed inset when icon absent",
          );
          assert.equal(Math.round(chrome.close), 44, label + " close target");
        }
        assert(inline.overflow <= 2, `${label}: horizontal overflow`);
        assert(
          ["hidden", "clip"].includes(inline.outerOverflow),
          label + ": header shell must not be the vertical scroll owner",
        );
        const scrollBody = dialog.locator(
          ":scope > [data-harborline-drawer-body]",
        );
        await scrollBody.waitFor({ state: "visible" });
        assert.equal(
          await scrollBody.count(),
          1,
          label + " single content scroll region",
        );
        if (width <= 600) {
          const safeGeometry = await dialog.evaluate((el) => {
            const outer = el.getBoundingClientRect();
            const body = el
              .querySelector("[data-harborline-drawer-body]")!
              .getBoundingClientRect();
            const close = el
              .querySelector(
                "button.close-sheet, button.harborline-drawer-dismiss",
              )!
              .getBoundingClientRect();
            return {
              top: outer.top,
              closeTop: close.top - outer.top,
              closeRight: outer.right - close.right,
              closeHeight: close.height,
              closeWidth: close.width,
              bodyLeft: body.left - outer.left,
              bodyBottom: innerHeight - body.bottom,
            };
          });
          assert(
            safeGeometry.top >= 46,
            label + " prevents top safe-area collision",
          );
          assert(
            safeGeometry.closeTop >= 17 && safeGeometry.closeRight >= 23,
            label + " close target and focus outline clear sheet edges",
          );
          assert(
            safeGeometry.bodyLeft >= 21 && safeGeometry.bodyBottom >= 49,
            label + " body stays inside shared safe-area gutters",
          );
          assert.equal(
            Math.round(safeGeometry.closeHeight),
            44,
            label + " close height",
          );
          assert.equal(
            Math.round(safeGeometry.closeWidth),
            44,
            label + " close width",
          );
        }
        const bodyLayout = await scrollBody.evaluate((el) => ({
          overflow: getComputedStyle(el).overflowY,
          containment: getComputedStyle(el).overscrollBehaviorY,
          gutter:
            el.getBoundingClientRect().width -
            el.clientWidth -
            el.clientLeft * 2,
        }));
        assert.equal(bodyLayout.overflow, "auto", label);
        assert.equal(bodyLayout.containment, "contain", label);
        assert(
          bodyLayout.gutter <= 10,
          `${label}: no oversized scrollbar gutter`,
        );
        if (surface === "Activity / Security") {
          if (activityPaging) {
            const rows = dialog
              .getByRole("list", { name: "Recorded Events" })
              .locator("li");
            await rows.nth(9).waitFor();
            const initial = await rows.count();
            assert(
              initial < 40,
              "Activity must not eagerly render all 40 events",
            );
            assert(
              await scrollBody.evaluate(
                (el) => el.scrollHeight > el.clientHeight,
              ),
            );
            const closeBefore = await close.boundingBox();
            assert(closeBefore, "Activity close starts visible");
            const listWidth = await scrollBody.evaluate((el) => el.clientWidth);
            const bodyStart = await page.evaluate(() => scrollY);
            const first = await rows
              .first()
              .locator("time")
              .getAttribute("datetime");
            for (
              let pass = 0;
              pass < 4 && (await rows.count()) < 40;
              pass += 1
            ) {
              const before = await rows.count();
              await scrollBody.evaluate((el) => {
                el.scrollTop = el.scrollHeight;
              });
              await rows.nth(before).waitFor();
            }
            assert.equal(await rows.count(), 40);
            assert.equal(await dialog.evaluate((el) => el.scrollTop), 0);
            assert.deepEqual(
              await close.boundingBox(),
              closeBefore,
              "Pinned Activity close",
            );
            assert.equal(
              await scrollBody.evaluate((el) => el.clientWidth),
              listWidth,
              "Activity scrollbar must not shift content",
            );
            assert.equal(
              await rows.first().locator("time").getAttribute("datetime"),
              first,
            );
            await dialog
              .getByText(
                "End of recorded activity for this filter and time range.",
              )
              .waitFor();
            assert.equal(
              await page.evaluate(() => scrollY),
              bodyStart,
              "Drawer paging must not scroll the page",
            );
            assert(
              await dialog.evaluate(
                (el) => el.scrollWidth - el.clientWidth <= 2,
              ),
              "Long rows must not widen the drawer",
            );
          }
          const record = dialog
            .getByRole("button", {
              name: /Demo contact .*opened/i,
            })
            .first();
          await record.click();
          const details = page.getByRole("dialog", {
            name: /^Demo contact .*opened$/i,
          });
          await details
            .getByRole("link", { name: /Open HA History/ })
            .waitFor({ state: "visible" });
          assert.equal(
            await details
              .locator(":scope > [data-harborline-drawer-body]")
              .count(),
            1,
            "Nested record has its own bounded content",
          );
          await page.keyboard.press("Escape");
          await details.waitFor({ state: "hidden" });
          await dialog.waitFor({ state: "visible" });
          await record
            .and(page.locator(":focus"))
            .waitFor({ state: "visible" });
        }
        if (
          route === "ordinary-dashboard" &&
          width === 1366 &&
          palette === "harborline" &&
          !dark
        ) {
          if (surface === "Activity / Security") {
            // Target the dialog itself, not a descendant: transparent padding is
            // inside the panel; a retargeted backdrop click lies outside.
            await dialog.evaluate((element) => {
              const rect = element.getBoundingClientRect();
              element.dispatchEvent(
                new MouseEvent("click", {
                  clientX: rect.left + rect.width / 2,
                  clientY: rect.top + rect.height / 2,
                }),
              );
            });
            assert(
              await dialog.isVisible(),
              "In-panel background must not dismiss the drawer",
            );
          }
          await dialog.evaluate((element) => {
            const rect = element.getBoundingClientRect();
            element.dispatchEvent(
              new MouseEvent("click", {
                clientX: rect.left - 10,
                clientY: rect.top - 10,
              }),
            );
          });
          await dialog.waitFor({ state: "hidden" });
        } else {
          await page.keyboard.press("Escape");
          await dialog.waitFor({ state: "hidden" });
        }
        if (surface === "Activity / Security") {
          await page
            .locator("harborline-security-timeline")
            .waitFor({ state: "detached" });
          await trigger
            .and(page.locator(":focus"))
            .waitFor({ state: "visible" });
        }
      }
      if (!brokenDrawerStyles) {
        for (const kind of ["washer", "dryer", "dishwasher"]) {
          const card = page.locator(
            "ha-card.cycle-card[data-kind=" + kind + "]",
          );
          for (const [minutes, expectedMode] of [
            [8, "finished"],
            [40, "idle"],
          ] as const) {
            await card.evaluate(
              (el, { kind, minutes, dark }) => {
                const host = (el.getRootNode() as ShadowRoot)
                  .host as LovelaceCard;
                const entity = "sensor.harborline_example_" + kind;
                const completed =
                  "binary_sensor.harborline_example_cycle_completed";
                const when = new Date(
                  Date.now() - minutes * 60000,
                ).toISOString();
                host.setConfig({
                  kind,
                  title: "Demo " + kind,
                  entity,
                  completed_entity: completed,
                });
                host.hass = {
                  themes: { darkMode: dark },
                  config: { time_zone: "UTC" },
                  states: {
                    [entity]: {
                      state: kind === "dishwasher" ? "program_ended" : "on",
                      attributes: {},
                      last_changed: when,
                    },
                    [completed]: {
                      state: "on",
                      attributes: {},
                      last_changed: when,
                    },
                  },
                };
              },
              { kind, minutes, dark },
            );
            assert.equal(await card.getAttribute("data-mode"), expectedMode);
            const label = card.getByText(/^Last cycle finished /);
            await label.waitFor({ state: "visible" });
            assert.equal(await label.count(), 1);
            const measured = await label.evaluate((el) => {
              const readout = el.parentElement!;
              const phase = readout.querySelector(".phase")!;
              return {
                gap:
                  el.getBoundingClientRect().top -
                  phase.getBoundingClientRect().bottom,
                token: parseFloat(
                  getComputedStyle(readout).getPropertyValue(
                    "--ds-card-content-gap",
                  ),
                ),
                usesSharedReadout: readout.hasAttribute(
                  "data-harborline-card-readout",
                ),
              };
            });
            assert(
              measured.usesSharedReadout,
              "Completion stays with its status in the common readout",
            );
            assert.equal(
              measured.gap,
              measured.token,
              proof + " completed/idle card rhythm " + kind,
            );
          }
        }
      }
      assert.deepEqual(missing, [], `${proof}: missing runtime assets`);
      assert.deepEqual(errors, [], `${proof}: JavaScript errors`);
      await page.close();
      console.log(
        "PASS",
        proof,
        brokenDrawerStyles
          ? "(Activity drawer with failed styles)"
          : "(6 drawers, " +
              (canonicalSecurity ? "canonical" : "shared") +
              " Activity)",
      );
    }
  }
  await checkDrawerScrollFixtures(browser, origin);
  await checkStationHistoryScroll(browser, origin);
  await verifyApplianceDeviceFixtures(browser, origin);
  await verifySecurityDeviceFixtures(browser, origin);
  await checkCardDisconnectLifecycle(browser, origin);

  // Instantiate every public dashboard card/variant, not just the drawer subset above.
  const example = JSON.parse(
    await readFile(resolve("release/harborline.example.yaml"), "utf8"),
  ) as {
    views: { path: string; sections: { cards: Record<string, unknown>[] }[] }[];
  };
  const galleryWidths = [
    320, 390, 700, 701, 768, 1024, 1049, 1050, 1299, 1300, 1366,
  ];
  const sizes = galleryWidths.flatMap((width) =>
    [false, true].flatMap((dark) => [
      { width, dark, themed: false },
      ...([390, 768, 1366].includes(width)
        ? [{ width, dark, themed: true }]
        : []),
    ]),
  );
  if (visualProof) await mkdir(visualProof, { recursive: true });
  await checkWeatherAmbientFixtures(
    browser,
    new URL("/ordinary-dashboard/ambient", origin),
    visualProof,
  );
  await checkAppliancePresentation(
    browser,
    new URL("/ordinary-dashboard/appliance-presentation", origin),
    { artifacts: visualProof },
  );
  await checkVacuumAppliance(
    browser,
    new URL("/ordinary-dashboard/vacuum-appliance", origin),
    visualProof,
  );
  await checkTeamScoreboard(
    browser,
    new URL("/ordinary-dashboard/team-scoreboard", origin),
  );
  await checkAdaptiveClimate(
    browser,
    new URL("/ordinary-dashboard/adaptive-climate", origin),
    visualProof,
  );
  await checkTvDrawer(
    browser,
    new URL("/ordinary-dashboard/adaptive-climate", origin),
  );
  // Local/legacy all-engine mode retains its previous ordering.
  if (engines.webkit) await runWebKitSuite();
  const coverage = new Set<string>();
  for (const { width, dark, themed } of sizes) {
    for (const viewConfig of example.views) {
      const page = await browser.newPage({
        viewport: { width, height: 900 },
        colorScheme: dark ? "dark" : "light",
        hasTouch: width < 700,
      });
      page.setDefaultTimeout(8000);
      const errors: string[] = [];
      const missing: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("response", (response) => {
        if (response.status() >= 400) missing.push(response.url());
      });
      await page.route("**/*", (request) =>
        new URL(request.request().url()).origin === origin.origin
          ? request.continue()
          : request.abort(),
      );
      await page.goto(
        new URL(`/ordinary-dashboard/${viewConfig.path}`, origin).href,
      );
      const authored = nestedHarborlineCards(viewConfig);
      if (viewConfig.path === "security") {
        assert(
          authored.some(
            (config) => config.type === "custom:harborline-security-timeline",
          ),
          "The gallery must include the nested Security Activity timeline",
        );
      }
      const byType = new Map<string, Record<string, unknown>>();
      for (const c of authored) {
        const card = { ...c };
        delete card.visibility;
        delete card.grid_options;
        const key = JSON.stringify(card);
        byType.set(key, card);
        coverage.add(
          String(card.type) +
            ":" +
            String(card.presentation ?? card.kind ?? card.period ?? "default"),
        );
      }
      const testIsolation =
        viewConfig.path === "home" && width === 390 && dark && !themed;
      const pairFixtures = width === 390 && dark && !themed;
      const mounted = await page.evaluate(
        async ({ cards, dark, themed, pairFixtures, testIsolation }) => {
          const view = document.querySelector("main");
          if (!view) throw Error("Missing gallery mount");
          view.style.setProperty(
            "--ha-card-background",
            dark ? "#202020" : "#ffffff",
          );
          view.style.setProperty(
            "--primary-text-color",
            dark ? "#eeeeee" : "#181818",
          );
          view.style.setProperty(
            "--primary-color",
            dark ? "#b9d3f9" : "#203a60",
          );
          view.style.setProperty(
            "--ha-card-border-radius",
            themed ? "22px" : "17px",
          );
          if (themed) {
            for (const [name, value] of Object.entries({
              "--harborline-radius-card": "22px",
              "--harborline-radius-hero": "24px",
              "--ha-card-background": dark ? "#1b283a" : "#fffdfa",
              "--primary-text-color": dark ? "#f5f3ee" : "#17263a",
              "--secondary-text-color": dark ? "#bfcee0" : "#4b5c74",
              "--harborline-drawer-surface": dark ? "#142135" : "#f6f8fc",
              "--harborline-drawer-raised": dark ? "#1a2a40" : "#e8eff7",
              "--harborline-drawer-ink": dark ? "#eff4fb" : "#132740",
              "--harborline-drawer-muted": dark ? "#b6c3d3" : "#485f79",
            }))
              view.style.setProperty(name, value);
          }
          const states: HomeAssistant["states"] = {};
          const mock = (input: unknown): void => {
            if (
              typeof input === "string" &&
              /^[a-z_]+\.harborline_example_[a-z_0-9]+$/.test(input)
            ) {
              const domain = input.split(".")[0];
              states[input] = {
                state:
                  (
                    {
                      weather: "sunny",
                      calendar: "off",
                      climate: "off",
                      lock: "locked",
                      cover: "closed",
                      binary_sensor: "off",
                      alarm_control_panel: "disarmed",
                      camera: "idle",
                    } as Record<string, string>
                  )[domain] ?? "unavailable",
                attributes:
                  domain === "weather"
                    ? { temperature: 7, wind_speed: 0 }
                    : domain === "climate"
                      ? {
                          current_temperature: 19,
                          temperature: 20,
                          hvac_modes: ["off", "heat"],
                          supported_features: 1,
                        }
                      : domain === "alarm_control_panel"
                        ? {
                            code_arm_required: false,
                            code_format: null,
                            supported_features: 0,
                          }
                        : {},
              };
            } else if (input && typeof input === "object") {
              for (const value of Object.values(input)) mock(value);
            }
          };
          for (const card of cards) mock(card);
          const hass: HomeAssistant = {
            states,
            themes: { darkMode: dark },
            config: { time_zone: "UTC", unit_system: { temperature: "°C" } },
            locale: { language: "en" },
            callApi: async <T>() => [] as T,
            callWS: async <T>() => ({}) as T,
            callService: async () => {
              throw Error("Gallery attempted a device service");
            },
          };
          await Promise.all(
            cards.map((c) =>
              Promise.race([
                customElements.whenDefined(String(c.type).slice(7)),
                new Promise((_, reject) =>
                  setTimeout(
                    () => reject(Error("Unregistered " + String(c.type))),
                    5000,
                  ),
                ),
              ]),
            ),
          );
          const freeze = <T>(value: T): T => {
            if (value && typeof value === "object" && !Object.isFrozen(value)) {
              Object.freeze(value);
              for (const child of Object.values(value)) freeze(child);
            }
            return value;
          };
          freeze(hass);
          for (const config of cards) {
            const card = document.createElement(
              String(config.type).slice(7),
            ) as LovelaceCard;
            card.setConfig(freeze(config));
            card.hass = hass;
            view.append(card);
          }
          if (pairFixtures) {
            const twins = document.createElement("section");
            twins.id = "ownership-twins";
            document.body.append(twins);
            for (const [index, config] of cards.entries()) {
              const first = view.children[index] as LovelaceCard;
              first.id = `ownership-first-${index}`;
              const twin = document.createElement(
                String(config.type).slice(7),
              ) as LovelaceCard;
              twin.id = `ownership-twin-${index}`;
              twin.setConfig(config);
              twin.hass = hass;
              twins.append(twin);
            }
            const update = document.createElement("button");
            update.id = "ownership-update";
            update.textContent = "Deliver next immutable state snapshot";
            let sequence = 0;
            const washerStart = new Date(Date.now() - 180000).toISOString();
            update.onclick = () => {
              sequence += 1;
              const next = Object.fromEntries(
                Object.entries(states).map(([id, entry]) => {
                  if (!entry) throw Error("Missing synthetic entity " + id);
                  const attributes = { ...entry.attributes };
                  let state = entry.state;
                  if (id.startsWith("weather."))
                    attributes.temperature = 37 + sequence;
                  if (id.startsWith("climate."))
                    attributes.current_temperature = 27 + sequence;
                  if (id.startsWith("binary_sensor."))
                    state = sequence === 1 ? "on" : "off";
                  if (id.startsWith("alarm_control_panel."))
                    state = sequence === 1 ? "armed_home" : "triggered";
                  if (
                    id.startsWith("sensor.harborline_example_") &&
                    /(?:washer|dryer|dishwasher)(?:_phase|_program)?$/.test(id)
                  ) {
                    state = id.endsWith("_program")
                      ? sequence === 1
                        ? "First fixture program"
                        : "Second fixture program"
                      : id.endsWith("_phase")
                        ? sequence === 1
                          ? "rinse"
                          : "spin"
                        : id.endsWith("dishwasher")
                          ? "in_use"
                          : "on";
                    if (id.endsWith("washer") && !id.endsWith("dishwasher")) {
                      attributes.start_time = washerStart;
                      if (sequence === 1) attributes.water_temp = "Hot";
                    }
                    if (id.endsWith("dryer") || id.endsWith("dishwasher"))
                      attributes.current_course =
                        sequence === 1
                          ? "First fixture program"
                          : "Second fixture program";
                  }
                  return [id, { ...entry, state, attributes }];
                }),
              );
              const snapshot = freeze({ ...hass, states: next });
              for (const card of view.children)
                (card as LovelaceCard).hass = snapshot;
              if (sequence === 2) {
                const index = cards.findIndex((card) => card.kind === "washer");
                const config = cards[index];
                if (config && typeof config.entity === "string") {
                  const twin = twins.children[index] as LovelaceCard;
                  const row = next[config.entity];
                  twin.hass = freeze({
                    ...hass,
                    states: {
                      ...states,
                      [String(config.phase_entity)]: {
                        state: "washing",
                        attributes: {},
                      },
                      [config.entity]: {
                        ...row,
                        attributes: { ...row.attributes, run_state: "washing" },
                      },
                    },
                  });
                }
              }
            };
            twins.append(update);
          }
          if (
            pairFixtures &&
            cards.some((card) => card.presentation === "sky")
          ) {
            const host = document.createElement("section");
            document.body.append(host);
            const id = "sensor.harborline_example_cache_test_wind";
            const config = freeze({
              presentation: "wind",
              entities: { wind_speed: id },
            });
            let calls = 0;
            const seed = (values: number[]) =>
              freeze({
                ...hass,
                connection: {},
                states: {
                  [id]: {
                    state: "10",
                    attributes: { unit_of_measurement: "mph" },
                  },
                },
                async callApi<T>(method: string, path: string) {
                  if (
                    method !== "GET" ||
                    !path.startsWith("history/period/") ||
                    !path.includes(encodeURIComponent(id))
                  )
                    throw Error("Unexpected Station fixture request");
                  calls += 1;
                  host.dataset.requests = String(calls);
                  const now = Date.now();
                  return freeze([
                    values.map((value, index) => ({
                      entity_id: id,
                      state: String(value),
                      attributes: { unit_of_measurement: "mph" },
                      last_changed: new Date(
                        now - (2 - index) * 60000,
                      ).toISOString(),
                    })),
                  ]) as T;
                },
              });
            const one = seed([10, 50]);
            const two = seed([50, 10]);
            for (const [idx, client] of [one, { ...one }, two].entries()) {
              const card = document.createElement(
                "harborline-weather-details",
              ) as LovelaceCard;
              card.id = `station-cache-${idx}`;
              card.setConfig(config);
              card.hass = client;
              host.append(card);
            }
            host.id = "station-cache-probe";
          }
          if (testIsolation) {
            const config = cards.find(
              (card) => card.type === "custom:harborline-weather",
            );
            if (!config || typeof config.entity !== "string")
              throw Error("Missing weather isolation fixture");
            const entity = config.entity;
            const props = freeze({
              entity,
              ambient_motion: false,
            });
            const state = states[entity];
            if (!state) throw Error("Missing weather fixture state");
            const host = document.createElement("section");
            const pair = ["weather-first", "weather-second"].map((key) => {
              const card = document.createElement(
                "harborline-weather",
              ) as LovelaceCard;
              card.id = key;
              card.setConfig(props);
              card.hass = hass;
              host.append(card);
              return card;
            });
            document.body.append(host);
            const snapshot = freeze({
              ...hass,
              states: {
                ...states,
                [entity]: {
                  ...state,
                  attributes: { ...state.attributes, temperature: 37 },
                },
              },
            });
            const update = document.createElement("button");
            update.id = "fixture-send-update";
            update.textContent = "Update only the first fixture card";
            update.onclick = () => {
              pair[0].hass = snapshot;
            };
            host.append(update);
          }
          return view.childElementCount;
        },
        {
          cards: [...byType.values()],
          dark,
          themed,
          pairFixtures,
          testIsolation,
        },
      );
      assert.equal(mounted, byType.size, `${viewConfig.path} gallery ${width}`);
      await page.waitForFunction(() =>
        Array.from(document.querySelectorAll("main > *")).every(
          (element) => element.shadowRoot?.children.length,
        ),
      );
      await page.waitForFunction(() => {
        function ready(root: Document | ShadowRoot | HTMLElement): boolean {
          return (
            Array.from(root.querySelectorAll("link[rel=stylesheet]")).every(
              (link) => Boolean((link as HTMLLinkElement).sheet),
            ) &&
            Array.from(root.querySelectorAll("*")).every(
              (node) => !node.shadowRoot || ready(node.shadowRoot),
            )
          );
        }
        return ready(document.querySelector("main")!);
      });
      if (viewConfig.path === "home" && [390, 768, 1366].includes(width)) {
        const cards = [
          ["harborline-security-summary", ".card.security"],
          ["harborline-weather", ".card.weather"],
          ["harborline-team-scoreboard", ".card.scoreboard"],
        ] as const;
        for (const [tag, full] of cards) {
          const card = page.locator("main > " + tag);
          assert.equal(
            await card.count(),
            1,
            "Single configuration for " + tag,
          );
          await card.evaluate((el) => {
            const host = el as HTMLElement;
            // Model the real Sections allocation without introducing a second card.
            host.style.display = "block";
            host.style.inlineSize = "min(100%, 175px)";
          });
          const pill = card.locator(".home-status-pill");
          await pill.waitFor({ state: "visible" });
          assert.equal(
            await pill.evaluate((node) => getComputedStyle(node).blockSize),
            "64px",
            "A phone half-width placement uses the compact presentation",
          );
          assert.equal(await card.locator(full).count(), 0);
          await card.evaluate((el) => {
            (el as HTMLElement).style.inlineSize = "min(100%, 344px)";
          });
          await card.locator(full).waitFor({ state: "visible" });
          assert.equal(await card.locator(".home-status-pill").count(), 0);
          const original = [...byType.values()].find(
            (item) => item.type === "custom:" + tag,
          );
          assert(original);
          await card.evaluate((el, config) => {
            (el as LovelaceCard).setConfig({
              ...config,
              compact_max_width: 380,
            });
          }, original);
          await pill.waitFor({ state: "visible" });
          await card.evaluate((el, config) => {
            (el as LovelaceCard).setConfig({
              ...config,
              compact_max_width: 380,
              compact: false,
            });
          }, original);
          await card.locator(full).waitFor({ state: "visible" });
          await card.evaluate((el, config) => {
            (el as LovelaceCard).setConfig({ ...config, compact: true });
          }, original);
          await pill.waitFor({ state: "visible" });
          await card.evaluate((el, config) => {
            (el as LovelaceCard).setConfig(config);
          }, original);
          await card.locator(full).waitFor({ state: "visible" });
          await card.evaluate((el) => {
            const host = el as HTMLElement;
            host.style.removeProperty("inline-size");
            host.style.removeProperty("display");
          });
          const measuredWidth = await card.evaluate(
            (el) =>
              (el.shadowRoot?.querySelector("harborline-weather") ?? el)
                .clientWidth,
          );
          await card
            .locator(measuredWidth <= 280 ? ".home-status-pill" : full)
            .waitFor({ state: "visible" });
        }
      }
      // Check the actual shared shells, not merely registered custom elements.
      if ([390, 1366].includes(width))
        await checkSharedShellStyles(
          page.locator("main"),
          viewConfig.path + " " + width + " " + (dark ? "dark" : "light"),
          viewConfig.path !== "weather",
        );
      const surfaces = page.locator(
        "main ha-card[data-harborline-surface]:visible",
      );
      const measured = await surfaces.evaluateAll((elements) =>
        elements.map((element) => {
          const style = getComputedStyle(element);
          const bounds = element.getBoundingClientRect();
          return {
            surface: element.getAttribute("data-harborline-surface"),
            radius: style.borderTopLeftRadius,
            width: bounds.width,
            right: bounds.right,
            left: bounds.left,
            padding: style.padding,
          };
        }),
      );
      for (const entry of measured) {
        assert(
          entry.width > 0 && entry.left >= -2 && entry.right <= width + 2,
          viewConfig.path + " card overflows " + JSON.stringify(entry),
        );
        if (entry.surface === "standard")
          assert.equal(
            entry.radius,
            themed ? "22px" : "17px",
            viewConfig.path + " standard radius",
          );
      }
      const actions = await page
        .locator("main [data-harborline-card] .card-surface__trigger:visible")
        .evaluateAll((elements) =>
          elements.map((node) => {
            const style = getComputedStyle(node);
            return {
              geometry: [style.width, style.height, style.borderRadius],
              surface: node
                .closest("ha-card[data-harborline-card]")
                ?.getAttribute("data-harborline-surface"),
              coarse: matchMedia("(pointer: coarse)").matches,
            };
          }),
        );
      for (const action of actions) {
        // Compact pills reserve a 44px disclosure target independently of input
        // modality so their title-aligned chevron retains the same hit area.
        const detailTarget =
          action.surface === "pill" || action.coarse ? "44px" : "34px";
        assert.deepEqual(
          action.geometry,
          [detailTarget, detailTarget, "8px"],
          `${viewConfig.path} ${width} ${dark ? "dark" : "light"} ${themed ? "themed" : "stock"} ${action.surface} ${action.coarse ? "coarse" : "fine"} shared details action`,
        );
      }
      if (viewConfig.path === "home" && width === 390 && !dark && !themed) {
        const hero = page
          .locator('main [data-harborline-surface="hero"]:visible')
          .first();
        await page.emulateMedia({ forcedColors: "active" });
        assert.equal(
          await hero.evaluate((node) => getComputedStyle(node).backgroundImage),
          "none",
        );
        await page.emulateMedia({ forcedColors: "none" });
      }
      if (visualProof && [390, 1366].includes(width)) {
        await page.screenshot({
          path: resolve(
            visualProof,
            viewConfig.path +
              "-" +
              width +
              "-" +
              (dark ? "dark" : "light") +
              "-" +
              (themed ? "harborline" : "default") +
              ".png",
          ),
          animations: "disabled",
          fullPage: true,
        });
      }
      if (testIsolation) {
        const first = page.locator("#weather-first #content .wx-main-temp");
        const second = page.locator("#weather-second #content .wx-main-temp");
        await first.waitFor({ state: "visible" });
        await second.waitFor({ state: "visible" });
        const original = await second.innerText();
        assert.equal(await first.innerText(), original);
        assert.equal(Number.parseFloat(original), 7);
        await page.locator("#fixture-send-update").click();
        await page.waitForFunction(() => {
          const host = document.querySelector("#weather-first")?.shadowRoot;
          return host
            ?.querySelector("#content .wx-main-temp")
            ?.textContent?.startsWith("37");
        });
        assert.equal(await second.innerText(), original);
        const firstCard = page.locator("#weather-first");
        const secondCard = page.locator("#weather-second");
        const trigger = firstCard.getByRole("button", {
          name: "Weather Details",
          exact: true,
        });
        await trigger.click();
        const drawer = firstCard.getByRole("dialog");
        await drawer.waitFor({ state: "visible" });
        assert.equal(await secondCard.getByRole("dialog").count(), 0);
        await page.keyboard.press("Escape");
        await drawer.waitFor({ state: "hidden" });
        console.log(
          "PASS shared frozen fixture inputs and independent HA updates",
        );
      }
      if (viewConfig.path === "security") {
        const arm = page.getByRole("button", { name: /Arm stay/ }).first();
        assert(
          await arm.isDisabled(),
          "No-code fixture must not arm the alarm",
        );
      }
      if (viewConfig.path === "appliances") {
        for (const name of ["Demo washer", "Demo dryer", "Demo dishwasher"]) {
          await page
            .locator("main")
            .getByRole("button", { name: `Open ${name} details`, exact: true })
            .click();
          const dialog = page.getByRole("dialog", { name, exact: true });
          await dialog.waitFor({ state: "visible" });
          assert.equal(
            await dialog
              .getByRole("button", { name: /^(Start|Pause|Resume)$/ })
              .count(),
            0,
            `${name}: no remote control on unavailable fixture`,
          );
          await page.keyboard.press("Escape");
          await dialog.waitFor({ state: "hidden" });
        }
      }
      if (pairFixtures) {
        await page.waitForFunction(() =>
          Array.from(
            document.querySelectorAll("#ownership-twins > :not(button)"),
          ).every((element) => element.shadowRoot?.children.length),
        );
        const configs = [...byType.values()];
        const probes = configs.flatMap<{
          index: number;
          labels: (string | RegExp)[];
        }>((config, index) => {
          const card = String(config.type).slice(7);
          if (card === "harborline-security-alarm")
            return [{ index, labels: ["Armed home", "Triggered"] }];
          if (card === "harborline-appliances")
            return [
              {
                index,
                labels: ["First fixture program", "Second fixture program"],
              },
            ];
          if (card === "harborline-climate")
            return [{ index, labels: [/^28(?:\.0)?\s*°/, /^29(?:\.0)?\s*°/] }];
          return [];
        });
        for (const change of [0, 1]) {
          await page.locator("#ownership-update").click();
          for (const { index, labels } of probes) {
            await page
              .locator(`#ownership-first-${index}`)
              .getByText(labels[change], { exact: true })
              .first()
              .waitFor();
            assert.equal(
              await page
                .locator(`#ownership-twin-${index}`)
                .getByText(labels[change], { exact: true })
                .count(),
              0,
              `Sibling ${configs[index].type} received another card's update`,
            );
          }
        }
        const washerIndex = configs.findIndex((card) => card.kind === "washer");
        if (washerIndex >= 0) {
          const first = page.locator(`#ownership-first-${washerIndex}`);
          const twin = page.locator(`#ownership-twin-${washerIndex}`);
          await first.getByText("Hot", { exact: true }).waitFor();
          await twin.getByText("Washing", { exact: true }).waitFor();
          assert.equal(
            await twin.getByText("Hot", { exact: true }).count(),
            0,
            "Same entity and run timestamp must not share recovered washer settings",
          );
        }
        if (viewConfig.path === "weather") {
          const chart = (index: number) =>
            page.locator(`#station-cache-${index} .wx-mini-line`);
          for (const index of [0, 1, 2]) await chart(index).waitFor();
          assert.equal(
            await page
              .locator("#station-cache-probe")
              .getAttribute("data-requests"),
            "2",
            "Identical snapshots on one connection share a request but another connection must fetch its own history",
          );
          const pathY = async (index: number) =>
            (await chart(index).getAttribute("d"))?.match(/,[0-9.]+/g);
          assert.deepEqual(await pathY(0), await pathY(1));
          assert.notDeepEqual(await pathY(0), await pathY(2));
          console.log("PASS Station history cache isolation by HA connection");
        }
        console.log(
          "PASS fixture ownership pairs",
          viewConfig.path,
          configs.length,
          "variants;",
          probes.length,
          "own-entity markers",
        );
      }
      assert.deepEqual(
        missing,
        [],
        `${viewConfig.path} gallery missing assets`,
      );
      assert.deepEqual(errors, [], `${viewConfig.path} gallery runtime errors`);
      console.log(
        "PASS full gallery",
        viewConfig.path,
        width,
        dark ? "dark" : "light",
        mounted,
        "card configs",
      );
      await page.close();
    }
  }
  assert(
    coverage.size >= 20,
    `Expected all baseline variants, got ${coverage.size}`,
  );
  console.log(
    "PASS gallery coverage",
    coverage.size,
    "card type/presentation combinations",
  );
  if (process.env.HARBORLINE_WIKI_ARTIFACTS) {
    const { captureWikiGallery } = await import("./wiki-gallery.ts");
    await captureWikiGallery(
      browser,
      origin,
      process.env.HARBORLINE_WIKI_ARTIFACTS,
    );
  }
}
let browser: Browser | undefined;
try {
  if (engines.chromium) {
    browser = await chromium.launch({
      executablePath: process.env.HARBORLINE_CHROMIUM || undefined,
    });
    await runChromiumSuite(browser);
  } else {
    assert(engines.webkit);
    await runWebKitSuite();
  }
} finally {
  await browser?.close();
  await new Promise<void>((done, fail) =>
    server.close((error) => (error ? fail(error) : done())),
  );
}
