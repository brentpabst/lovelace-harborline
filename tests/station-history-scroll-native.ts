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
  maxWindowScrollY: number;
  controlsTop?: number;
  controlsBottom?: number;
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
    const controlsRect = controls?.getBoundingClientRect();

    const doc = document.documentElement;
    const maxWindowScrollY = Math.max(0, doc.scrollHeight - window.innerHeight);
    let ownerTag = "window";
    let scrollTop = window.scrollY;

    if (doc.scrollHeight <= doc.clientHeight + 4) {
      let best: HTMLElement | null = null;
      let bestOverflow = 0;
      let node: Element | null = historyEl;
      while (node) {
        if (node instanceof HTMLElement) {
          const style = getComputedStyle(node);
          const overflowY = style.overflowY;
          const scrollable =
            node.scrollHeight > node.clientHeight + 4 &&
            (overflowY === "auto" ||
              overflowY === "scroll" ||
              overflowY === "overlay");
          const overflow = node.scrollHeight - node.clientHeight;
          if (scrollable && overflow > bestOverflow) {
            best = node;
            bestOverflow = overflow;
            ownerTag = node.localName;
          }
        }
        const parentRoot = node.getRootNode();
        node =
          node.parentElement ??
          (parentRoot instanceof ShadowRoot ? parentRoot.host : null);
      }
      if (best) scrollTop = best.scrollTop;
    }

    return {
      ownerTag,
      scrollTop,
      windowScrollY: window.scrollY,
      maxWindowScrollY,
      controlsTop: controlsRect?.top,
      controlsBottom: controlsRect?.bottom,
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

async function positionWeatherHistoryNearScrollEnd(
  host: Locator,
  proof: string,
) {
  await host.evaluate((historyEl) => {
    const doc = document.documentElement;
    const controls = historyEl.shadowRoot?.querySelector(
      ".wx-history-controls",
    );
    if (!(controls instanceof HTMLElement)) {
      throw Error("Missing Station History controls");
    }
    const maxY = Math.max(0, doc.scrollHeight - window.innerHeight);
    window.scrollTo(0, maxY);
    const rect = controls.getBoundingClientRect();
    if (rect.top < -2 || rect.bottom > window.innerHeight + 2) {
      throw Error(
        "History controls left viewport after near-end scroll " +
          JSON.stringify({
            scrollY: window.scrollY,
            maxY,
            controls: { top: rect.top, bottom: rect.bottom },
            innerHeight: window.innerHeight,
          }),
      );
    }
    if (maxY > 80 && window.scrollY < maxY * 0.4) {
      throw Error(
        "Page scroll did not reach the lower fixture range " +
          JSON.stringify({ scrollY: window.scrollY, maxY }),
      );
    }
  });
  await assertHistoryControlsVisible(host, proof + " after near-end scroll");
}

async function assertHistoryControlsVisible(host: Locator, proof: string) {
  const layout = await scrollProbe(host);
  assert(
    layout.controlsTop !== undefined &&
      layout.controlsBottom !== undefined &&
      layout.controlsTop >= -2 &&
      layout.controlsBottom <=
        (await host.evaluate(() => window.innerHeight)) + 2,
    proof +
      ": history controls must stay in the viewport " +
      JSON.stringify(layout),
  );
}

async function captureScrollAnchor(host: Locator, proof: string) {
  await assertHistoryControlsVisible(host, proof + " before anchor");
  return scrollProbe(host);
}

async function clickHistoryButton(host: Locator, proof: string, name: string) {
  const button = host.getByRole("button", { name, exact: true });
  await button.waitFor({ state: "visible" });
  const box = await button.boundingBox();
  assert(
    box &&
      box.y >= -2 &&
      box.y + box.height <= host.page().viewportSize()!.height + 2,
    proof +
      `: "${name}" must be in the viewport before click (box=${JSON.stringify(box)})`,
  );
  // Temporary hosted diagnostic; not a release assertion change.
  if (name === "Wind & Gusts") {
    await host.evaluate((element) => {
      const entries: unknown[] = [];
      const record = (event: Event) => {
        const controls = element.shadowRoot?.querySelector(".wx-history-controls");
        const target = event.composedPath()[0] as HTMLElement;
        entries.push({ type: event.type, y: window.scrollY, controls: controls?.getBoundingClientRect().top, tag: target?.localName, action: target?.dataset?.action });
      };
      for (const type of ["scroll", "pointerdown", "mousedown", "focusin", "focusout", "click", "pointerup"]) {
        document.addEventListener(type, record, true);
      }
      (element as HTMLElement & { scrollDiagnostic?: unknown[] }).scrollDiagnostic = entries;
    });
    console.log("SCROLL_DIAG before", JSON.stringify(await scrollProbe(host)));
  }
  await button.click();
  if (name === "Wind & Gusts") {
    console.log("SCROLL_DIAG after", JSON.stringify(await scrollProbe(host)));
    console.log("SCROLL_DIAG events", JSON.stringify(await host.evaluate((element) => (element as HTMLElement & { scrollDiagnostic?: unknown[] }).scrollDiagnostic)));
  }
}

function probeDiagnostic(anchor: ScrollProbe, sample: ScrollProbe) {
  return JSON.stringify({ anchor, sample });
}

function assertScrollStable(
  label: string,
  anchor: ScrollProbe,
  sample: ScrollProbe,
  minPlotHeight: number,
) {
  assert(
    sample.plotHeight >= minPlotHeight - 4,
    `${label}: native plot height collapsed (${sample.plotHeight} vs ${minPlotHeight}) ${probeDiagnostic(anchor, sample)}`,
  );
  assert(
    !sample.staleDuringLoad,
    `${label}: stale chart series visible during loading status ${probeDiagnostic(anchor, sample)}`,
  );
  assert(
    anchor.controlsTop !== undefined &&
      sample.controlsTop !== undefined &&
      Math.abs(sample.controlsTop - anchor.controlsTop) <= 2,
    `${label}: history controls moved in the viewport ${probeDiagnostic(anchor, sample)}`,
  );
  assert(
    sample.scrollTop >= anchor.scrollTop - 2,
    `${label}: native scroll owner jumped upward (${sample.scrollTop} vs ${anchor.scrollTop} on ${anchor.ownerTag}) ${probeDiagnostic(anchor, sample)}`,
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
    await positionWeatherHistoryNearScrollEnd(host, proof);
    const anchor = await captureScrollAnchor(host, proof);
    assert(
      anchor.maxWindowScrollY < 40 || anchor.windowScrollY >= 40,
      proof +
        ": fixture must scroll the dashboard before history interactions " +
        JSON.stringify(anchor),
    );

    historyRoute.defer();
    await clickHistoryButton(host, proof, "Wind & Gusts");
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

    const readingAnchor = await captureScrollAnchor(host, proof + " range");
    historyRoute.defer();
    await clickHistoryButton(host, proof, "7d");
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

    const beforePressure = await captureScrollAnchor(host, proof + " pressure");
    historyRoute.defer();
    await clickHistoryButton(host, proof, "Pressure");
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

    const rapidAnchor = await captureScrollAnchor(host, proof + " rapid");
    historyRoute.defer();
    await clickHistoryButton(host, proof, "Rain");
    await clickHistoryButton(host, proof, "Light");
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

    await clickHistoryButton(host, proof, "24h");
    await waitForHistorySeries(host);
    await clickHistoryButton(host, proof, "6h");
    await waitForHistorySeries(host);
    const cachedAnchor = await captureScrollAnchor(host, proof + " cached");
    const fulfilledBefore = historyRoute.fulfilled;
    await clickHistoryButton(host, proof, "6h");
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
    await clickHistoryButton(host, proof, "Temperature & Dew Point");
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

    const rainButton = host.getByRole("button", { name: "Rain", exact: true });
    await assertHistoryControlsVisible(host, proof + " keyboard");
    await rainButton.focus();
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
