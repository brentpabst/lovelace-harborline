import assert from "node:assert/strict";
import type { Browser } from "playwright";
import type { HomeAssistant, LovelaceCard } from "../src/types.js";

/** Full visibility combinations and one logical adaptive instance, in both modes. */
export async function checkWeatherConsolidation(
  browser: Browser,
  url: URL,
  artifactDirectory?: string,
) {
  for (const colorScheme of ["light", "dark"] as const) {
    const page = await browser.newPage({
      viewport: { width: 1366, height: 950 },
      colorScheme,
    });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("response", (response) => {
      if (response.status() >= 400) errors.push(response.url());
    });
    await page.route("**/*", (route) =>
      new URL(route.request().url()).origin === url.origin
        ? route.continue()
        : route.abort(),
    );
    try {
      await page.goto(url.href);
      await page.waitForFunction(() =>
        customElements.get("harborline-weather"),
      );
      await page.evaluate((dark) => {
        const host = document.querySelector("main")!;
        Object.assign(host.style, {
          display: "grid",
          gridTemplateColumns: "repeat(3, 344px)",
          gap: "12px",
        });
        document.documentElement.style.setProperty(
          "--primary-text-color",
          dark ? "#f5f3ee" : "#17263a",
        );
        document.documentElement.style.setProperty(
          "--ha-card-background",
          dark ? "#202020" : "#fff",
        );
        const weather = "weather.harborline_example_conditions";
        const rain = "binary_sensor.harborline_example_raining";
        const summary = "sensor.harborline_example_outlook";
        const hass = {
          states: {
            [weather]: {
              state: "rainy",
              attributes: {
                temperature: 21.3,
                temperature_unit: "°C",
                wind_speed: 9,
                wind_speed_unit: "mph",
                wind_bearing: 270,
              },
            },
            [rain]: { state: "off", attributes: {} },
            [summary]: {
              state: "Clear tomorrow",
              attributes: {
                updated_at: new Date().toISOString(),
                forecast_entity: weather,
                source: "ai_task",
                long_outlook: "Clear tomorrow.",
              },
            },
            "sun.sun": { state: "above_horizon", attributes: {} },
          },
          themes: { darkMode: dark },
          config: { time_zone: "UTC", unit_system: { temperature: "°C" } },
          callApi: async () => ({}),
          callWS: async () => ({}),
          callService: async () => {
            throw Error("No device services in visual fixtures");
          },
        } as unknown as HomeAssistant;
        const mount = (id: string, flags: object) => {
          const card = document.createElement(
            "harborline-weather",
          ) as LovelaceCard;
          card.id = id;
          card.setConfig({
            entity: weather,
            summary_entity: summary,
            binary_entities: { is_raining: rain },
            ambient_motion: false,
            ...flags,
          });
          card.hass = hass;
          host.append(card);
        };
        for (let i = 0; i < 8; i++) {
          mount("case-" + i, {
            show_outlook: Boolean(i & 1),
            show_attributes: Boolean(i & 2),
            show_rain_indicator: Boolean(i & 4),
          });
        }
        mount("adaptive", { responsive: true, show_details: true });
        mount("compact", { compact: true });
        mount("no-details", {
          show_details: false,
          whole_card_action: true,
          details_path: "/fixture/weather",
        });
        mount("no-details-compact", { show_details: false, compact: true });
      }, colorScheme === "dark");
      await page.waitForFunction(() =>
        [...document.querySelectorAll("harborline-weather")].every(
          (card) =>
            Boolean(
              card.shadowRoot?.querySelector(
                ".wx-conditions, .home-status-pill",
              ),
            ) &&
            [
              ...(card.shadowRoot?.querySelectorAll<HTMLLinkElement>("link") ??
                []),
            ].every((link) => Boolean(link.sheet)),
        ),
      );
      const visibility = await page.evaluate(() =>
        Array.from({ length: 8 }, (_, i) => {
          const root = document.querySelector("#case-" + i)!.shadowRoot!;
          const label = root.querySelector(".wx-outlook .eyebrow");
          const text = root.querySelector(".wx-outlook strong");
          return {
            outlook: Boolean(label?.textContent?.includes("What Changes Next")),
            stacked: Boolean(
              label &&
              text &&
              getComputedStyle(label).display === "block" &&
              getComputedStyle(text).display === "block" &&
              label.getBoundingClientRect().bottom <=
                text.getBoundingClientRect().top + 1,
            ),
            attributes: Boolean(root.querySelector(".wx-condition-data")),
            rain: Boolean(
              root
                .querySelector(".wx-rain-context")
                ?.textContent?.includes("No rain detected"),
            ),
            conditionCount: root.querySelectorAll(".wx-conditions").length,
          };
        }),
      );
      for (const [i, row] of visibility.entries()) {
        assert.deepEqual(
          row,
          {
            outlook: Boolean(i & 1),
            stacked: Boolean(i & 1),
            attributes: Boolean(i & 2),
            rain: Boolean(i & 4),
            conditionCount: 1,
          },
          colorScheme + ": case " + i,
        );
      }
      const noDetails = page.locator("#no-details");
      assert.equal(
        await noDetails.locator('button[data-action="weather"]').count(),
        0,
      );
      assert.equal(await noDetails.locator(".card-surface").count(), 0);
      const informationalPill = page.locator(
        "#no-details-compact .home-status-pill",
      );
      assert.equal(
        await informationalPill.locator(".home-pill-arrow").count(),
        0,
      );
      assert.equal(await informationalPill.isEnabled(), false);
      await noDetails.locator(".wx-conditions").click();
      assert.equal(await page.locator("#no-details dialog[open]").count(), 0);
      assert(!page.url().endsWith("/fixture/weather"));
      const adaptive = page.locator("#adaptive");
      assert.equal(await adaptive.locator(".wx-conditions").count(), 1);
      assert.equal(
        await adaptive
          .getByRole("button", { name: "Weather details", exact: true })
          .count(),
        1,
      );
      assert.equal(await page.locator("#compact .home-status-pill").count(), 1);
      await adaptive.evaluate((e) => {
        e.style.width = "175px";
      });
      await adaptive.locator(".home-status-pill").waitFor();
      assert.equal(await page.locator("#adaptive").count(), 1);
      assert.equal(await adaptive.locator(".wx-conditions").count(), 0);
      await adaptive.evaluate((e) => {
        e.style.width = "344px";
      });
      await adaptive.locator(".wx-conditions").waitFor();
      assert.equal(await adaptive.locator(".home-status-pill").count(), 0);
      if (artifactDirectory)
        await page.screenshot({
          path: artifactDirectory + "/weather-" + colorScheme + ".png",
          fullPage: true,
        });
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  }
  await checkWeatherRainTransitions(browser, url, artifactDirectory);
}

/** Exercise the actual card through changing local readings, without private bindings. */
export async function checkWeatherRainTransitions(
  browser: Browser,
  url: URL,
  artifactDirectory?: string,
) {
  for (const colorScheme of ["light", "dark"] as const) {
    for (const [viewport, allocation] of [
      [1366, 650],
      [1366, 344],
      [390, 358],
      [320, 288],
    ]) {
      const page = await browser.newPage({
        viewport: { width: viewport, height: 900 },
        colorScheme,
        hasTouch: viewport < 400,
      });
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.route("**/*", (route) =>
        new URL(route.request().url()).origin === url.origin
          ? route.continue()
          : route.abort(),
      );
      try {
        await page.goto(url.href);
        await page.waitForFunction(() =>
          customElements.get("harborline-weather"),
        );
        await page.evaluate(
          ({ dark, width }) => {
            const weather = "weather.harborline_example_conditions";
            const temp = "sensor.harborline_example_temperature";
            const apparent = "sensor.harborline_example_apparent";
            const rate = "sensor.harborline_example_rain_rate";
            const today = "sensor.harborline_example_rain_today";
            const rainIntensity = "sensor.harborline_example_rain_intensity";
            const raining = "binary_sensor.harborline_example_raining";
            const online = "binary_sensor.harborline_example_station_online";
            const host = document.querySelector("main")!;
            host.style.width = width + "px";
            document.documentElement.style.setProperty(
              "--primary-text-color",
              dark ? "#f5f3ee" : "#17263a",
            );
            document.documentElement.style.setProperty(
              "--ha-card-background",
              dark ? "#202020" : "#fff",
            );
            const card = document.createElement(
              "harborline-weather",
            ) as LovelaceCard;
            card.id = "context-rain";
            card.setConfig({
              entity: weather,
              temperature: temp,
              apparent_temperature: apparent,
              rain: rate,
              rain_today: today,
              rain_intensity: rainIntensity,
              binary_entities: { is_raining: raining, data_available: online },
              show_rain_indicator: true,
              show_outlook: false,
              show_details: false,
            });
            card.hass = {
              states: {
                [weather]: { state: "rainy", attributes: {} },
                [temp]: {
                  state: "49.1",
                  attributes: { unit_of_measurement: "°F" },
                },
                [apparent]: {
                  state: "49.1",
                  attributes: { unit_of_measurement: "°F" },
                },
                [rate]: {
                  state: "0.04",
                  attributes: { unit_of_measurement: "in/h" },
                },
                [today]: {
                  state: "0.12",
                  attributes: { unit_of_measurement: "in" },
                },
                [rainIntensity]: { state: "unknown", attributes: {} },
                [raining]: { state: "on", attributes: {} },
                [online]: { state: "on", attributes: {} },
                "sun.sun": { state: "above_horizon", attributes: {} },
              },
              themes: { darkMode: dark },
              config: { time_zone: "UTC", unit_system: { temperature: "°F" } },
              callApi: async () => ({}),
              callWS: async () => ({}),
              callService: async () => {
                throw Error("No device actions in visual fixtures");
              },
            } as unknown as HomeAssistant;
            host.append(card);
          },
          {
            dark: colorScheme === "dark",
            width: allocation,
          },
        );
        const card = page.locator("#context-rain");
        await page.waitForFunction(() => {
          const root = document.querySelector("#context-rain")?.shadowRoot;
          return (
            !!root?.querySelector(".wx-rain-context") &&
            [...root.querySelectorAll<HTMLLinkElement>("link")].every(
              (link) => !!link.sheet,
            )
          );
        });
        for (const [
          condition,
          raining,
          rate,
          today,
          online,
          expected,
          apparent = "49.1",
          intensity = "unknown",
        ] of [
          [
            "rainy",
            "on",
            "0.04",
            "0.12",
            "on",
            "Raining · 0.04 in/h · 0.12 in today",
          ],
          [
            "rainy",
            "off",
            "0.04",
            "0.12",
            "on",
            "No rain detected · 0.12 in today",
          ],
          ["sunny", "off", "0", "0.12", "on", "0.12 in today"],
          ["rainy", "unknown", "unavailable", "0.12", "on", "0.12 in today"],
          [
            "rainy",
            "off",
            "unavailable",
            "unavailable",
            "on",
            "No rain detected",
          ],
          ["rainy", "on", "unavailable", "unavailable", "on", "Raining"],
          [
            "rainy",
            "on",
            "0.04",
            "0.12",
            "on",
            "Raining · 0.04 in/h · 0.12 in today",
            "43.7",
          ],
          [
            "rainy",
            "on",
            "0.51",
            "0.45",
            "on",
            "Heavy rain · 0.51 in/h · 0.45 in today",
            "43.7",
            "heavy",
          ],
          [
            "rainy",
            "on",
            "0.04",
            "0.45",
            "on",
            "Light rain · 0.04 in/h · 0.45 in today",
            "49.1",
            "light_rain",
          ],
          [
            "rainy",
            "off",
            "0.51",
            "0.45",
            "on",
            "No rain detected · 0.45 in today",
            "49.1",
            "heavy",
          ],
          ["rainy", "on", "0.51", "0.45", "off", "", "49.1", "heavy"],
          ["rainy", "off", "0.04", "0.12", "off", ""],
          ["sunny", "off", "0", "0", "on", ""],
        ]) {
          await card.evaluate(
            (element, values) => {
              const widget = element as LovelaceCard;
              const hass = widget.hass!;
              const [
                condition,
                raining,
                rate,
                today,
                online,
                apparent,
                intensity,
              ] = values;
              const states = { ...hass.states };
              for (const [id, state] of Object.entries({
                "weather.harborline_example_conditions": condition,
                "sensor.harborline_example_apparent": apparent,
                "sensor.harborline_example_rain_rate": rate,
                "sensor.harborline_example_rain_today": today,
                "sensor.harborline_example_rain_intensity": intensity,
                "binary_sensor.harborline_example_raining": raining,
                "binary_sensor.harborline_example_station_online": online,
              }))
                states[id] = { attributes: {}, ...states[id], state };
              widget.hass = { ...hass, states };
            },
            [condition, raining, rate, today, online, apparent, intensity],
          );
          const row = card.locator(".wx-rain-context");
          if (expected) {
            await row.waitFor();
            await page.waitForFunction(
              (text) =>
                document
                  .querySelector("#context-rain")
                  ?.shadowRoot?.querySelector(".wx-rain-context")
                  ?.textContent === text,
              expected,
            );
            assert.equal(await row.count(), 1);
            assert.equal(await row.textContent(), expected);
            assert.equal(await row.getAttribute("aria-label"), "Local rain");
            const geometry = await row.evaluate((el) => {
              const card = el.closest(".wx-panel")!.getBoundingClientRect();
              const row = el.getBoundingClientRect();
              const main = el.getRootNode() as ShadowRoot;
              const condition = main.querySelector(".wx-condition-name")!;
              const lastReading = condition.parentElement!.lastElementChild!;
              return {
                spacing: row.top - lastReading.getBoundingClientRect().bottom,
                visible: row.height > 0 && row.width > 0,
                contained: row.left >= card.left && row.right <= card.right,
                fits: el.scrollWidth <= el.clientWidth + 1,
              };
            });
            assert.deepEqual(
              {
                visible: geometry.visible,
                contained: geometry.contained,
                fits: geometry.fits,
              },
              { visible: true, contained: true, fits: true },
            );
            assert.equal(
              await card.getByText("Feels like", { exact: false }).count(),
              apparent !== "49.1" ? 1 : 0,
            );
            if (allocation < 480)
              assert(
                geometry.spacing >= 0 && geometry.spacing <= 8,
                "Phone rain status should follow the preceding condition reading, gap: " +
                  geometry.spacing,
              );
            if (
              artifactDirectory &&
              [
                "Raining ·",
                "Heavy rain ·",
                "Light rain ·",
                "No rain detected ·",
                "0.12 in today",
              ].some((prefix) => expected.startsWith(prefix))
            )
              await card.screenshot({
                path:
                  artifactDirectory +
                  "/rain-context-" +
                  viewport +
                  "-" +
                  allocation +
                  "-" +
                  apparent +
                  "-" +
                  colorScheme +
                  "-" +
                  expected.split(" ")[0] +
                  ".png",
                animations: "disabled",
              });
          } else {
            await row.waitFor({ state: "detached" });
          }
          assert.equal(await card.locator(".wx-chip").count(), 0);
          assert.equal(await card.locator(".wx-condition-name").count(), 1);
        }
        assert.deepEqual(errors, []);
      } finally {
        await page.close();
      }
    }
  }
}

/** Real card allocations: a desktop strip fits all slots; narrow phones can scroll. */
export async function checkWeatherParityLayout(
  browser: Browser,
  url: URL,
  artifactDirectory?: string,
) {
  for (const colorScheme of ["light", "dark"] as const) {
    for (const viewport of [1366, 390, 320]) {
      const page = await browser.newPage({
        viewport: { width: viewport, height: 900 },
        colorScheme,
        hasTouch: viewport < 400,
      });
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("response", (response) => {
        if (response.status() >= 400) errors.push(response.url());
      });
      await page.route("**/*", (route) =>
        new URL(route.request().url()).origin === url.origin
          ? route.continue()
          : route.abort(),
      );
      try {
        await page.goto(url.href);
        await page.waitForFunction(
          () =>
            customElements.get("harborline-weather") &&
            customElements.get("harborline-weather-forecast"),
        );
        await page.evaluate(
          ({ viewport, dark }) => {
            const host = document.querySelector("main")!;
            Object.assign(host.style, {
              display: "grid",
              gap: "12px",
              justifyItems: "start",
            });
            document.body.style.margin = "0";
            const weather = "weather.harborline_example_conditions";
            const summary = "sensor.harborline_example_outlook";
            const day = new Date().toISOString().slice(0, 10);
            const daily = Array.from({ length: 7 }, (_, i) => ({
              datetime: new Date(
                Date.parse(day + "T12:00:00Z") + i * 86400000,
              ).toISOString(),
              condition: "sunny",
              temperature: 54 + i,
              templow: 35 + i,
              precipitation_probability: 10 * i,
            }));
            const hour = Math.ceil(Date.now() / 3600000) * 3600000;
            const hourly = Array.from({ length: 24 }, (_, i) => ({
              datetime: new Date(hour + i * 3600000).toISOString(),
              condition: "partlycloudy",
              temperature: i === 4 ? null : 45 + i,
              precipitation_probability: i === 4 ? 120 : (i * 10) % 100,
            }));
            const hass = {
              states: {
                [weather]: {
                  state: "sunny",
                  attributes: {
                    temperature: 43.21,
                    apparent_temperature: 43.24,
                    temperature_unit: "°F",
                    wind_speed: 9.4,
                    wind_speed_unit: "mph",
                    wind_bearing: 270,
                  },
                },
                [summary]: {
                  state: "Clear this afternoon",
                  attributes: {
                    updated_at: new Date().toISOString(),
                    forecast_entity: weather,
                    source: "ai_task",
                    long_outlook:
                      "Clear this afternoon, with a steady breeze. Tomorrow will be a little cooler.",
                  },
                },
                "sun.sun": { state: "above_horizon", attributes: {} },
              },
              themes: { darkMode: dark },
              config: { time_zone: "UTC", unit_system: { temperature: "°F" } },
              callApi: async (
                _method: string,
                _path: string,
                data: { type: string },
              ) => ({
                service_response: {
                  [weather]: {
                    forecast: data.type === "daily" ? daily : hourly,
                  },
                },
              }),
              callWS: async () => ({}),
              callService: async () => {
                throw Error("Read-only parity fixture");
              },
            } as unknown as HomeAssistant;
            const observation = hass.states[weather];
            if (!observation) throw Error("Missing weather typography fixture");
            const mount = (
              id: string,
              tag: string,
              width: number,
              flags: object,
              temperature?: number,
            ) => {
              const card = document.createElement(tag) as LovelaceCard;
              card.id = id;
              card.style.width = width + "px";
              card.setConfig({
                entity: weather,
                summary_entity: summary,
                ambient_motion: false,
                ...flags,
              });
              card.hass =
                temperature === undefined
                  ? hass
                  : {
                      ...hass,
                      states: {
                        ...hass.states,
                        [weather]: {
                          ...observation,
                          attributes: {
                            ...observation.attributes,
                            temperature,
                            apparent_temperature: temperature,
                          },
                        },
                      },
                    };
              host.append(card);
            };
            for (const width of viewport === 1366
              ? [284, 344, 464, 600, 760, 1065]
              : [viewport]) {
              mount("weather-" + width, "harborline-weather", width, {
                ambient_motion: true,
              });
              for (const temperature of [104.8, -10.2]) {
                mount(
                  "weather-long-" + width + "-" + temperature,
                  "harborline-weather",
                  width,
                  { ambient_motion: true },
                  temperature,
                );
              }
            }
            mount(
              "weather-no-range",
              "harborline-weather",
              viewport === 1366 ? 284 : viewport,
              { hide_forecast: true },
            );
            mount(
              "hourly",
              "harborline-weather-forecast",
              viewport === 1366 ? 464 : viewport,
              { period: "hourly" },
            );
            mount(
              "daily",
              "harborline-weather-forecast",
              viewport === 1366 ? 585 : viewport,
              { period: "daily" },
            );
          },
          { viewport, dark: colorScheme === "dark" },
        );
        await page.locator("#hourly li").nth(11).waitFor();
        await page.locator("#daily li").nth(6).waitFor();
        await page.waitForFunction(() =>
          [
            ...document.querySelectorAll(
              "harborline-weather,harborline-weather-forecast",
            ),
          ].every((card) =>
            [
              ...(card.shadowRoot?.querySelectorAll<HTMLLinkElement>("link") ??
                []),
            ].every((link) => Boolean(link.sheet)),
          ),
        );
        const layout = await page.evaluate(() => {
          const weather = [
            ...document.querySelectorAll("harborline-weather"),
          ].map((card) => {
            const root = card.shadowRoot!;
            const range = root.querySelector(".wx-condition-range"),
              wind = root.querySelector(".wx-condition-wind")!;
            const group = range?.parentElement;
            const text = wind.getBoundingClientRect();
            const shell = root.querySelector("ha-card")!;
            const primary = root.querySelector<HTMLElement>(".wx-main-temp")!;
            const temperatureText = document.createRange();
            temperatureText.selectNodeContents(primary);
            const primaryBounds = primary.getBoundingClientRect();
            const temperatureBounds = temperatureText.getBoundingClientRect();
            const type = getComputedStyle(primary);
            const art = root.querySelector(".wx-hero-visual");
            const width = card.getBoundingClientRect().width;
            return {
              id: card.id,
              width,
              temperatureSize: parseFloat(type.fontSize),
              temperatureWeight: type.fontWeight,
              temperatureFamily: type.fontFamily,
              temperatureFits:
                primary.scrollWidth <= primary.clientWidth + 1 &&
                temperatureBounds.right <= primaryBounds.right + 1 &&
                (!art ||
                  temperatureBounds.right <=
                    art.getBoundingClientRect().left + 1),
              range: Boolean(range),
              grouping: Boolean(
                group?.classList.contains("wx-condition-summary") &&
                group.contains(wind),
              ),
              windMetric: Boolean(wind.closest(".wx-condition-data")),
              windCount: root.querySelectorAll(".wx-condition-wind").length,
              bounds:
                text.right <= shell.getBoundingClientRect().right &&
                wind.scrollWidth <= wind.clientWidth + 1,
              feelsLike: root.textContent?.includes("Feels like"),
            };
          });
          const forecasts = ["hourly", "daily"].map((id) => {
            const card = document.getElementById(id)!;
            const list = card.shadowRoot!.querySelector("ul.wx-forecast")!;
            const bounds = list.getBoundingClientRect();
            const rows = [...list.querySelectorAll("li")];
            return {
              id,
              count: rows.length,
              chart: rows.every((row) =>
                Boolean(row.querySelector(".wx-forecast-plot svg")),
              ),
              trend: list.querySelectorAll(".wx-forecast-trend-line").length,
              rainBars: list.querySelectorAll(".wx-forecast-pop-bar").length,
              missing: rows.filter(
                (row) => !row.querySelector(".wx-fcast-high.wx-forecast-dot"),
              ).length,
              unavailableChance: rows.filter(
                (row) =>
                  row
                    .querySelector(".wx-forecast-chance")
                    ?.getAttribute("aria-label") ===
                  "Chance of precipitation unavailable",
              ).length,
              height: card.getBoundingClientRect().height,
              plotLabelsFit: rows.every((row) => {
                const plot = row.querySelector(".wx-forecast-plot")!;
                const box = plot.getBoundingClientRect();
                return [
                  ...plot.querySelectorAll(".wx-forecast-plot-value"),
                ].every((label) => {
                  const rect = label.getBoundingClientRect();
                  return (
                    rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1
                  );
                });
              }),
              keyboard: list.getAttribute("tabindex") === "0",
              overflow: list.scrollWidth > list.clientWidth + 1,
              visible: rows.filter(
                (row) =>
                  row.getBoundingClientRect().left >= bounds.left - 1 &&
                  row.getBoundingClientRect().right <= bounds.right + 1,
              ).length,
              fits: rows.every((row) => row.scrollWidth <= row.clientWidth + 1),
              scrollable: ["auto", "scroll"].includes(
                getComputedStyle(list).overflowX,
              ),
              labeled: rows.every((row) =>
                Boolean(row.querySelector("[aria-label]")),
              ),
            };
          });
          return {
            weather,
            forecasts,
            pageOverflow: document.documentElement.scrollWidth > innerWidth + 1,
          };
        });
        for (const row of layout.weather) {
          assert.equal(
            row.windCount,
            1,
            colorScheme + " " + viewport + " " + row.id,
          );
          assert.equal(
            row.feelsLike,
            false,
            "Identical displayed apparent values must be hidden",
          );
          assert(row.bounds, "Wind must not clip");
          assert.equal(
            row.temperatureWeight,
            "400",
            "Regular primary display type",
          );
          assert.match(
            row.temperatureFamily,
            /serif|Baskerville|Palatino|Georgia/i,
          );
          assert(
            row.temperatureFits,
            "Temperature and unit fit the available reading/art column: " +
              JSON.stringify(row),
          );
          if (!row.id.startsWith("weather-long-")) {
            const intendedSize = Math.min(67, Math.max(39, row.width * 0.15));
            assert(
              Math.abs(row.temperatureSize - intendedSize) < 1.1,
              "Adaptive reference temperature size: " + JSON.stringify(row),
            );
          }
          if (row.id === "weather-no-range")
            assert(
              row.windMetric,
              "No range: wind moves into the metric group",
            );
          else
            assert(
              row.range && row.grouping,
              "High/low and wind belong to one metric row",
            );
        }
        for (const forecast of layout.forecasts) {
          assert.equal(forecast.count, forecast.id === "hourly" ? 12 : 7);
          assert(
            forecast.fits,
            "No forecast cell clips: " + JSON.stringify(forecast),
          );
          assert(forecast.labeled);
          assert(
            forecast.plotLabelsFit,
            "Temperature labels fit within trend: " + JSON.stringify(forecast),
          );
          assert(forecast.chart, "Each slot has its aligned trend segment");
          assert(
            forecast.trend >= forecast.count - 1,
            "Trend points connected",
          );
          assert(forecast.keyboard, "Forecast scroller has keyboard access");
          assert.equal(forecast.rainBars, forecast.id === "hourly" ? 11 : 0);
          if (forecast.id === "hourly") {
            assert(forecast.height <= 180, JSON.stringify(forecast));
            assert.equal(forecast.missing, 1);
            assert.equal(forecast.unavailableChance, 1);
          } else {
            assert(forecast.height <= 205, JSON.stringify(forecast));
          }
          if (
            viewport === 1366 ||
            (viewport === 390 && forecast.id === "daily")
          ) {
            assert.equal(
              forecast.visible,
              forecast.count,
              "Desktop strip must fit: " + JSON.stringify(forecast),
            );
            assert.equal(forecast.overflow, false);
          } else {
            assert(forecast.scrollable);
            assert(
              forecast.overflow && forecast.visible < forecast.count,
              "Phone forecasts remain scrollable",
            );
          }
        }
        assert.equal(layout.pageOverflow, false);
        assert.deepEqual(errors, []);
        if (artifactDirectory)
          await page.screenshot({
            path:
              artifactDirectory +
              "/weather-parity-" +
              viewport +
              "-" +
              colorScheme +
              ".png",
            fullPage: true,
          });
      } finally {
        await page.close();
      }
    }
  }
}
