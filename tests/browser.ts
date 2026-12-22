/** Optional test of the same generated entry in a disposable, fictional Home Assistant. */
import assert from "node:assert/strict";
import { mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { chromium } from "playwright";
import type { HomeAssistant, LovelaceCard } from "../src/types.js";
import type { Locator, Page } from "playwright";
import { parse } from "yaml";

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
const proofRoot = resolve(".local/render-proof");
await mkdir(proofRoot, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.HARBORLINE_CHROMIUM || undefined,
});
const nativeNavigation = process.env.HARBORLINE_NATIVE_NAVIGATION === "1";
type Palette = "light" | "dark";
const verifyTheme = process.env.HARBORLINE_VERIFY_THEME === "1";
const proofTheme:
  | { Harborline: { modes: Record<Palette, Record<string, string>> } }
  | undefined = verifyTheme
  ? parse(
      await readFile(
        resolve(localRoot, "proof-theme/themes/harborline.yaml"),
        "utf8",
      ),
    )
  : undefined;
const themeMeasurements: object[] = [];

async function checkHomeMasthead(masthead: Locator, width: number) {
  await masthead
    .getByRole("heading", { level: 1, name: "Hello, Harborline!", exact: true })
    .waitFor({ state: "visible" });
  assert.equal(await masthead.locator("h1").count(), 1, "One Home H1");
  const clock = masthead.locator(".clock");
  assert.equal(
    await clock.isVisible(),
    width > 700,
    "Preserve the clock breakpoint",
  );
  const observed = await masthead.evaluate((el) => {
    const shadow = el.shadowRoot;
    const value = (selector: string) =>
      shadow?.querySelector(selector)?.textContent;
    return {
      now: Date.now(),
      date: value(".date"),
      minute: value(".minute"),
      seconds: value(".seconds"),
      period: value(".period"),
      sun: Array.from(
        shadow?.querySelectorAll<HTMLTimeElement>(".sun-times time") ?? [],
      ).map((node) => ({
        label: node.textContent,
        iso: node.dateTime,
        aria: node.getAttribute("aria-label"),
        hidden: node.parentElement?.hidden,
      })),
    };
  });
  const date = new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  const time = new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
  // The fresh fixture uses UTC, unlike the browser. Tolerate a one-second paint boundary.
  assert(
    [0, 1000, 2000].some((lag) => {
      const stamp = new Date(observed.now - lag);
      const parts = Object.fromEntries(
        time.formatToParts(stamp).map(({ type, value }) => [type, value]),
      );
      return (
        observed.date === date.format(stamp) &&
        observed.minute === parts.hour + ":" + parts.minute &&
        observed.seconds === ":" + parts.second &&
        observed.period === parts.dayPeriod
      );
    }),
    "Clock text must use the Home Assistant time zone, including seconds and date",
  );
  assert.equal(observed.sun.length, 2);
  const solar = new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "short",
  });
  for (const [index, entry] of observed.sun.entries()) {
    assert(
      !entry.hidden && Date.parse(entry.iso) > observed.now,
      "Future solar event",
    );
    const stamp = new Date(entry.iso);
    const day =
      date.format(stamp) === observed.date ? "" : weekday.format(stamp) + " ";
    const label = day + solar.format(stamp);
    assert.equal(entry.label, label);
    assert.equal(entry.aria, (index === 0 ? "Sunrise: " : "Sunset: ") + label);
  }
  assert(
    await masthead.locator("blockquote").isHidden(),
    "Unconfigured quote is omitted",
  );

  // Exercise optional quote binding only inside the disposable browser; never write Lovelace or a device.
  await masthead.evaluate((element) => {
    const heading = element as LovelaceCard<Record<string, unknown>> & {
      hass?: HomeAssistant;
    };
    heading.setConfig({
      title: "Home",
      clock: {
        greeting: true,
        sun_entity: "sun.harborline_example_daylight",
        quote_entity: "sensor.harborline_example_heading_quote",
      },
    });
  });
  await masthead
    .getByText("Small things make a good day.", { exact: true })
    .waitFor({ state: "visible" });
  await masthead
    .getByText("— Harborline fixture", { exact: true })
    .waitFor({ state: "visible" });
  assert.equal(
    await masthead.locator("h1").count(),
    1,
    "Quote must not add another title",
  );
  console.log(
    "PASS shared Home masthead: one title, HA time zone/seconds, sunrise/sunset, greeting and optional quote",
    width,
  );
}

async function recordThemedHeading(
  page: Page,
  host: Locator,
  primaryCard: Locator,
  view: "home" | "weather" | "appliances",
  width: number,
  palette: Palette,
  name: string,
) {
  if (!proofTheme) return;
  const heading = host.getByRole("heading", { level: 1, name, exact: true });
  await heading.waitFor({ state: "visible" });
  await page.waitForFunction(() => {
    const families = [...document.fonts].map((font) =>
      font.family.replace(/["']/g, ""),
    );
    return ["Harborline Libre Baskerville", "Harborline Lato"].every((family) =>
      families.includes(family),
    );
  });
  const fonts = await page.evaluate(async () => {
    const faces = await Promise.all([
      document.fonts.load('700 18px "Harborline Libre Baskerville"'),
      document.fonts.load('400 18px "Harborline Lato"'),
    ]);
    await document.fonts.ready;
    return faces.map((group) =>
      group.map((font) => [font.family, font.weight, font.status]),
    );
  });
  assert(fonts.every((group) => group.some((font) => font[2] === "loaded")));
  await page.waitForTimeout(200);
  const title = await heading.evaluate((el) => {
    function box(rect: DOMRect) {
      return [rect.x, rect.y, rect.width, rect.height].map(
        (n) => Math.round(n * 100) / 100,
      );
    }
    const style = getComputedStyle(el);
    const range = document.createRange();
    range.selectNodeContents(el);
    return {
      tag: el.tagName.toLowerCase(),
      text: el.textContent?.trim(),
      element: box(el.getBoundingClientRect()),
      textBox: box(range.getBoundingClientRect()),
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      fontFamily: style.fontFamily,
      fontSize: style.fontSize,
      lineHeight: style.lineHeight,
      fontWeight: style.fontWeight,
      letterSpacing: style.letterSpacing,
      color: style.color,
      canvas: style.getPropertyValue("--harborline-canvas").trim(),
      displayToken: style.getPropertyValue("--harborline-font-display").trim(),
    };
  });
  assert.equal(
    title.canvas.toLowerCase(),
    proofTheme.Harborline.modes[palette]["harborline-canvas"].toLowerCase(),
    "Expected the exact Harborline palette, not stock colors",
  );
  assert.match(title.fontFamily, /^"Harborline Libre Baskerville"/);
  assert.equal(title.fontSize, width === 390 ? "39px" : "74px");
  const box = await host.boundingBox();
  const first = await primaryCard.boundingBox();
  assert(box && first);
  const clock = view === "home" ? host.locator(".clock") : null;
  const clockVisible = clock ? await clock.isVisible() : null;
  const details = {
    variant: "restored",
    revision: process.env.HARBORLINE_HEADER_REVISION,
    themeRevision: process.env.HARBORLINE_HEADER_THEME_REVISION,
    view,
    width,
    palette,
    tag: "harborline-page-heading",
    title,
    box,
    firstContentY: Math.round(first.y * 100) / 100,
    clockVisible,
    clockBox: clockVisible ? await clock?.boundingBox() : null,
    clockText: clockVisible
      ? (await clock?.innerText())?.replace(/\s+/g, " ")
      : null,
    fonts,
  };
  themeMeasurements.push(details);
  console.log("HEADER_METRICS " + JSON.stringify(details));
  await page.screenshot({
    path: resolve(
      proofRoot,
      "themed-" + view + "-" + width + "-" + palette + ".png",
    ),
    animations: "disabled",
  });
}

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
      timezoneId: nativeNavigation ? "Pacific/Honolulu" : undefined,
    });
    const deviceWrites: string[] = [];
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
            if (data.domain !== "weather" || data.service !== "get_forecasts") {
              deviceWrites.push(`${data.domain}/${data.service}`);
              return;
            }
          }
        }
        transport.send(message);
      });
    });
    if (proofTheme)
      await page.clock.setFixedTime(new Date("2026-12-01T15:14:13Z"));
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
      const visibleCard = page
        .locator(check.card)
        .filter({ visible: true })
        .first();
      await visibleCard.waitFor({ state: "visible" });
      const proof = `${view}-${width}-${colorScheme}`;
      const canonical = page.locator("harborline-page-heading");
      if (view === "home") {
        if (nativeNavigation) {
          assert.equal(
            await canonical.count(),
            1,
            "Exactly one shared Home heading",
          );
          assert.equal(
            await page.locator("harborline-page").count(),
            0,
            "No Home wrapper",
          );
          await recordThemedHeading(
            page,
            canonical,
            visibleCard,
            "home",
            width,
            colorScheme,
            "Hello, Harborline!",
          );
          await checkHomeMasthead(canonical, width);
        } else {
          await page
            .locator(
              "harborline-page-heading, harborline-page, harborline-ui-live-heading",
            )
            .first()
            .waitFor({ state: "visible" });
        }
      } else if (view === "weather" || view === "appliances") {
        const title = view === "weather" ? "Weather" : "Appliances";
        const heading = canonical.getByRole("heading", {
          level: 1,
          name: title,
          exact: true,
        });
        assert.equal(await canonical.count(), 1, "One shared view heading");
        assert.equal(
          await canonical.locator(".clock").count(),
          0,
          "Title-only view heading",
        );
        assert.equal(
          await canonical.locator(".page-heading-slot:not([hidden])").count(),
          0,
          "Unconfigured slots hidden",
        );
        await heading.waitFor({ state: "visible" });
        assert.equal(
          await heading.count(),
          1,
          `${proof}: one visible shared heading expected`,
        );
        assert.equal(
          await page.locator("harborline-page").count(),
          0,
          `${proof}: no legacy wrapper`,
        );
        assert(
          await heading.evaluate(
            (node) => node.scrollWidth <= node.clientWidth + 2,
          ),
          `${proof}: heading overflow`,
        );
        await recordThemedHeading(
          page,
          canonical,
          visibleCard,
          view,
          width,
          colorScheme,
          title,
        );
      } else {
        await page
          .locator("harborline-page")
          .first()
          .waitFor({ state: "visible" });
      }
      if (nativeNavigation && view === "security")
        assert.equal(
          await canonical.count(),
          0,
          "Plain title migration must leave Security unchanged",
        );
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
    assert.deepEqual(errors, []);
    assert.deepEqual(deviceWrites, []);
    await context.close();
  }
} finally {
  await browser.close();
  if (proofTheme)
    await writeFile(
      resolve(proofRoot, "header-theme-metrics.json"),
      JSON.stringify(themeMeasurements, null, 2) + "\n",
    );
}
if (proofTheme)
  assert.equal(
    themeMeasurements.length,
    12,
    "Three views at two widths and two palettes",
  );
