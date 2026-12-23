import assert from "node:assert/strict";
import type { Browser } from "playwright";
import type { HomeAssistant, LovelaceCard } from "../src/types.js";

/** The rail's full hero art must not shrink when temperature and secondary readings get tighter. */
export async function checkWeatherArtScale(
  browser: Browser,
  url: URL,
  artifacts?: string,
) {
  for (const colorScheme of ["light", "dark"] as const) {
    const page = await browser.newPage({
      viewport: { width: 1366, height: 900 },
      colorScheme,
      reducedMotion: "reduce",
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
          justifyItems: "start",
          gap: "12px",
        });
        document.body.style.background = dark ? "#111a29" : "#f5f2ea";
        const weather = "weather.harborline_example_cloudy";
        const rain = "binary_sensor.harborline_example_raining";
        const summary = "sensor.harborline_example_outlook";
        const today = new Date().toISOString().slice(0, 10);
        const daily = [
          {
            datetime: today + "T12:00:00Z",
            condition: "cloudy",
            temperature: 55,
            templow: 38,
          },
        ];
        const mount = (
          container: HTMLElement,
          id: string,
          width: number,
          condition: string,
          wind: number,
          station = false,
          showRainStatus = station,
        ) => {
          const card = document.createElement(
            "harborline-weather",
          ) as LovelaceCard;
          card.id = id;
          card.style.width = width + "px";
          card.setConfig({
            entity: weather,
            summary_entity: summary,
            responsive: !station,
            show_details: !station,
            show_rain_indicator: showRainStatus,
            binary_entities: { is_raining: rain },
          });
          card.hass = {
            states: {
              [weather]: {
                state: condition,
                attributes: {
                  temperature: 43.2,
                  apparent_temperature: 43.2,
                  temperature_unit: "°F",
                  wind_speed: wind,
                  wind_speed_unit: "mph",
                  wind_bearing: 270,
                },
              },
              [rain]: { state: "off", attributes: {} },
              [summary]: {
                state: "Clouds linger",
                attributes: {
                  updated_at: new Date().toISOString(),
                  forecast_entity: weather,
                  source: "ai_task",
                  long_outlook:
                    "Clouds linger through the afternoon; skies begin clearing tomorrow.",
                },
              },
              "sun.sun": {
                state:
                  condition === "clear-night"
                    ? "below_horizon"
                    : "above_horizon",
                attributes: {},
              },
            },
            themes: { darkMode: dark },
            config: { time_zone: "UTC", unit_system: { temperature: "°F" } },
            callApi: async (
              _method: string,
              _path: string,
              data: { type: string },
            ) => ({
              service_response: {
                [weather]: { forecast: data.type === "daily" ? daily : [] },
              },
            }),
            callWS: async () => ({}),
            callService: async () => {
              throw Error("Read-only weather art fixture");
            },
          } as unknown as HomeAssistant;
          container.append(card);
        };
        const compare = document.createElement("section");
        compare.id = "compare-art";
        Object.assign(compare.style, {
          display: "grid",
          gridTemplateColumns: "344px 284px",
          gap: "12px",
          alignItems: "start",
        });
        host.append(compare);
        const railSlot = document.createElement("div");
        const stationSlot = document.createElement("div");
        compare.append(railSlot, stationSlot);
        mount(railSlot, "rail-cloudy", 344, "partlycloudy", 0);
        mount(stationSlot, "station-cloudy", 284, "partlycloudy", 0, true);
        const stationWithoutStatus = document.createElement("div");
        host.append(stationWithoutStatus);
        mount(
          stationWithoutStatus,
          "station-cloudy-no-rain-status",
          284,
          "partlycloudy",
          0,
          true,
          false,
        );
        for (const width of [284, 320, 344, 390, 464, 600, 760, 1065]) {
          const row = document.createElement("section");
          Object.assign(row.style, {
            display: "grid",
            gap: "12px",
            gridTemplateColumns:
              "repeat(" + (width > 600 ? 1 : 2) + "," + width + "px)",
          });
          row.id = "art-width-" + width;
          host.append(row);
          for (const [scene, wind] of [
            ["cloudy", 0],
            ["sunny", 0],
            ["partlycloudy", 0],
            ["windy", 18],
            ["clear-night", 0],
            ["rainy", 8],
          ] as const)
            mount(row, "art-" + width + "-" + scene, width, scene, wind);
          if (width >= 600) {
            const stationRow = document.createElement("section");
            stationRow.id = "wide-station-row-" + width;
            host.append(stationRow);
            mount(
              stationRow,
              "wide-station-" + width,
              width,
              "partlycloudy",
              0,
              true,
            );
          }
        }
      }, colorScheme === "dark");
      await page.waitForFunction(() =>
        [...document.querySelectorAll("harborline-weather")].every(
          (card) =>
            Boolean(card.shadowRoot?.querySelector(".atmosphere svg")) &&
            Boolean(card.shadowRoot?.querySelector(".wx-condition-range")) &&
            [
              ...(card.shadowRoot?.querySelectorAll<HTMLLinkElement>("link") ??
                []),
            ].every((link) => Boolean(link.sheet)),
        ),
      );
      const geometry = await page.evaluate(() =>
        [...document.querySelectorAll("harborline-weather")].map((card) => {
          const root = card.shadowRoot!;
          const art = root.querySelector(".atmosphere")!;
          const svg = art.querySelector("svg")!;
          const svgRect = svg.getBoundingClientRect();
          const artRect = art.getBoundingClientRect();
          const cloud = svg.querySelector(".clouds");
          const shell = root.querySelector("ha-card")!;
          const shellRect = shell.getBoundingClientRect();
          const readingRect = root
            .querySelector(".wx-conditions-main")!
            .getBoundingClientRect();
          const wind = root.querySelector(".wx-condition-wind")!;
          return {
            id: card.id,
            allocation: card.getBoundingClientRect().width,
            cardHeight: shellRect.height,
            width: svgRect.width,
            height: svgRect.height,
            clouds: cloud?.getBoundingClientRect().width ?? null,
            contained:
              artRect.left >= readingRect.right - 1 &&
              artRect.right <= shellRect.right + 1 &&
              artRect.bottom <= shellRect.bottom + 1 &&
              shell.scrollWidth <= shell.clientWidth + 1,
            groupedWind: Boolean(wind.closest(".wx-condition-summary")),
            apparent: root.textContent?.includes("Feels like"),
            regular:
              getComputedStyle(root.querySelector(".wx-main-temp")!)
                .fontWeight === "400",
          };
        }),
      );
      const rail = geometry.find((card) => card.id === "rail-cloudy")!;
      const station = geometry.find((card) => card.id === "station-cloudy")!;
      if (artifacts) {
        await page.locator("#compare-art").screenshot({
          path: artifacts + "/weather-art-rail-station-" + colorScheme + ".png",
        });
      }
      assert(
        rail.width >= 143 && rail.width <= 157,
        "Full rail SVG uses available width: " + JSON.stringify(rail),
      );
      assert(
        rail.height >= 106 && rail.height <= 122,
        "Full rail restores reference art height: " + JSON.stringify(rail),
      );
      assert(
        rail.clouds !== null && rail.clouds >= 100 && rail.clouds <= 116,
        "Clouds have comparable visual weight: " + JSON.stringify(rail),
      );
      // The narrow station retains its existing smaller reading-driven art.
      assert(
        station.width >= 129 &&
          station.width <= 133 &&
          station.height >= 104 &&
          station.height <= 110 &&
          station.clouds !== null &&
          station.clouds >= 97 &&
          station.clouds <= 103,
        "Station art stays proportionate: " + JSON.stringify(station),
      );
      const stationWithoutStatus = geometry.find(
        (card) => card.id === "station-cloudy-no-rain-status",
      )!;
      assert(
        Math.abs(stationWithoutStatus.height - station.height) <= 1 &&
          stationWithoutStatus.clouds !== null &&
          station.clouds !== null &&
          Math.abs(stationWithoutStatus.clouds - station.clouds) <= 1,
        "Dedicated art does not depend on optional rain status: " +
          JSON.stringify({ station, stationWithoutStatus }),
      );
      assert.equal(
        await page.locator("#station-cloudy .wx-rain-context").count(),
        0,
        "No row is fabricated merely to size the artwork",
      );
      const wide = geometry.filter((card) => card.allocation >= 600);
      if (artifacts) {
        for (const width of [760, 1065]) {
          await page.locator("#art-" + width + "-partlycloudy").screenshot({
            path:
              artifacts +
              "/weather-art-wide-" +
              width +
              "-" +
              colorScheme +
              ".png",
          });
          await page.locator("#wide-station-" + width).screenshot({
            path:
              artifacts +
              "/weather-art-wide-station-" +
              width +
              "-" +
              colorScheme +
              ".png",
          });
        }
      }
      for (const row of wide) {
        assert(
          row.height <= 132,
          "Wide art must remain bounded rather than growing with the column: " +
            JSON.stringify(row),
        );
        assert(
          row.cardHeight <= 335,
          "Wide weather must retain compact card geometry: " +
            JSON.stringify(row),
        );
      }
      for (const row of wide.filter(
        (card) =>
          card.id.includes("partlycloudy") ||
          card.id.startsWith("wide-station"),
      )) {
        const stationReading = row.id.startsWith("wide-station");
        const baselineCard = stationReading ? 325.94 : 296.75;
        const baselineCloud = stationReading ? 124.86 : 97.14;
        assert(
          Math.abs(row.cardHeight - baselineCard) <= 4,
          "Wide card returns to its reading-driven height: " +
            JSON.stringify(row),
        );
        assert(
          row.clouds !== null && Math.abs(row.clouds - baselineCloud) <= 4,
          "Wide card retains comparable painted clouds: " + JSON.stringify(row),
        );
      }
      for (const card of geometry) {
        assert(
          card.contained,
          "Art must not overlap the reading or escape: " + JSON.stringify(card),
        );
        assert(
          card.groupedWind && !card.apparent && card.regular,
          "Preserve accepted weather layout and typography",
        );
      }
      // Probe one existing card at adjacent allocations across the cap/ramp
      // thresholds. Its artwork should resize continuously, not jump with a breakpoint.
      const transitions = await page
        .locator("#rail-cloudy")
        .evaluate(async (card) => {
          const heights: { width: number; height: number }[] = [];
          for (const width of [365, 366, 367, 399, 400, 401, 599, 600, 601]) {
            card.style.width = width + "px";
            await new Promise<void>((resolve) =>
              requestAnimationFrame(() => resolve()),
            );
            heights.push({
              width,
              height: card
                .shadowRoot!.querySelector(".atmosphere")!
                .getBoundingClientRect().height,
            });
          }
          card.style.width = "344px";
          return heights;
        });
      for (let i = 1; i < transitions.length; i++) {
        const previous = transitions[i - 1]!,
          next = transitions[i]!;
        if (next.width - previous.width === 1)
          assert(
            Math.abs(next.height - previous.height) <= 1.1,
            "No abrupt resize at " + JSON.stringify([previous, next]),
          );
      }
      console.log(
        "PASS weather art proportions",
        colorScheme,
        JSON.stringify({
          rail,
          station,
          wide: wide.filter(
            (row) =>
              row.id.includes("partlycloudy") ||
              row.id.startsWith("wide-station"),
          ),
        }),
      );
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  }
}
