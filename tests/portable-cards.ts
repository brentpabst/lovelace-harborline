/** Loopback browser smoke for the actual generated frontend entry, with fictional HA state. */
import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { unzipSync } from "fflate";
import { chromium } from "playwright";
import type { Browser } from "playwright";
import type { HomeAssistant, LovelaceCard } from "../src/types.js";

const { values } = parseArgs({ options: { zip: { type: "string" } } });
const archive = values.zip ? unzipSync(await readFile(values.zip)) : undefined;
const dist = resolve("dist");
const hacs = "/hacsfiles/lovelace-harborline/";
const manual = "/local/harborline-test/";
const server = createServer(async (request, response) => {
  const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
  const prefix = [hacs, manual].find((candidate) => pathname.startsWith(candidate));
  if (!prefix) {
    const entry = pathname.startsWith("/ordinary-dashboard/") ? manual : hacs;
    response.setHeader("Content-Type", "text/html");
    response.end(`<!doctype html><meta name="viewport" content="width=device-width"><main></main><script type="module" src="${entry}harborline.js"></script>`);
    return;
  }
  const file = resolve(dist, pathname.slice(prefix.length));
  if (!file.startsWith(dist + sep)) {
    response.writeHead(404).end();
    return;
  }
  try {
    const asset = pathname.slice(prefix.length);
    const body = archive ? (Object.hasOwn(archive, asset) ? archive[asset] : undefined) : await readFile(file);
    if (!body) { response.writeHead(404).end(); return; }
    response.setHeader("Content-Type", extname(file) === ".css" ? "text/css" : "text/javascript");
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
  [390, false, "default", "#ffffff"], [1366, true, "default", "#202020"],
  [390, true, "other", "#282130"], [1366, false, "other", "#e7efe8"],
  [390, false, "harborline", "#fffdfa"], [1366, true, "harborline", "#1b283a"],
] as const;
const controls = [
  ["View calendar", "Calendar / Home"],
  ["Open security activity", "Activity / Security"],
  ["Weather details", "Weather"],
  ["Open Demo washer details", "Washer / Appliances"],
] as const;
let browser: Browser | undefined;
try {
  browser = await chromium.launch({ executablePath: process.env.HARBORLINE_CHROMIUM || undefined });
  for (const route of ["lovelace-harborline", "ordinary-dashboard"]) {
    for (const [width, dark, palette, color] of matrix) {
      const proof = `${route} ${palette} ${dark ? "dark" : "light"} ${width}`;
      const page = await browser.newPage({
        viewport: { width, height: 850 }, colorScheme: dark ? "dark" : "light", hasTouch: width === 390,
      });
      const errors: string[] = [];
      const missing: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("response", (response) => { if (response.status() >= 400) missing.push(response.url()); });
      await page.route("**/*", (request) => new URL(request.request().url()).origin === origin.origin
        ? request.continue() : request.abort());
      await page.goto(new URL(`/${route}/home`, origin).href);
      await page.evaluate(async ({ dark, color, palette }) => {
        const view = document.querySelector("main");
        if (!view) throw Error("Missing render fixture mount");
        for (const [name, value] of Object.entries({
          "--ha-card-background": color, "--primary-text-color": dark ? "#eeeeee" : "#181818",
          "--secondary-text-color": dark ? "#bbbbbb" : "#444444", "--ha-card-border-radius": "17px",
          "--primary-color": dark ? "#b9d3f9" : "#203a60",
        })) view.style.setProperty(name, value);
        if (palette === "harborline") view.style.setProperty("--harborline-radius-card", "22px");
        const weather = "weather.harborline_example_forecast";
        const contact = "binary_sensor.harborline_example_contact";
        const hass: HomeAssistant = {
          states: {
            [weather]: { state: "sunny", attributes: { temperature: 7, wind_speed: 0 } },
            [contact]: { state: "on", attributes: { device_class: "door" } },
          },
          themes: { darkMode: dark }, config: { time_zone: "UTC", unit_system: { temperature: "°C" } },
          locale: { language: "en" },
          callApi: async <T>() => [] as T,
          callWS: async <T>(message: Record<string, unknown>) => {
            if (message.type !== "history/history_during_period") return {} as T;
            const now = Date.now();
            return { [contact]: [
              { s: "off", lc: new Date(now - 60_000).toISOString() },
              { s: "on", lc: new Date(now - 30_000).toISOString() },
            ] } as T;
          },
          callService: async () => { throw Error("Fixture attempted a device service"); },
        };
        const cards: [string, Record<string, unknown>][] = [
          ["harborline-ui-home-calendar", { entity: "calendar.harborline_example_events" }],
          ["harborline-page", {
            presentation: "security", activity: {
              type: "custom:harborline-security-timeline",
              sources: [{ entity: contact, role: "door", label: "Demo contact" }],
            },
          }],
          ["harborline-weather-feature", { presentation: "glimpse", entity: weather, whole_card_action: true }],
          ["harborline-appliance-cycle-card", {
            kind: "washer", title: "Demo washer", entity: "sensor.harborline_example_washer",
          }],
        ];
        for (const [tag, config] of cards) {
          await customElements.whenDefined(tag);
          const card = document.createElement(tag) as LovelaceCard;
          card.setConfig(config);
          card.hass = hass;
          view.append(card);
        }
      }, { dark, color, palette });
      for (const [button, surface] of controls) {
        const label = `${proof} ${surface}`;
        await page.getByRole("button", { name: button, exact: true }).click();
        const dialog = page.getByRole("dialog").first();
        await dialog.waitFor({ state: "visible" });
        const inline = await dialog.evaluate((item) => ({
          styled: item.classList.contains("harborline-detail-drawer") || item.classList.contains("harborline-appliance-sheet"),
          color: getComputedStyle(item).backgroundColor,
          overflow: item.scrollWidth - item.clientWidth,
        }));
        assert(inline.styled, label);
        const channels = color.slice(1).match(/../g);
        assert(channels);
        assert.equal(inline.color, `rgb(${channels.map((part) => parseInt(part, 16)).join(", ")})`, label);
        assert(inline.overflow <= 2, `${label}: horizontal overflow`);
        if (surface === "Activity / Security") {
          const record = dialog.getByRole("button", { name: /Demo contact opened/i });
          await record.click();
          const details = page.getByRole("dialog", { name: "Demo contact opened", exact: true });
          await details.getByRole("link", { name: /Open HA History/ }).waitFor({ state: "visible" });
          await page.keyboard.press("Escape");
          await details.waitFor({ state: "hidden" });
          await dialog.waitFor({ state: "visible" });
        }
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden" });
      }
      assert.deepEqual(missing, [], `${proof}: missing runtime assets`);
      assert.deepEqual(errors, [], `${proof}: JavaScript errors`);
      await page.close();
      console.log("PASS", proof, "(4 drawers)");
    }
  }
} finally {
  await browser?.close();
  await new Promise<void>((done, fail) => server.close((error) => error ? fail(error) : done()));
}
