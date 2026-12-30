/** Station History scroll stability on real disposable HA Sections views. */
import assert from "node:assert/strict";
import type { Locator, Page, Route } from "playwright";

const stationEntityPrefix = "sensor.harborline_example_station_";
const rainHistoryEntity = stationEntityPrefix + "precipitation_rate";
const lightHistoryEntity = stationEntityPrefix + "illuminance";
const routePattern = "**/api/history/period/**";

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
  blocked = 0;
  fulfilled = 0;
  interceptedEntitySets: string[][] = [];

  defer() {
    this.blocked = 0;
    this.interceptedEntitySets = [];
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
    await page.route(routePattern, async (route: Route) => {
      const url = new URL(route.request().url());
      const entities = url.searchParams.get("filter_entity_id");
      if (
        route.request().method() !== "GET" ||
        url.origin !== origin ||
        !entities?.includes(stationEntityPrefix)
      ) {
        return route.fallback();
      }
      const entityIds = entities.split(",");
      this.interceptedEntitySets.push(entityIds);
      this.blocked += 1;
      await this.gate;
      if (this.failNext) {
        this.failNext = false;
        this.fulfilled += 1;
        return route.fulfill({ status: 503, body: "fixture unavailable" });
      }
      this.fulfilled += 1;
      await route.fulfill({ json: syntheticHistory(entityIds) });
    });
  }

  async uninstall(page: Page) {
    await page.unroute(routePattern);
  }
}

function historyLocators(page: Page) {
  const host = page.locator("harborline-weather-history").first();
  return {
    host,
    plotSeries: host.locator(".wx-plot svg .wx-series").first(),
    plotStatus: host.locator(".wx-plot-status[role='status']").first(),
    plotLoading: host.locator(".wx-plot-status", {
      hasText: /Loading station history/i,
    }),
    plotUnavailable: host.locator(".wx-plot-status", {
      hasText: /Station history is unavailable/i,
    }),
  };
}

async function scrollProbe(host: Locator): Promise<ScrollProbe> {
  return host.evaluate((historyEl) => {
    const root = historyEl.shadowRoot;
    const controls = root?.querySelector(".wx-history-controls");
    const plot = root?.querySelector(".wx-plot");
    const summary = root?.querySelector(".wx-pressure-summary");
    const status = root?.querySelector(".wx-plot-status[role='status']");
    const series = plot?.querySelector("svg .wx-series");

    let best: HTMLElement | null = null;
    let ownerTag = historyEl.localName;
    let probe: Element | null = historyEl;
    while (probe) {
      if (
        probe instanceof HTMLElement &&
        probe.scrollHeight > probe.clientHeight + 4
      ) {
        best = probe;
        ownerTag = probe.localName;
      }
      const parentRoot = probe.getRootNode();
      probe =
        probe.parentElement ??
        (parentRoot instanceof ShadowRoot ? parentRoot.host : null);
    }
    const owner =
      best ??
      (historyEl instanceof HTMLElement ? historyEl : document.documentElement);
    const scrollTop =
      owner === document.documentElement || owner === document.body
        ? window.scrollY
        : owner.scrollTop;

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

async function waitForHistorySeries(host: Locator) {
  await host.locator(".wx-plot svg .wx-series").first().waitFor({
    state: "attached",
  });
}

async function waitForPlotStatus(host: Locator) {
  await host.locator(".wx-plot-status[role='status']").first().waitFor({
    state: "attached",
  });
}

async function positionWeatherHistoryNearScrollEnd(host: Locator) {
  await host.evaluate((historyEl) => {
    const controls = historyEl.shadowRoot?.querySelector(
      ".wx-history-controls",
    );
    if (!(controls instanceof HTMLElement)) {
      throw Error("Missing Station History controls");
    }
    controls.scrollIntoView({ block: "end", behavior: "instant" });

    let node: Element | null = historyEl;
    while (node) {
      if (
        node instanceof HTMLElement &&
        node.scrollHeight > node.clientHeight + 4
      ) {
        node.scrollTop = node.scrollHeight;
      }
      const root = node.getRootNode();
      node =
        node.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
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
  const { host, plotLoading, plotUnavailable } = historyLocators(page);
  await historyRoute.install(page, origin.origin);
  try {
    await host.waitFor({ state: "visible" });
    await waitForHistorySeries(host);
    const settledPlotHeight = (await scrollProbe(host)).plotHeight;
    assert(
      settledPlotHeight >= 120,
      proof + ": native history plot reserves chart height",
    );
    await positionWeatherHistoryNearScrollEnd(host);
    const anchor = await scrollProbe(host);

    historyRoute.defer();
    await page
      .getByRole("button", { name: "Wind & Gusts", exact: true })
      .click();
    await waitForPlotStatus(host);
    assert(
      historyRoute.blocked >= 1,
      proof + ": delayed reading never hit API",
    );
    assertScrollStable(
      proof + " reading Wind & Gusts",
      anchor,
      await scrollProbe(host),
      settledPlotHeight,
    );
    historyRoute.release();
    await waitForHistorySeries(host);
    const afterReading = await scrollProbe(host);
    assert(
      afterReading.scrollTop >= anchor.scrollTop - 2,
      proof + ": scroll jumped after reading fetch settled",
    );
    assert.equal(afterReading.pressed, "Wind & Gusts");

    const readingAnchor = await scrollProbe(host);
    historyRoute.defer();
    await page.getByRole("button", { name: "7d", exact: true }).click();
    await waitForPlotStatus(host);
    assert(historyRoute.blocked >= 1, proof + ": delayed range never hit API");
    assertScrollStable(
      proof + " range 7d",
      readingAnchor,
      await scrollProbe(host),
      settledPlotHeight,
    );
    historyRoute.release();
    await waitForHistorySeries(host);
    const afterRange = await scrollProbe(host);
    assert(
      afterRange.scrollTop >= readingAnchor.scrollTop - 2,
      proof + ": scroll jumped after range fetch settled",
    );

    const beforePressure = await scrollProbe(host);
    historyRoute.defer();
    await page.getByRole("button", { name: "Pressure", exact: true }).click();
    await waitForPlotStatus(host);
    const pressureLoading = await scrollProbe(host);
    assert(
      pressureLoading.summaryHeight >= 40,
      proof + ": pressure summary should render during fetch",
    );
    assertScrollStable(
      proof + " reading Pressure",
      beforePressure,
      pressureLoading,
      settledPlotHeight,
    );
    historyRoute.release();
    await waitForHistorySeries(host);

    const rapidAnchor = await scrollProbe(host);
    historyRoute.defer();
    await page.getByRole("button", { name: "Rain", exact: true }).click();
    await page.getByRole("button", { name: "Light", exact: true }).click();
    await waitForPlotStatus(host);
    assert(historyRoute.blocked >= 1, proof + ": rapid taps never blocked API");
    assert(
      historyRoute.interceptedEntitySets.some((ids) =>
        ids.includes(rainHistoryEntity),
      ),
      proof + ": rapid Rain never requested precipitation history",
    );
    assert(
      historyRoute.interceptedEntitySets.some((ids) =>
        ids.includes(lightHistoryEntity),
      ),
      proof + ": rapid Light never requested illuminance history",
    );
    assertScrollStable(
      proof + " rapid Light",
      rapidAnchor,
      await scrollProbe(host),
      settledPlotHeight,
    );
    historyRoute.release();
    await waitForHistorySeries(host);
    const afterRapid = await scrollProbe(host);
    assert.equal(afterRapid.pressed, "Light");
    assert(
      afterRapid.plottedSeries,
      proof + ": rapid Light never settled series",
    );

    await page.getByRole("button", { name: "24h", exact: true }).click();
    await waitForHistorySeries(host);
    await page.getByRole("button", { name: "6h", exact: true }).click();
    await waitForHistorySeries(host);
    const cachedAnchor = await scrollProbe(host);
    const fulfilledBefore = historyRoute.fulfilled;
    await page.getByRole("button", { name: "6h", exact: true }).click();
    await host
      .locator(".wx-plot-status", { hasText: /Loading station history/i })
      .waitFor({ state: "detached", timeout: 800 })
      .catch(() => undefined);
    const cachedAgain = await scrollProbe(host);
    assert.equal(
      historyRoute.fulfilled,
      fulfilledBefore,
      proof + ": cached range should not call Recorder again",
    );
    assert(
      Math.abs(cachedAgain.controlsTop! - cachedAnchor.controlsTop!) <= 2,
      proof + ": cached range selection moved controls",
    );
    assert(
      cachedAgain.plotHeight >= settledPlotHeight - 4,
      proof + ": cached range collapsed plot geometry",
    );

    historyRoute.failOnce();
    historyRoute.defer();
    await page
      .getByRole("button", { name: "Temperature & Dew Point", exact: true })
      .click();
    await plotLoading.waitFor({ state: "visible" });
    const loadingProbe = await scrollProbe(host);
    assert(
      loadingProbe.loadingStatus && !loadingProbe.plottedSeries,
      proof + ": loading shell should appear while Recorder is deferred",
    );
    historyRoute.release();
    await plotUnavailable.waitFor({ state: "visible" });
    const errorProbe = await scrollProbe(host);
    assert(
      errorProbe.plotHeight >= settledPlotHeight - 4,
      proof + ": error plot shell collapsed",
    );
    assert(
      !errorProbe.plottedSeries,
      proof + ": error should not keep plotted series",
    );

    await page.getByRole("button", { name: "Rain", exact: true }).focus();
    await page.keyboard.press("Enter");
    await waitForHistorySeries(host);
    console.log(
      "PASS native Station History scroll",
      proof,
      "scroll-owner=" + anchor.ownerTag,
    );
  } finally {
    await historyRoute.uninstall(page);
  }
}
