/** Native dashboard scroll must stay stable while Station History refetches. */
import assert from "node:assert/strict";
import type { Browser } from "playwright";
import type { HomeAssistant, LovelaceCard } from "../src/types.js";

type HassFixture = HomeAssistant & { connection?: object };

const readings = [
  "Temperature & Dew Point",
  "Pressure",
  "Wind & Gusts",
  "Rain",
  "Light",
] as const;
async function assertStablePending(
  page: import("playwright").Page,
  anchor: Awaited<ReturnType<typeof scrollSnapshot>>,
  settledHeight: number,
  label: string,
) {
  const loadingHeight = await plotHeight(page);
  const whileLoading = await scrollSnapshot(page);
  assert(
    loadingHeight >= settledHeight - 4,
    `${label}: plot height collapsed (${loadingHeight} vs ${settledHeight})`,
  );
  assert(
    anchor.controlsTop !== undefined &&
      whileLoading.controlsTop !== undefined &&
      Math.abs(whileLoading.controlsTop - anchor.controlsTop) <= 2,
    `${label}: history controls moved in the viewport`,
  );
  assert(
    !(await page.evaluate(() => {
      const root = document.querySelector(
        "harborline-weather-history",
      )?.shadowRoot;
      return Boolean(
        root?.querySelector(".wx-plot-status") &&
        root?.querySelector(".wx-plot svg .wx-series"),
      );
    })),
    `${label}: stale chart series remained visible while loading`,
  );
}

async function plotHeight(page: import("playwright").Page) {
  return page.locator("harborline-weather-history").evaluate((host) => {
    const plot = host.shadowRoot?.querySelector(".wx-plot");
    return plot?.getBoundingClientRect().height ?? 0;
  });
}

async function scrollSnapshot(page: import("playwright").Page) {
  return page.evaluate(() => {
    const root = document.querySelector(
      "harborline-weather-history",
    )?.shadowRoot;
    return {
      scrollY: window.scrollY,
      controlsTop: root
        ?.querySelector(".wx-history-controls")
        ?.getBoundingClientRect().top,
      plotBottom: root?.querySelector(".wx-plot")?.getBoundingClientRect()
        .bottom,
    };
  });
}

async function waitForPlotSeries(page: import("playwright").Page) {
  await page.waitForFunction(() =>
    Boolean(
      document
        .querySelector("harborline-weather-history")
        ?.shadowRoot?.querySelector(".wx-plot svg .wx-series"),
    ),
  );
}

async function waitForPlotStatus(page: import("playwright").Page) {
  await page.locator("harborline-weather-history .wx-plot-status").waitFor({
    state: "attached",
  });
}

export async function checkStationHistoryScroll(browser: Browser, origin: URL) {
  for (const width of [390] as const) {
    const page = await browser.newPage({
      viewport: { width, height: 720 },
      colorScheme: "light",
      hasTouch: true,
    });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", (request) =>
      new URL(request.request().url()).origin === origin.origin
        ? request.continue()
        : request.abort(),
    );
    try {
      await page.goto(new URL("/ordinary-dashboard/", origin).href);
      await page.waitForFunction(
        () => customElements.get("harborline-weather-history") !== undefined,
      );
      await page.evaluate(async () => {
        const main = document.querySelector("main")!;
        main.style.minHeight = "2400px";
        main.style.paddingBottom = "48px";
        const entity = (name: string) =>
          "sensor.harborline_example_history_" + name;
        const ids = {
          temperature: entity("temperature"),
          dew_point: entity("dew_point"),
          sea_level_pressure: entity("pressure"),
          wind_speed: entity("wind_speed"),
          wind_gust: entity("wind_gust"),
          precipitation_rate: entity("rain_rate"),
          illuminance: entity("light"),
        };
        const states: HomeAssistant["states"] = Object.fromEntries(
          Object.entries({
            [ids.temperature]: ["68", "°F"],
            [ids.dew_point]: ["52", "°F"],
            [ids.sea_level_pressure]: ["30.12", "inHg"],
            [ids.wind_speed]: ["8", "mph"],
            [ids.wind_gust]: ["12", "mph"],
            [ids.precipitation_rate]: ["0.02", "in/h"],
            [ids.illuminance]: ["420", "lx"],
          }).map(([id, [state, unit]]) => [
            id,
            { state, attributes: { unit_of_measurement: unit } },
          ]),
        );
        let release: (() => void) | undefined;
        let gate = Promise.resolve();
        let historyApiPending = false;
        const deferHistory = () => {
          historyApiPending = false;
          gate = new Promise<void>((done) => {
            release = done;
          });
        };
        const freeze = <T>(value: T) => Object.freeze(value);
        const hass: HassFixture = freeze({
          states: freeze(states),
          themes: { darkMode: false },
          config: { time_zone: "UTC", unit_system: { temperature: "°F" } },
          connection: {},
          callApi: async <T>(method: string, path: string) => {
            if (method !== "GET" || !path.startsWith("history/period/"))
              return {} as T;
            historyApiPending = true;
            (
              window as unknown as { historyApiPending: boolean }
            ).historyApiPending = true;
            await gate;
            historyApiPending = false;
            (
              window as unknown as { historyApiPending: boolean }
            ).historyApiPending = false;
            const list =
              new URLSearchParams(path.split("?")[1])
                .get("filter_entity_id")
                ?.split(",") ?? [];
            const now = Date.now();
            return list.map((entity_id) =>
              [0, 1].map((index) => ({
                entity_id,
                state: String(index ? 10 : 5),
                attributes: {
                  unit_of_measurement:
                    states[entity_id]?.attributes?.unit_of_measurement,
                },
                last_changed: new Date(
                  now - (1 - index) * 3_600_000,
                ).toISOString(),
              })),
            ) as T;
          },
          callWS: async <T>() => ({}) as T,
          callService: async () => {
            throw Error("Synthetic fixture must not call services");
          },
        });
        const spacer = document.createElement("div");
        spacer.style.height = "2000px";
        main.append(spacer);
        const card = document.createElement(
          "harborline-weather-history",
        ) as LovelaceCard;
        card.setConfig(
          freeze({
            entities: ids,
          }),
        );
        card.hass = hass;
        main.append(card);
        card.shadowRoot
          ?.querySelector(".wx-history-controls")
          ?.scrollIntoView({ block: "center" });
        Object.assign(window, {
          deferHistory,
          releaseHistory: () => release?.(),
          historyApiPending,
          bustHistoryCache: () => {
            const host = document.querySelector(
              "harborline-weather-history",
            ) as LovelaceCard;
            const current = host.hass as HassFixture;
            host.hass = { ...current, connection: {} } as HomeAssistant;
          },
        });
      });
      await waitForPlotSeries(page);
      await page.evaluate(() => {
        document
          .querySelector("harborline-weather-history")
          ?.shadowRoot?.querySelector(".wx-history-controls")
          ?.scrollIntoView({ block: "center" });
      });

      const settledHeight = await plotHeight(page);
      assert(
        settledHeight >= 120,
        "History plot must reserve full chart height after load",
      );

      let anchor = await scrollSnapshot(page);
      await page.evaluate(() => {
        (window as unknown as { deferHistory: () => void }).deferHistory();
      });
      await page.getByRole("button", { name: "6h", exact: true }).click();
      await waitForPlotStatus(page);
      await assertStablePending(page, anchor, settledHeight, "range 6h");
      await page.evaluate(() => {
        (window as unknown as { releaseHistory: () => void }).releaseHistory();
      });
      await waitForPlotSeries(page);
      anchor = await scrollSnapshot(page);

      await page.evaluate(() => {
        (window as unknown as { deferHistory: () => void }).deferHistory();
      });
      await page
        .getByRole("button", { name: "Wind & Gusts", exact: true })
        .click();
      await waitForPlotStatus(page);
      await assertStablePending(page, anchor, settledHeight, "reading Wind");
      await page.evaluate(() => {
        (window as unknown as { releaseHistory: () => void }).releaseHistory();
      });
      await waitForPlotSeries(page);
      const afterReadingSettle = await scrollSnapshot(page);
      assert(
        afterReadingSettle.scrollY >= anchor.scrollY - 2,
        "Scroll jumped upward after deferred reading fetch settled",
      );
      anchor = afterReadingSettle;

      for (const label of readings) {
        await page.getByRole("button", { name: label, exact: true }).click();
        await waitForPlotSeries(page);
        anchor = await scrollSnapshot(page);
        const stableHeight = await plotHeight(page);
        await page.evaluate(() => {
          (window as unknown as { deferHistory: () => void }).deferHistory();
        });
        await page.getByRole("button", { name: "7d", exact: true }).click();
        await waitForPlotStatus(page);
        await assertStablePending(
          page,
          anchor,
          Math.min(settledHeight, stableHeight),
          label,
        );
        await page.evaluate(() => {
          (
            window as unknown as { releaseHistory: () => void }
          ).releaseHistory();
        });
        await waitForPlotSeries(page);
        await page.getByRole("button", { name: "24h", exact: true }).click();
        await waitForPlotSeries(page);
      }

      await page
        .getByRole("button", { name: "Wind & Gusts", exact: true })
        .click();
      await waitForPlotSeries(page);
      const rapidAnchor = await scrollSnapshot(page);
      await page.evaluate(() => {
        (
          window as unknown as { bustHistoryCache: () => void }
        ).bustHistoryCache();
        (window as unknown as { deferHistory: () => void }).deferHistory();
      });
      await page.getByRole("button", { name: "7d", exact: true }).click();
      await waitForPlotStatus(page);
      await assertStablePending(
        page,
        rapidAnchor,
        settledHeight,
        "rapid 7d prefetch",
      );
      await page.evaluate(() => {
        (window as unknown as { releaseHistory: () => void }).releaseHistory();
      });
      await waitForPlotSeries(page);
      const rainLightAnchor = await scrollSnapshot(page);
      await page.evaluate(() => {
        (
          window as unknown as { bustHistoryCache: () => void }
        ).bustHistoryCache();
        (window as unknown as { deferHistory: () => void }).deferHistory();
      });
      await page.getByRole("button", { name: "Rain", exact: true }).click();
      await page.getByRole("button", { name: "Light", exact: true }).click();
      await page.waitForFunction(
        () =>
          (window as unknown as { historyApiPending: boolean })
            .historyApiPending,
      );
      await waitForPlotStatus(page);
      await assertStablePending(
        page,
        rainLightAnchor,
        settledHeight,
        "rapid Light",
      );
      await page.evaluate(() => {
        (window as unknown as { releaseHistory: () => void }).releaseHistory();
      });
      await waitForPlotSeries(page);
      assert.equal(
        await page
          .locator("harborline-weather-history")
          .evaluate((host) =>
            host.shadowRoot
              ?.querySelector(
                '.wx-history-controls button[aria-pressed="true"]',
              )
              ?.textContent?.trim(),
          ),
        "Light",
      );

      await page.getByRole("button", { name: "Rain", exact: true }).focus();
      await page.keyboard.press("Enter");
      await waitForPlotSeries(page);

      await page.evaluate(() => {
        window.scrollTo(0, document.documentElement.scrollHeight);
      });
      const bottomAnchor = await scrollSnapshot(page);
      await page.evaluate(() => {
        (window as unknown as { deferHistory: () => void }).deferHistory();
      });
      await page.getByRole("button", { name: "6h", exact: true }).click();
      await waitForPlotStatus(page);
      assert(
        (await plotHeight(page)) >= settledHeight - 4,
        "Near-bottom scroll: plot height collapsed while history loads",
      );
      const bottomLoading = await scrollSnapshot(page);
      assert(
        bottomLoading.scrollY >= bottomAnchor.scrollY - 2,
        "Near-bottom scroll: dashboard jumped upward while history loads",
      );
      await page.evaluate(() => {
        (window as unknown as { releaseHistory: () => void }).releaseHistory();
      });
      await waitForPlotSeries(page);
      const bottomSettled = await scrollSnapshot(page);
      assert(
        bottomSettled.scrollY >= bottomAnchor.scrollY - 2,
        "Near-bottom scroll: dashboard jumped upward after deferred fetch settled",
      );

      assert.deepEqual(errors, [], `station-history-scroll ${width}`);
      console.log("PASS station history scroll stability", width);
    } finally {
      await page.close();
    }
  }
}
