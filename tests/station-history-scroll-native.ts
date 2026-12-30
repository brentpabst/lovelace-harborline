/** Station History scroll stability on real disposable HA Sections views. */
import assert from "node:assert/strict";
import type { Page, Route } from "playwright";

const stationEntityPrefix = "sensor.harborline_example_station_";

type ScrollProbe = {
  ownerTag: string;
  scrollTop: number;
  windowScrollY: number;
  controlsTop?: number;
  plotHeight: number;
  summaryHeight: number;
  pressed?: string;
  loadingStatus: boolean;
  plottedSeries: boolean;
  staleDuringLoad: boolean;
};

function syntheticHistory(entityIds: string[]) {
  const now = Date.now();
  return entityIds.map((entity_id) =>
    [0, 1, 2].map((index) => ({
      entity_id,
      state: String(66 + index + (entity_id.length % 3)),
      attributes: {
        unit_of_measurement: entity_id.includes("pressure")
          ? "inHg"
          : entity_id.includes("precipitation")
            ? "in/h"
            : entity_id.includes("illuminance")
              ? "lx"
              : entity_id.includes("wind")
                ? "mph"
                : "°F",
      },
      last_changed: new Date(now - (2 - index) * 3_600_000).toISOString(),
    })),
  );
}

class DelayedHistoryRoute {
  private gate = Promise.resolve();
  private releaseGate: (() => void) | undefined;
  private failNext = false;

  defer() {
    this.gate = new Promise<void>((done) => {
      this.releaseGate = done;
    });
  }

  release() {
    this.releaseGate?.();
    this.releaseGate = undefined;
    this.gate = Promise.resolve();
  }

  failOnce() {
    this.failNext = true;
  }

  async install(page: Page, origin: string) {
    await page.route("**/api/history/period/**", async (route: Route) => {
      const url = new URL(route.request().url());
      if (
        route.request().method() !== "GET" ||
        url.origin !== origin ||
        !url.searchParams.get("filter_entity_id")?.includes(stationEntityPrefix)
      ) {
        return route.fallback();
      }
      await this.gate;
      if (this.failNext) {
        this.failNext = false;
        return route.fulfill({ status: 503, body: "fixture unavailable" });
      }
      const entityIds =
        url.searchParams.get("filter_entity_id")?.split(",") ?? [];
      await route.fulfill({ json: syntheticHistory(entityIds) });
    });
  }
}

async function scrollProbe(page: Page): Promise<ScrollProbe> {
  return page.evaluate(() => {
    const history = document.querySelector("harborline-weather-history");
    const root = history?.shadowRoot;
    const controls = root?.querySelector(".wx-history-controls");
    const plot = root?.querySelector(".wx-plot");
    const summary = root?.querySelector(".wx-pressure-summary");
    const status = root?.querySelector(".wx-plot-status[role='status']");
    const series = plot?.querySelector("svg .wx-series");
    let owner: HTMLElement | null = history ?? document.body;
    let ownerTag = history?.localName ?? "body";
    let best: HTMLElement | null = null;
    let probe: HTMLElement | null = history;
    while (probe) {
      const element = probe as HTMLElement;
      if (element.scrollHeight > element.clientHeight + 4) {
        best = element;
        ownerTag = element.localName;
      }
      const parentRoot = probe.getRootNode();
      probe =
        probe.parentElement ??
        (parentRoot instanceof ShadowRoot
          ? (parentRoot.host as HTMLElement)
          : null);
    }
    if (best) owner = best;
    const scrollTop =
      owner === document.documentElement || owner === document.body
        ? window.scrollY
        : (owner as HTMLElement).scrollTop;
    return {
      ownerTag,
      scrollTop,
      windowScrollY: window.scrollY,
      controlsTop: controls?.getBoundingClientRect().top,
      plotHeight: plot?.getBoundingClientRect().height ?? 0,
      summaryHeight: summary?.getBoundingClientRect().height ?? 0,
      pressed: root
        ?.querySelector('.wx-history-controls button[aria-pressed="true"]')
        ?.textContent?.trim(),
      loadingStatus: Boolean(status),
      plottedSeries: Boolean(series),
      staleDuringLoad: Boolean(status && series),
    };
  });
}

async function waitForHistorySeries(page: Page) {
  await page.waitForFunction(() =>
    Boolean(
      document
        .querySelector("harborline-weather-history")
        ?.shadowRoot?.querySelector(".wx-plot svg .wx-series"),
    ),
  );
}

async function waitForPlotStatus(page: Page) {
  await page.waitForFunction(() =>
    Boolean(
      document
        .querySelector("harborline-weather-history")
        ?.shadowRoot?.querySelector(".wx-plot-status[role='status']"),
    ),
  );
}

async function positionWeatherHistoryNearScrollEnd(page: Page) {
  await page.evaluate(() => {
    const history = document.querySelector("harborline-weather-history");
    const controls = history?.shadowRoot?.querySelector(
      ".wx-history-controls",
    ) as HTMLElement | null;
    if (!controls) throw Error("Missing Station History controls");
    controls.scrollIntoView({ block: "end", behavior: "instant" });
    let node: HTMLElement | null = history;
    while (node) {
      if (node.scrollHeight > node.clientHeight + 4) {
        node.scrollTop = node.scrollHeight;
      }
      const root = node.getRootNode();
      node =
        node.parentElement ??
        (root instanceof ShadowRoot ? (root.host as HTMLElement) : null);
    }
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
}

function assertScrollStable(
  label: string,
  anchor: ScrollProbe,
  sample: ScrollProbe,
  minPlotHeight: number,
) {
  assert(
    sample.plotHeight >= minPlotHeight - 4,
    `${label}: native plot height collapsed (${sample.plotHeight} vs ${minPlotHeight})`,
  );
  assert(
    !sample.staleDuringLoad,
    `${label}: stale chart series visible during loading status`,
  );
  assert(
    anchor.controlsTop !== undefined &&
      sample.controlsTop !== undefined &&
      Math.abs(sample.controlsTop - anchor.controlsTop) <= 2,
    `${label}: history controls moved in the viewport`,
  );
  assert(
    sample.scrollTop >= anchor.scrollTop - 2,
    `${label}: native scroll owner jumped upward (${sample.scrollTop} vs ${anchor.scrollTop} on ${anchor.ownerTag})`,
  );
}

export async function checkStationHistoryScrollNative(
  page: Page,
  origin: URL,
  proof: string,
) {
  const historyRoute = new DelayedHistoryRoute();
  await historyRoute.install(page, origin.href);
  const history = page.locator("harborline-weather-history");
  await history.waitFor({ state: "visible" });
  await waitForHistorySeries(page);
  const settledPlotHeight = (await scrollProbe(page)).plotHeight;
  assert(
    settledPlotHeight >= 120,
    proof + ": native history plot reserves chart height",
  );
  await positionWeatherHistoryNearScrollEnd(page);
  const anchor = await scrollProbe(page);

  historyRoute.defer();
  await page.getByRole("button", { name: "Wind & Gusts", exact: true }).click();
  await waitForPlotStatus(page);
  assertScrollStable(
    proof + " reading Wind & Gusts",
    anchor,
    await scrollProbe(page),
    settledPlotHeight,
  );
  historyRoute.release();
  await waitForHistorySeries(page);
  const afterReading = await scrollProbe(page);
  assert(
    afterReading.scrollTop >= anchor.scrollTop - 2,
    proof + ": scroll jumped after reading fetch settled",
  );
  assert.equal(afterReading.pressed, "Wind & Gusts");

  const readingAnchor = await scrollProbe(page);
  historyRoute.defer();
  await page.getByRole("button", { name: "7d", exact: true }).click();
  await waitForPlotStatus(page);
  assertScrollStable(
    proof + " range 7d",
    readingAnchor,
    await scrollProbe(page),
    settledPlotHeight,
  );
  historyRoute.release();
  await waitForHistorySeries(page);
  const afterRange = await scrollProbe(page);
  assert(
    afterRange.scrollTop >= readingAnchor.scrollTop - 2,
    proof + ": scroll jumped after range fetch settled",
  );

  const pressureAnchor = await scrollProbe(page);
  historyRoute.defer();
  await page.getByRole("button", { name: "Pressure", exact: true }).click();
  await waitForPlotStatus(page);
  const pressureLoading = await scrollProbe(page);
  assert(
    pressureLoading.summaryHeight >= 40,
    proof + ": pressure summary should render during fetch",
  );
  assertScrollStable(
    proof + " reading Pressure",
    pressureAnchor,
    pressureLoading,
    settledPlotHeight,
  );
  historyRoute.release();
  await waitForHistorySeries(page);

  historyRoute.defer();
  await page.getByRole("button", { name: "Rain", exact: true }).click();
  await page.getByRole("button", { name: "Light", exact: true }).click();
  await waitForPlotStatus(page);
  assertScrollStable(
    proof + " rapid Light",
    pressureAnchor,
    await scrollProbe(page),
    settledPlotHeight,
  );
  historyRoute.release();
  await waitForHistorySeries(page);

  await page.getByRole("button", { name: "24h", exact: true }).click();
  await waitForHistorySeries(page);
  const cachedAnchor = await scrollProbe(page);
  await page.getByRole("button", { name: "6h", exact: true }).click();
  await waitForHistorySeries(page);
  await page.getByRole("button", { name: "6h", exact: true }).click();
  const cachedAgain = await scrollProbe(page);
  assert(
    Math.abs(cachedAgain.controlsTop! - cachedAnchor.controlsTop!) <= 2,
    proof + ": cached range selection moved controls",
  );
  assert(
    !cachedAgain.loadingStatus,
    proof + ": cached range should not reload",
  );

  historyRoute.failOnce();
  historyRoute.defer();
  await page
    .getByRole("button", { name: "Temperature & Dew Point", exact: true })
    .click();
  await waitForPlotStatus(page);
  const errorProbe = await scrollProbe(page);
  assert(
    errorProbe.plotHeight >= settledPlotHeight - 4,
    proof + ": error plot shell collapsed",
  );
  assert(
    errorProbe.loadingStatus && !errorProbe.plottedSeries,
    proof + ": error should use status shell without series",
  );
  const statusText = await history.evaluate((host) =>
    host.shadowRoot
      ?.querySelector(".wx-plot-status[role='status']")
      ?.textContent?.trim(),
  );
  assert.match(statusText ?? "", /Station history is unavailable/i);
  historyRoute.release();

  await page.getByRole("button", { name: "Rain", exact: true }).focus();
  await page.keyboard.press("Enter");
  await waitForHistorySeries(page);
  console.log(
    "PASS native Station History scroll",
    proof,
    "scroll-owner=" + anchor.ownerTag,
  );
}
