/** Verify only one packaged artifact is available, without the suite or a theme. */
import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { unzipSync } from "fflate";
import { chromium } from "playwright";
import type { Browser } from "playwright";
import {
  stationWeatherArtifact,
  weatherBrowserArtifacts,
} from "../scripts/package-card.ts";
import type { HomeAssistant, LovelaceCard } from "../src/types.js";

const fixtures = new Map(
  await Promise.all(
    weatherBrowserArtifacts.map(
      async (artifact) =>
        [
          artifact.tag,
          {
            artifact,
            archive: unzipSync(await readFile("release/" + artifact.file)),
          },
        ] as const,
    ),
  ),
);
const server = createServer((request, response) => {
  const [key, ...segments] = new URL(
    request.url ?? "/",
    "http://localhost",
  ).pathname
    .split("/")
    .slice(1);
  const fixture = fixtures.get(
    key as (typeof weatherBrowserArtifacts)[number]["tag"],
  );
  if (!fixture) {
    response.writeHead(404).end();
    return;
  }
  const { artifact, archive } = fixture;
  const path = segments.join("/");
  if (!path) {
    response.setHeader("Content-Type", "text/html");
    response.end(
      `<!doctype html><meta name="viewport" content="width=device-width"><main></main><script type="module" src="./${artifact.entry}"></script>`,
    );
    return;
  }
  const bytes = Object.hasOwn(archive, path) ? archive[path] : undefined;
  if (!bytes) {
    response.writeHead(404).end();
    return;
  }
  response.setHeader(
    "Content-Type",
    path.endsWith(".css") ? "text/css" : "text/javascript",
  );
  response.end(bytes);
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert(address && typeof address === "object");
const origin = "http://127.0.0.1:" + address.port;
let browser: Browser | undefined;
try {
  browser = await chromium.launch({
    executablePath: process.env.HARBORLINE_CHROMIUM || undefined,
  });
  for (const artifact of weatherBrowserArtifacts) {
    const affected =
      artifact.tag === "harborline-weather-rain" ||
      artifact === stationWeatherArtifact ||
      artifact.tag === "harborline-weather-details" ||
      artifact.tag === "harborline-air-quality" ||
      artifact.tag === "harborline-weather-history";
    const caseMatrix = (["light", "dark"] as const).flatMap((colorScheme) =>
      affected
        ? (artifact.tag === "harborline-weather-details" ||
          artifact.tag === "harborline-air-quality" ||
          artifact.tag === "harborline-weather"
            ? [
                { width: 320 },
                { width: 390 },
                { width: 1366 },
                { width: 1366, cardWidth: 320 },
              ]
            : [{ width: 390 }, { width: 1366 }]
          ).flatMap(({ width, cardWidth }) =>
            [false, true].map((themed) => ({
              colorScheme,
              width,
              themed,
              cardWidth,
            })),
          )
        : [
            {
              colorScheme,
              width: colorScheme === "dark" ? 390 : 1366,
              themed: false,
              cardWidth: undefined,
            },
          ],
    );
    for (const { colorScheme, width, themed, cardWidth } of caseMatrix) {
      const page = await browser.newPage({
        viewport: { width, height: 850 },
        colorScheme,
        hasTouch: artifact.tag === "harborline-air-quality" && width <= 390,
      });
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("response", (r) => {
        if (r.status() >= 400) errors.push(r.status() + " " + r.url());
      });
      await page.route("**/*", (route) => {
        if (new URL(route.request().url()).origin === origin)
          return route.continue();
        errors.push("Non-local request: " + route.request().url());
        return route.abort();
      });
      await page.addInitScript(() => {
        const registry = customElements.define.bind(customElements);
        const names: string[] = [];
        Object.defineProperty(window, "registeredByFixture", { value: names });
        customElements.define = (name, implementation, options) => {
          registry(name, implementation, options);
          names.push(name);
        };
      });
      await page.goto(origin + "/" + artifact.tag + "/");
      await page.waitForFunction(
        (tag) => Boolean(customElements.get(tag)),
        artifact.tag,
      );
      const registered = await page.evaluate(
        () =>
          (window as unknown as { registeredByFixture: string[] })
            .registeredByFixture,
      );
      assert.deepEqual(registered, [artifact.tag]);
      const isCurrent = artifact === stationWeatherArtifact;
      if (isCurrent) {
        const editor = await page.evaluate((tag) => {
          const ctor = customElements.get(tag) as CustomElementConstructor & {
            getConfigElement?: () => HTMLElement;
          };
          return ctor.getConfigElement?.().localName;
        }, artifact.tag);
        assert.equal(editor, "harborline-normalized-editor");
      }
      await page.evaluate(
        ({ tag, dark, themed, cardWidth }) => {
          if (themed) {
            for (const [name, value] of Object.entries({
              "--harborline-radius-card": "22px",
              "--ha-card-background": dark ? "#1b283a" : "#fffdfa",
              "--primary-text-color": dark ? "#f5f3ee" : "#17263a",
              "--secondary-text-color": dark ? "#bfcee0" : "#4b5c74",
              "--harborline-drawer-surface": dark ? "#142135" : "#f6f8fc",
              "--harborline-drawer-raised": dark ? "#1a2a40" : "#e8eff7",
              "--harborline-drawer-ink": dark ? "#eff4fb" : "#132740",
              "--harborline-drawer-muted": dark ? "#b6c3d3" : "#485f79",
              "--harborline-drawer-line": dark ? "#384b65" : "#b7cade",
              "--harborline-drawer-accent": dark ? "#8bc7ff" : "#1b5e9b",
            }))
              document.documentElement.style.setProperty(name, value);
          }
          const card = document.createElement(tag) as LovelaceCard;
          if (cardWidth)
            document.querySelector("main")!.style.width = cardWidth + "px";
          const id = "weather.harborline_example_weather";
          const speed = "sensor.harborline_example_wind_speed";
          const gust = "sensor.harborline_example_wind_gust";
          const lull = "sensor.harborline_example_wind_lull";
          const bearing = "sensor.harborline_example_wind_bearing";
          const cardinal = "sensor.harborline_example_wind_cardinal";
          const humidity = "sensor.harborline_example_humidity";
          const dew = "sensor.harborline_example_dew_point";
          const pressure = "sensor.harborline_example_pressure";
          const rainToday = "sensor.harborline_example_rain_today";
          const pressureTrend = "sensor.harborline_example_pressure_trend";
          const wind =
            tag === "harborline-weather-details" ||
            tag === "harborline-weather-history";
          const readings = {
            wind_speed: speed,
            wind_gust: gust,
            wind_lull: lull,
            wind_direction: bearing,
            wind_cardinal: cardinal,
            ...(tag === "harborline-weather-history"
              ? { sea_level_pressure: pressure }
              : {}),
          };
          card.setConfig(
            Object.freeze({
              entity: id,
              presentation:
                tag === "harborline-weather-details" ? "wind" : undefined,
              ambient_motion: false,
              title: "Current weather fixture",
              ...(wind ? { entities: readings } : {}),
              ...(tag === "harborline-weather"
                ? {
                    entities: {
                      humidity,
                      dew_point: dew,
                      sea_level_pressure: pressure,
                      precipitation_today: rainToday,
                      pressure_trend: pressureTrend,
                    },
                  }
                : {}),
            }),
          );
          const states = Object.freeze({
            [id]: Object.freeze({
              state: "sunny",
              attributes: Object.freeze({
                temperature: 20,
                temperature_unit: "°C",
                wind_speed: 0.99,
                wind_speed_unit: "kn",
                wind_bearing: 270,
              }),
            }),
            [speed]: Object.freeze({
              state: "1.15",
              attributes: Object.freeze({ unit_of_measurement: "mph" }),
            }),
            [gust]: Object.freeze({
              entity_id: gust,
              state: "1.15",
              last_updated: new Date().toISOString(),
              attributes: Object.freeze({ unit_of_measurement: "mph" }),
            }),
            [lull]: Object.freeze({
              state: "0",
              attributes: Object.freeze({ unit_of_measurement: "mph" }),
            }),
            [bearing]: Object.freeze({ state: "270", attributes: {} }),
            [cardinal]: Object.freeze({ state: "W", attributes: {} }),
            [humidity]: Object.freeze({
              state: "52.6",
              attributes: Object.freeze({ unit_of_measurement: "%" }),
            }),
            [dew]: Object.freeze({
              state: "42.5",
              attributes: Object.freeze({ unit_of_measurement: "°F" }),
            }),
            [pressureTrend]: Object.freeze({ state: "rising", attributes: {} }),
            [rainToday]: Object.freeze({
              state: "0.12",
              attributes: Object.freeze({ unit_of_measurement: "in" }),
            }),
            [pressure]: Object.freeze({
              state: "30.125",
              attributes: Object.freeze({ unit_of_measurement: "inHg" }),
            }),
          });
          const hass: HomeAssistant = {
            states,
            themes: { darkMode: dark },
            config: { time_zone: "UTC", unit_system: { temperature: "°C" } },
            callApi: async <T>(method: string, path: string) => {
              if (
                tag === "harborline-weather" &&
                themed &&
                method === "POST" &&
                path.includes("weather/get_forecasts")
              ) {
                return {
                  [id]: {
                    forecast: [
                      {
                        datetime: new Date().toISOString(),
                        temperature: 25,
                        templow: 15,
                        condition: "sunny",
                      },
                    ],
                  },
                } as T;
              }
              if (
                (wind || tag === "harborline-weather") &&
                method === "GET" &&
                path.startsWith("history/period/")
              ) {
                const ids =
                  new URLSearchParams(path.split("?")[1])
                    .get("filter_entity_id")
                    ?.split(",") ?? [];
                const today = Date.now() - 23 * 3600000;
                return ids.map((entity_id) =>
                  (entity_id === pressure ? [30.09, 30.12] : [0.25, 0.75]).map(
                    (reading, index) => ({
                      entity_id,
                      state: String(reading),
                      attributes: {
                        unit_of_measurement: (
                          states as HomeAssistant["states"]
                        )[entity_id]?.attributes?.unit_of_measurement,
                      },
                      last_changed: new Date(
                        index
                          ? Date.now() - 1000
                          : Math.min(today, Date.now() - 2000),
                      ).toISOString(),
                    }),
                  ),
                ) as T;
              }
              return {} as T;
            },
            callWS: async <T>() => ({}) as T,
            callService: async () => {
              throw Error("Device operation is outside this fixture");
            },
          };
          card.hass = Object.freeze(hass);
          document.querySelector("main")?.append(card);
        },
        { tag: artifact.tag, dark: colorScheme === "dark", themed, cardWidth },
      );
      const checkDividerSpacing = async (selector: string) => {
        const divider = page.locator(selector);
        await divider.waitFor();
        const gaps = await divider.evaluate((element) => {
          const previous = element.previousElementSibling!;
          const firstTop = Math.min(
            ...Array.from(
              element.children,
              (child) => child.getBoundingClientRect().top,
            ),
          );
          const rule = element.getBoundingClientRect();
          return {
            above: rule.top - previous.getBoundingClientRect().bottom,
            below:
              firstTop -
              rule.top -
              parseFloat(getComputedStyle(element).borderTopWidth),
          };
        });
        assert(
          gaps.above >= 6 &&
            gaps.above <= 10 &&
            gaps.below >= 6 &&
            gaps.below <= 10 &&
            Math.abs(gaps.above - gaps.below) <= 2,
          selector + " balanced divider spacing: " + JSON.stringify(gaps),
        );
      };
      if (isCurrent) {
        const temp = page.locator(".wx-main-temp");
        await temp.waitFor({ state: "visible" });
        assert.equal(Number.parseFloat(await temp.innerText()), 20);
      } else {
        await page
          .locator(artifact.tag + " ha-card")
          .first()
          .waitFor({ state: "visible" });
      }
      if (isCurrent) {
        const calm = page.locator(
          '.wx-condition-wind[aria-label="Wind: calm"]',
        );
        await calm.waitFor();
        assert.equal((await calm.innerText()).trim(), "Calm");
        assert.equal(await calm.locator(".wx-wind-icon").count(), 1);
        assert.equal(
          await page.locator(".wx-rain-context .wx-rain-icon").count(),
          1,
        );
        const spark = page.getByRole("img", {
          name: "Sea-level pressure over 24 hours",
        });
        await spark.waitFor({ state: "visible" });
        assert.match(
          (await spark.locator("path").getAttribute("d")) ?? "",
          /M.*L/,
        );
        assert.equal(
          await spark.evaluate((svg) => svg.closest("strong")?.textContent),
          "30.13 inHg ↑",
        );
        assert(
          await spark.evaluate((svg) => {
            const row = svg.closest("strong")!;
            const box = svg.getBoundingClientRect();
            return (
              box.width >= 16 &&
              box.right <= row.getBoundingClientRect().right + 1 &&
              row.scrollWidth <= row.clientWidth + 1
            );
          }),
          "Sparkline fits inline at the allocated width",
        );
        const trigger = page.getByRole("button", {
          name: "Weather Details",
          exact: true,
        });
        await trigger.click();
        const dialog = page.getByRole("dialog");
        await dialog.waitFor({ state: "visible" });
        await dialog.locator('[aria-label="Wind: calm"]').waitFor();
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden" });
        await page.evaluate((tag) => {
          const card = document.querySelector(tag) as LovelaceCard;
          const hass = card.hass!;
          const id = "weather.harborline_example_weather";
          const current = hass.states[id]!;
          card.hass = {
            ...hass,
            states: {
              ...hass.states,
              [id]: {
                ...current,
                attributes: { ...current.attributes, wind_speed: 1 },
              },
            },
          };
        }, artifact.tag);
        const atThreshold = page.locator(
          '.wx-condition-wind[aria-label="Wind 1.0 kn W"]',
        );
        await atThreshold.waitFor();
        // Keep the measured trend and the same Recorder sparkline simultaneously.
        const originalPath = await spark.locator("path").getAttribute("d");
        for (const [state, arrow] of [
          ["steady", "→"],
          ["falling", "↓"],
          ["rising", "↑"],
        ] as const) {
          await page.evaluate(
            ({ tag, state }) => {
              const card = document.querySelector(tag) as LovelaceCard;
              const hass = card.hass!;
              const id = "sensor.harborline_example_pressure_trend";
              card.hass = {
                ...hass,
                states: {
                  ...hass.states,
                  [id]: { ...hass.states[id]!, state },
                },
              };
            },
            { tag: artifact.tag, state },
          );
          await page
            .locator(".wx-condition-data .wx-reading strong")
            .filter({ hasText: "30.13 inHg " + arrow })
            .waitFor();
          assert.equal(
            await spark.locator("path").getAttribute("d"),
            originalPath,
          );
          assert(
            await spark.evaluate((svg) => {
              const row = svg.closest("strong")!;
              return (
                svg.getBoundingClientRect().width >= 16 &&
                row.scrollWidth <= row.clientWidth + 1
              );
            }),
          );
        }
      }
      if (isCurrent) {
        const labels = page.locator(
          "#content .wx-condition-data .wx-reading span",
        );
        const values = page.locator(
          "#content .wx-condition-data .wx-reading strong",
        );
        const icons = page.locator("#content .wx-condition-data .wx-line-icon");
        const expectedLabels = ["Humidity", "Dew point", "Sea-level pressure"];
        const expectedValues = ["53%", "43°F", "30.13 inHg ↑"];
        assert.deepEqual(await labels.allTextContents(), expectedLabels);
        assert.deepEqual(await values.allTextContents(), expectedValues);
        assert.equal(await icons.count(), 0, "Default must omit metric icons");
        const metricsFit = () =>
          page.locator("#content .wx-condition-data").evaluate((grid) => {
            const rows = [...grid.querySelectorAll(".wx-reading")];
            return rows.every((row) => {
              const label = row.querySelector("span")!;
              const value = row.querySelector("strong")!;
              return (
                row.scrollWidth <= row.clientWidth + 1 &&
                Math.abs(
                  label.getBoundingClientRect().x -
                    value.getBoundingClientRect().x,
                ) <= 1 &&
                label.getBoundingClientRect().bottom <=
                  value.getBoundingClientRect().top + 1
              );
            });
          });
        assert(
          await metricsFit(),
          "Text-only labels and readings fit their columns",
        );
        await page.evaluate(() => {
          const card = document.querySelector(
            "harborline-weather",
          ) as LovelaceCard;
          card.setConfig({
            entity: "weather.harborline_example_weather",
            title: "Current weather fixture",
            ambient_motion: false,
            show_metric_icons: true,
            entities: {
              humidity: "sensor.harborline_example_humidity",
              dew_point: "sensor.harborline_example_dew_point",
              sea_level_pressure: "sensor.harborline_example_pressure",
              pressure_trend: "sensor.harborline_example_pressure_trend",
            },
          });
        });
        await icons.first().waitFor({ state: "attached" });
        assert.equal(await icons.count(), 3);
        for (const icon of await icons.all())
          assert.equal(await icon.getAttribute("aria-hidden"), "true");
        assert.deepEqual(await labels.allTextContents(), expectedLabels);
        assert.deepEqual(await values.allTextContents(), expectedValues);
        assert(await metricsFit(), "Icon opt-in preserves reading alignment");
      } else if (artifact.tag === "harborline-weather-details") {
        await page
          .locator(".wx-mid")
          .getByText("Calm", { exact: true })
          .waitFor();
        assert.equal(await page.locator(".wx-needle").count(), 0);
        assert.equal(await page.locator(".wx-vane").count(), 0);
        await page
          .locator(".wx-reading")
          .filter({ hasText: "Max Gust" })
          .getByText("Calm", { exact: true })
          .waitFor();
        const chart = page.getByRole("img", {
          name: "Wind speed over 6 hours",
        });
        await chart.waitFor();
        const points = (
          await chart.locator(".wx-mini-line").getAttribute("d")
        )?.match(/-?[\d.]+,-?[\d.]+/g);
        assert.equal(points?.length, 2);
        assert.notEqual(
          points?.[0]?.split(",")[1],
          points?.[1]?.split(",")[1],
          "Raw sub-threshold history points still differ vertically",
        );
        await chart.press("End");
        await page
          .getByRole("tooltip")
          .getByText("Calm", { exact: true })
          .waitFor();
        await page.keyboard.press("Escape");
        // Real packaged card: the direction slot must always occupy the same
        // layout area beneath the compass, never above the speed.
        const readWindLayout = () =>
          page.evaluate(() => {
            const root = document.querySelector(
              "harborline-weather-details",
            )!.shadowRoot!;
            const rect = (selector: string) => {
              const element = root.querySelector(selector);
              if (!element) throw Error("Missing wind layout: " + selector);
              const box = element.getBoundingClientRect();
              return {
                y: box.y,
                height: box.height,
                x: box.x,
                width: box.width,
              };
            };
            const card = rect(".wx-wind");
            const direction = rect(".wx-wind-dir");
            const compass = rect(".wx-compass");
            const elements = [
              rect(".wx-mid"),
              rect(".wx-metrics"),
              rect(".wx-mini"),
            ];
            const label = root.querySelector(".wx-wind-dir")!;
            const metrics = Array.from(
              root.querySelectorAll(".wx-metrics .wx-reading span"),
              (metric) => ({
                text: metric.textContent,
                y: metric.getBoundingClientRect().y,
              }),
            );
            return {
              metrics,
              card,
              direction,
              compass,
              elements,
              text: label.textContent,
              hidden: label.getAttribute("aria-hidden"),
              scrollWidth: label.scrollWidth,
              clientWidth: label.clientWidth,
              scrollHeight: label.scrollHeight,
              clientHeight: label.clientHeight,
            };
          });
        const updateWind = (state: string, cardinal: string, bearing: string) =>
          page.evaluate(
            ({ state, cardinal, bearing }) => {
              const card = document.querySelector(
                "harborline-weather-details",
              ) as LovelaceCard;
              const hass = card.hass!;
              const prefix = "sensor.harborline_example_wind_";
              const next = { ...hass.states };
              for (const [suffix, value] of [
                ["speed", state],
                ["bearing", bearing],
                ["cardinal", cardinal],
              ] as const) {
                const key = prefix + suffix;
                next[key] = { ...next[key]!, state: value };
              }
              card.hass = { ...hass, states: next };
            },
            { state, cardinal, bearing },
          );
        const calmLayout = await readWindLayout();
        assert.deepEqual(
          calmLayout.metrics.map((metric) => metric.text),
          ["Lull", "Gust", "Max Gust"],
          "Wind metric reading order",
        );
        assert(calmLayout.metrics[0]!.y < calmLayout.metrics[1]!.y);
        assert(calmLayout.metrics[1]!.y < calmLayout.metrics[2]!.y);
        assert.equal(calmLayout.text, "");
        assert.equal(calmLayout.hidden, "true");
        assert(
          calmLayout.direction.y >=
            calmLayout.compass.y + calmLayout.compass.height,
        );
        assert(calmLayout.elements[0]!.y < calmLayout.direction.y);
        for (const [state, cardinal, bearing, speedText, label] of [
          ["1.16", "W", "270", "1.2 mph", "From W · 270°"],
          ["2.4606299", "SE", "130", "2.5 mph", "From SE · 130°"],
          ["9.2", "WNW", "293", "9.2 mph", "From WNW · 293°"],
          ["4.3", "N", "354", "4.3 mph", "From N · 354°"],
          ["4.3", "N", "360", "4.3 mph", "From N · 0°"],
          ["4", "unknown", "unavailable", "4.0 mph", "Direction unavailable"],
          ["1.15", "WNW", "293", "Calm", ""],
        ] as const) {
          await updateWind(state, cardinal, bearing);
          await page
            .locator(".wx-mid")
            .getByText(speedText, { exact: true })
            .waitFor();
          const layout = await readWindLayout();
          assert.equal(layout.text, label);
          assert.equal(layout.hidden, label ? null : "true");
          assert(layout.scrollWidth <= layout.clientWidth);
          assert(layout.scrollHeight <= layout.clientHeight);
          assert.deepEqual(layout.card, calmLayout.card);
          assert.deepEqual(layout.direction, calmLayout.direction);
          assert.deepEqual(layout.compass, calmLayout.compass);
          assert.deepEqual(layout.elements, calmLayout.elements);
          assert.deepEqual(layout.metrics, calmLayout.metrics);
          const visibleVane = Boolean(label && bearing !== "unavailable");
          assert.equal(
            await page.locator(".wx-needle").count(),
            visibleVane ? 1 : 0,
          );
          assert.equal(
            await page.locator(".wx-vane").count(),
            visibleVane ? 1 : 0,
          );
          if (visibleVane) {
            const vane = page.locator(".wx-vane");
            assert.equal(
              await vane.getAttribute("transform"),
              `rotate(${Number(bearing) % 360} 57 57)`,
            );
            assert.equal(await vane.locator(".wx-vane-tail").count(), 1);
            assert.equal(await vane.locator(".wx-vane-shaft").count(), 1);
            assert.equal(await vane.locator(".wx-vane-hub").count(), 1);
            // The group is transformed as one object: head and tail can never drift.
            const proof = await vane.evaluate((g) => {
              const head = g.querySelector(".wx-needle")!;
              const tail = g.querySelector(".wx-vane-tail")!;
              const hub = g.querySelector(".wx-vane-hub")!;
              const a = head.getBoundingClientRect(),
                b = tail.getBoundingClientRect(),
                c = hub.getBoundingClientRect();
              const dx = a.x + a.width / 2 - (c.x + c.width / 2),
                dy = a.y + a.height / 2 - (c.y + c.height / 2);
              const tx = b.x + b.width / 2 - (c.x + c.width / 2),
                ty = b.y + b.height / 2 - (c.y + c.height / 2);
              return {
                opposite: dx * tx + dy * ty < 0,
                headFill: getComputedStyle(head).fill,
                tailFill: getComputedStyle(tail).fill,
              };
            });
            assert(
              proof.opposite,
              "Source tip and downwind tail occupy opposite sides of the hub",
            );
            assert.equal(proof.headFill, proof.tailFill);
            assert.notEqual(proof.tailFill, "none");
          }
        }
        // Exercise the same packaged Weather Details element in its Sky
        // presentation, using fixed HA sun timestamps crossing midnight.
        await page.clock.setFixedTime(new Date("2026-12-24T20:45:00Z"));
        await page.evaluate(() => {
          const card = document.querySelector(
            "harborline-weather-details",
          ) as unknown as LovelaceCard;
          const sun = "sun.harborline_example_daylight";
          const illuminance = "sensor.harborline_example_illuminance";
          const sunrise = "2026-12-24T12:21:00Z",
            sunset = "2026-12-24T22:08:00Z";
          card.hass = {
            ...card.hass!,
            config: { ...card.hass!.config, time_zone: "America/New_York" },
            states: {
              ...card.hass!.states,
              [sun]: {
                state: "above_horizon",
                attributes: {
                  next_rising: "2026-12-25T12:22:00Z",
                  next_setting: sunset,
                },
              },
              [illuminance]: {
                state: "500",
                attributes: { unit_of_measurement: "lx" },
              },
            },
            callApi: async <T>(_method: string, path: string) =>
              (path.includes(encodeURIComponent(sun)) || path.includes(sun)
                ? [
                    [
                      {
                        entity_id: sun,
                        state: "below_horizon",
                        last_updated: "2026-12-24T06:00:00Z",
                        attributes: {
                          next_rising: sunrise,
                          next_setting: sunset,
                        },
                      },
                    ],
                  ]
                : path.includes(illuminance)
                  ? [
                      [
                        {
                          entity_id: illuminance,
                          state: "50",
                          attributes: { unit_of_measurement: "lx" },
                          last_updated: "2026-12-24T09:00:00Z",
                        },
                        {
                          entity_id: illuminance,
                          state: "500",
                          attributes: { unit_of_measurement: "lx" },
                          last_updated: "2026-12-24T20:00:00Z",
                        },
                      ],
                    ]
                  : []) as T,
          };
          card.setConfig({
            presentation: "sky",
            sun_entity: sun,
            entities: { illuminance },
          });
        });
        await page.getByText("Daylight · 9h 47m", { exact: true }).waitFor();
        await page.getByText("1h 23m remaining", { exact: true }).waitFor();
        const progress = page.getByRole("progressbar", {
          name: "Daylight elapsed",
        });
        const percent = Number(await progress.getAttribute("aria-valuenow"));
        assert(percent > 85 && percent < 87);
        assert(
          await page
            .locator(".wx-daylight")
            .evaluate((el) => el.scrollWidth <= el.clientWidth),
        );
        await page
          .getByRole("img", { name: "Illuminance over 24 hours" })
          .waitFor();
        await checkDividerSpacing(".wx-more-sky");
        await checkDividerSpacing(".wx-daylight");
        // Native Recorder excludes Sun event attributes, even on a full
        // history request. Actual adjacent horizon transitions must still
        // yield today's daylight duration after sunset.
        await page.clock.setFixedTime(new Date("2026-12-24T23:30:00Z"));
        await page.evaluate(() => {
          const card = document.querySelector(
            "harborline-weather-details",
          ) as unknown as LovelaceCard;
          const hass = card.hass!;
          const sun = "sun.harborline_example_daylight";
          const sunrise = "2026-12-24T12:21:00Z";
          const sunset = "2026-12-24T22:08:00Z";
          card.hass = {
            ...hass,
            states: {
              ...hass.states,
              [sun]: {
                state: "below_horizon",
                attributes: {
                  next_rising: "2026-12-25T12:22:00Z",
                  next_setting: "2026-12-25T22:08:00Z",
                },
              },
            },
            callApi: async <T>(_method: string, path: string) =>
              ((path.includes(sun) || path.includes(encodeURIComponent(sun))) &&
              new URLSearchParams(path.split("?")[1]).get(
                "significant_changes_only",
              ) === "0"
                ? [
                    [
                      {
                        entity_id: sun,
                        state: "below_horizon",
                        last_updated: "2026-12-24T12:14:00Z",
                        attributes: { friendly_name: "Sun" },
                      },
                      {
                        entity_id: sun,
                        state: "above_horizon",
                        last_changed: sunrise,
                        last_updated: sunrise,
                        attributes: { friendly_name: "Sun" },
                      },
                      {
                        entity_id: sun,
                        state: "above_horizon",
                        last_changed: sunrise,
                        last_updated: "2026-12-24T22:01:00Z",
                        attributes: { friendly_name: "Sun" },
                      },
                      {
                        entity_id: sun,
                        state: "below_horizon",
                        last_changed: sunset,
                        last_updated: sunset,
                        attributes: { friendly_name: "Sun" },
                      },
                    ],
                  ]
                : []) as T,
          };
        });
        await page.getByText("After sunset", { exact: true }).waitFor();
        await page.getByText("Daylight · 9h 47m", { exact: true }).waitFor();
        assert.equal(await progress.getAttribute("aria-valuenow"), "100.00");
        await checkDividerSpacing(".wx-more-sky");
        await checkDividerSpacing(".wx-daylight");
      } else if (artifact.tag === "harborline-weather-rain") {
        await checkDividerSpacing(".wx-strikes");
      } else if (artifact.tag === "harborline-air-quality") {
        // Exercise the independent packaged AQI presentation without Recorder
        // or a real provider; missing/stale observations may not look Good.
        await page.evaluate(() => {
          const card = document.querySelector(
            "harborline-air-quality",
          ) as LovelaceCard;
          const hass = card.hass!;
          const key = "sensor.harborline_example_outdoor_aqi";
          const stamp = new Date().toISOString();
          card.setConfig({
            type: "custom:harborline-air-quality",
            aqi_standard: "us",
            aqi_entity: key,
            pm25_entity: "sensor.harborline_example_pm25",
            pm10_entity: "sensor.harborline_example_pm10",
            ozone_entity: "sensor.harborline_example_ozone",
            reporting_station_entity:
              "sensor.harborline_example_reporting_station",
            pollutants_estimated: true,
            observations_preliminary: true,
            show_source: false,
          });
          card.hass = {
            ...hass,
            states: {
              ...hass.states,
              [key]: {
                entity_id: key,
                state: "42",
                attributes: {
                  device_class: "aqi",
                  time: stamp,
                  attribution: "Example regional provider",
                },
                last_changed: stamp,
                last_updated: stamp,
              },
              ...Object.fromEntries(
                [
                  ["pm25", "2.7", "pm25", "µg/m³"],
                  ["pm10", "5", "pm10", "µg/m³"],
                  ["ozone", "0.028", "ozone", "ppm"],
                  ["reporting_station", "Example County", "", ""],
                ].map(([key, value, device_class, unit_of_measurement]) => {
                  const entity_id = "sensor.harborline_example_" + key;
                  return [
                    entity_id,
                    {
                      entity_id,
                      state: value,
                      attributes: { device_class, unit_of_measurement },
                      last_changed: stamp,
                      last_updated: stamp,
                    },
                  ];
                }),
              ),
            },
          };
        });
        const gauge = page.getByRole("img", { name: "US AQI 42, Good" });
        await gauge.waitFor();
        assert.equal(await gauge.locator("[data-aqi-level]").count(), 6);
        const gaugeBox = await gauge.boundingBox();
        assert(
          gaugeBox && gaugeBox.height >= 24 && gaugeBox.width >= 200,
          "AQI scale spans the card rather than a compact circular gauge",
        );
        const levels = gauge.locator("[data-aqi-level]");
        assert.equal(await levels.nth(0).getAttribute("aria-current"), "true");
        assert.equal(
          await levels.nth(0).getAttribute("style"),
          "--wx-aq-marker:84.00%",
        );
        const opacity = await levels.evaluateAll((segments) =>
          segments.map((segment) =>
            Number(
              getComputedStyle(segment.querySelector(".wx-aq-band")!).opacity,
            ),
          ),
        );
        assert.equal(opacity[0], 1);
        assert(opacity.slice(1).every((o) => o > 0 && o < 1));
        await page
          .getByText("Estimated concentrations", { exact: true })
          .waitFor();
        for (const label of [
          "Fine particles (PM2.5)",
          "Inhalable particles (PM10)",
          "Ozone (O₃)",
        ])
          await page.getByText(label, { exact: true }).waitFor();
        for (const text of ["2.7 µg/m³", "5 µg/m³", "0.028 ppm"])
          await page.getByText(text, { exact: true }).waitFor();
        await page.getByText(/^Observed /).waitFor();
        assert.equal(
          await page.getByText("Preliminary", { exact: true }).count(),
          0,
        );
        assert.equal(
          await page
            .getByText("Example regional provider", { exact: true })
            .count(),
          0,
        );
        const details = page.getByRole("button", {
          name: "Air Quality Details",
        });
        await details.press("Enter");
        const drawer = page.getByRole("dialog");
        await drawer.waitFor({ state: "visible" });
        assert.equal(await drawer.locator(".wx-aq-level").count(), 6);
        assert.equal(
          await drawer
            .locator(".wx-aq-level[aria-current=true]")
            .getByText("Good", { exact: true })
            .count(),
          1,
        );
        await drawer
          .getByText("Example regional provider", { exact: true })
          .waitFor();
        await drawer.getByText("Example County", { exact: true }).waitFor();
        await drawer
          .getByText("Observations are preliminary and may change.", {
            exact: true,
          })
          .waitFor();
        await page.keyboard.press("Escape");
        await drawer.waitFor({ state: "hidden" });
        if (width <= 390) await details.tap();
        else await details.click();
        await drawer.waitFor({ state: "visible" });
        await page.keyboard.press("Escape");
        await drawer.waitFor({ state: "hidden" });
        assert(
          await page
            .locator(".wx-aq")
            .evaluate((el) => el.scrollWidth <= el.clientWidth),
        );
        for (const [value, category, level, marker] of [
          [0, "Good", 0, "0.00%"],
          [50, "Good", 0, "100.00%"],
          [51, "Moderate", 1, "0.00%"],
          [100, "Moderate", 1, "100.00%"],
          [101, "Unhealthy for Sensitive Groups", 2, "0.00%"],
          [150, "Unhealthy for Sensitive Groups", 2, "100.00%"],
          [151, "Unhealthy", 3, "0.00%"],
          [200, "Unhealthy", 3, "100.00%"],
          [201, "Very Unhealthy", 4, "0.00%"],
          [300, "Very Unhealthy", 4, "100.00%"],
          [301, "Hazardous", 5, "0.00%"],
          [500, "Hazardous", 5, "100.00%"],
        ] as const) {
          await page.evaluate((value) => {
            const card = document.querySelector(
              "harborline-air-quality",
            ) as LovelaceCard;
            const hass = card.hass!;
            const key = "sensor.harborline_example_outdoor_aqi";
            card.hass = {
              ...hass,
              states: {
                ...hass.states,
                [key]: { ...hass.states[key]!, state: String(value) },
              },
            };
          }, value);
          const scale = page.getByRole("img", {
            name: `US AQI ${value}, ${category}`,
          });
          await scale.waitFor();
          assert.equal(await scale.locator("[aria-current=true]").count(), 1);
          const selected = scale.locator("[aria-current=true]");
          assert.equal(
            await selected.getAttribute("data-aqi-level"),
            String(level),
          );
          assert.equal(
            await selected.getAttribute("style"),
            "--wx-aq-marker:" + marker,
          );
        }
        // A locale change retains the exact six ranges and selected category.
        await page.evaluate(() => {
          const card = document.querySelector(
            "harborline-air-quality",
          ) as LovelaceCard;
          const hass = card.hass!;
          card.hass = {
            ...hass,
            language: "cs",
            locale: { ...hass.locale, language: "cs" },
          };
        });
        const localizedScale = page.getByRole("img", {
          name: "Americký AQI 500, Nebezpečná",
        });
        await localizedScale.waitFor();
        assert.equal(
          await localizedScale
            .locator("[aria-current=true]")
            .getAttribute("data-aqi-level"),
          "5",
        );
        await page.getByText(/^Naměřeno /).waitFor();
        await page.evaluate(() => {
          const card = document.querySelector(
            "harborline-air-quality",
          ) as LovelaceCard;
          const hass = card.hass!;
          card.hass = {
            ...hass,
            language: "en",
            locale: { ...hass.locale, language: "en" },
          };
        });
        await page.evaluate(() => {
          const card = document.querySelector(
            "harborline-air-quality",
          ) as LovelaceCard;
          const hass = card.hass!;
          const key = "sensor.harborline_example_outdoor_aqi";
          const entry = hass.states[key]!;
          card.hass = {
            ...hass,
            states: {
              ...hass.states,
              [key]: {
                ...entry,
                attributes: {
                  ...entry.attributes,
                  time: "2020-01-01T00:00:00Z",
                },
              },
            },
          };
        });
        await page
          .getByText("No recent verified US AQI observation", { exact: true })
          .waitFor();
        assert.equal(await page.locator(".wx-aq-scale").count(), 0);
        await details.click();
        await drawer.waitFor({ state: "visible" });
        assert.equal(await drawer.locator(".wx-aq-level").count(), 6);
        assert.equal(
          await drawer.locator(".wx-aq-level[aria-current=true]").count(),
          0,
        );
        await page.keyboard.press("Escape");
        await drawer.waitFor({ state: "hidden" });
      } else if (artifact.tag === "harborline-weather-history") {
        await page
          .getByRole("button", { name: "Wind & Gusts", exact: true })
          .click();
        await page
          .locator(".wx-legend-0")
          .getByText("Calm", { exact: true })
          .waitFor();
        await page
          .locator(".wx-legend-1")
          .getByText("Calm", { exact: true })
          .waitFor();
        const chart = page.getByRole("img", {
          name: "Wind & Gusts · last 24 hours",
        });
        await chart.waitFor();
        await chart.press("End");
        assert.equal(
          await page
            .getByRole("tooltip")
            .getByText("Calm", { exact: true })
            .count(),
          2,
        );
        await page
          .getByRole("button", { name: "Pressure", exact: true })
          .click();
        const pressureSummary = page.locator(".wx-pressure-summary");
        await pressureSummary
          .getByText("30.13 inHg", { exact: true })
          .waitFor();
        await pressureSummary.getByText("Rising", { exact: true }).waitFor();
        await pressureSummary
          .getByText("+0.03 inHg · 24-hour recorded change", { exact: true })
          .waitFor();
        await page
          .getByRole("img", { name: "Pressure · last 24 hours" })
          .waitFor();
        assert(
          await pressureSummary.evaluate(
            (el) => el.scrollWidth <= el.clientWidth,
          ),
        );
        await page
          .getByRole("button", { name: "Wind & Gusts", exact: true })
          .click();
        assert.equal(await pressureSummary.count(), 0);
      }
      const proof = [
        artifact.tag,
        width,
        ...(cardWidth ? [`card ${cardWidth}px`] : []),
        colorScheme,
        themed ? "Harborline fixture palette" : "stock",
      ].join(" ");
      assert.deepEqual(errors, [], proof);
      await page.close();
      console.log("PASS standalone artifact", proof);
    }
  }
} finally {
  await browser?.close();
  await new Promise<void>((done, fail) =>
    server.close((error) => (error ? fail(error) : done())),
  );
}
