/** Optional test of the same generated entry in a disposable, fictional Home Assistant. */
import assert from "node:assert/strict";
import { mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { chromium } from "playwright";
import type { HomeAssistant, LovelaceCard } from "../src/types.js";
import type { Locator, Page } from "playwright";
import { parse } from "yaml";
import { demoCalendar } from "./ha-fixtures.ts";
import {
  nativeProfiles,
  nativeSuite,
  runsBrowser,
  runsGallery,
} from "./native-suite.ts";
import { checkSharedShellStyles } from "./shared-shell-browser.ts";
import { checkNativeComposition } from "./ha-composition-browser.ts";
import {
  shellParityPath,
  verifyCardShellParity,
} from "./ha-card-shell-parity.ts";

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
const nativeLayout = process.env.HARBORLINE_NATIVE_LAYOUT === "1";
const nativeComposition = process.env.HARBORLINE_NATIVE_COMPOSITION === "1";
const nativePath = "/" + route + "/native-layout-comparison";
const suite = nativeSuite(process.env.HARBORLINE_NATIVE_SUITE);
const profiles = nativeProfiles(suite, nativeComposition);
assert(
  runsBrowser(suite),
  "Editor shard must run through the disposable verifier",
);
assert(
  suite !== "gallery" || process.env.HARBORLINE_WIKI_ARTIFACTS,
  "Gallery shard requires its artifact path",
);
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
        resolve(
          process.env.HARBORLINE_WIKI_THEME_ROOT ??
            resolve(localRoot, "proof-theme"),
          "themes/harborline.yaml",
        ),
        "utf8",
      ),
    )
  : undefined;
const themeMeasurements: { view: string; width: number; palette: Palette }[] =
  [];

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

async function checkNativeDrawerScroll(dialog: Locator, proof: string) {
  const geometry = await dialog.evaluate((node) => {
    const content = node.querySelectorAll(
      ":scope > [data-harborline-drawer-body]",
    );
    return {
      regions: content.length,
      body: content[0] ? getComputedStyle(content[0]).overflowY : "",
      chrome: getComputedStyle(node).overflowY,
    };
  });
  assert.equal(geometry.regions, 1, proof + ": one content scroll owner");
  assert.equal(geometry.body, "auto", proof + ": scroll the content");
  assert(
    ["hidden", "clip"].includes(geometry.chrome),
    proof + ": keep the chrome in place",
  );
}

async function checkSecurityActivity(
  page: Page,
  header: Locator,
  proof: string,
) {
  await header
    .getByRole("heading", { name: "Security", level: 1, exact: true })
    .waitFor({ state: "visible" });
  assert.equal(
    await header.locator("h1").count(),
    1,
    proof + ": one Security H1",
  );
  assert.equal(
    await page
      .locator("harborline-page, harborline-ui-security-navigation")
      .count(),
    0,
    proof + ": no page wrapper",
  );
  assert.equal(
    await page.locator("hui-sections-view").count(),
    1,
    proof + ": native Sections",
  );
  for (const tag of [
    "harborline-security-alarm",
    "harborline-security-entry",
    "harborline-security-cameras",
  ]) {
    await page.locator(tag).waitFor({ state: "visible" });
    assert.equal(await page.locator(tag).count(), 1);
  }
  const timeline = page.locator("harborline-security-timeline");
  assert.equal(await timeline.count(), 0, "Timeline loads only in the drawer");
  const trigger = header.getByRole("button", {
    name: "Open security activity",
    exact: true,
  });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const drawer = page.getByRole("dialog", {
    name: "Recent activity",
    exact: true,
  });
  await drawer.waitFor({ state: "visible" });
  await checkNativeDrawerScroll(drawer, proof + " Activity");
  const close = drawer.getByRole("button", {
    name: "Close activity",
    exact: true,
  });
  assert(
    await close.evaluate((node) => node.matches(":focus")),
    "Focus starts on the drawer close button",
  );
  assert.equal(await timeline.count(), 1, "One mounted read-only timeline");
  const range = drawer.getByRole("combobox", { name: "Activity time range" });
  await range.selectOption("6");
  const entries = drawer.getByRole("button", {
    name: "Entry points",
    exact: true,
  });
  await entries.click();
  assert.equal(await entries.getAttribute("aria-pressed"), "true");
  const record = drawer.getByRole("button", { name: /Demo contact opened/i });
  await record.click();
  const detail = page.getByRole("dialog", {
    name: "Demo contact opened",
    exact: true,
  });
  const history = detail.getByRole("link", { name: /Open HA History/ });
  await history.waitFor({ state: "visible" });
  await checkNativeDrawerScroll(detail, proof + " nested activity detail");
  assert.equal(
    new URL((await history.getAttribute("href"))!, origin).searchParams.get(
      "entity_id",
    ),
    "binary_sensor.harborline_example_sample_contact",
  );
  await page.keyboard.press("Escape");
  await detail.waitFor({ state: "hidden" });
  await drawer.waitFor({ state: "visible" });
  await record.and(page.locator(":focus")).waitFor({ state: "visible" });
  assert(
    await drawer.evaluate((node) => node.scrollWidth <= node.clientWidth + 2),
    proof + ": drawer fits the viewport",
  );
  await page.screenshot({
    path: resolve(proofRoot, "activity-" + proof + ".png"),
    animations: "disabled",
  });
  await page.keyboard.press("Escape");
  await drawer.waitFor({ state: "hidden" });
  await timeline.waitFor({ state: "detached" });
  await trigger.and(page.locator(":focus")).waitFor({ state: "visible" });

  await page.keyboard.press("Enter");
  await drawer.waitFor({ state: "visible" });
  assert.equal(await range.inputValue(), "6");
  assert.equal(await entries.getAttribute("aria-pressed"), "true");
  await close.click();
  await timeline.waitFor({ state: "detached" });
  await trigger.and(page.locator(":focus")).waitFor({ state: "visible" });
  console.log(
    "PASS shared Security heading and Recorder drawer with focus restoration",
    proof,
  );
}

/** Read the actual owning Sections shadow tree, never an outgoing view. */
async function sectionGutterState(heading: Locator) {
  return heading.evaluate((element) => {
    for (
      let root = element.getRootNode();
      root instanceof ShadowRoot;
      root = root.host.getRootNode()
    ) {
      if (root.host.localName !== "hui-sections-view") continue;
      const links = [
        ...root.querySelectorAll<HTMLLinkElement>(
          "link[data-harborline-section-spacing]",
        ),
      ];
      return {
        gap: getComputedStyle(root.host)
          .getPropertyValue("--ha-section-grid-column-gap")
          .trim(),
        links: links.length,
        loaded: links.filter((link) => Boolean(link.sheet)).length,
      };
    }
    return null;
  });
}

async function verifySectionGutters(
  page: Page,
  heading: Locator,
  optedIn: boolean,
) {
  const expected = optedIn
    ? { gap: "16px", links: 1, loaded: 1 }
    : { gap: "", links: 0, loaded: 0 };
  // The native status Tile and the external opt-in stylesheet load
  // independently. Wait for actual CSS readiness, retaining the exact
  // computed value and proving one owner link (or no leak after navigation).
  const deadline = Date.now() + 10_000;
  let observed = await sectionGutterState(heading);
  while (
    (observed?.gap !== expected.gap ||
      observed?.links !== expected.links ||
      observed?.loaded !== expected.loaded) &&
    Date.now() < deadline
  ) {
    await page.waitForTimeout(40);
    observed = await sectionGutterState(heading);
  }
  assert.deepEqual(
    observed,
    expected,
    optedIn
      ? "Weather uses opt-in even gutters from one loaded stylesheet"
      : "Appliances retains native default gutters after leaving Weather",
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
  // HA resolves theme variables asynchronously on a cold context. Do not
  // sample the palette while the stock theme is still being initialized.
  const expectedCanvas =
    proofTheme.Harborline.modes[palette]["harborline-canvas"].toLowerCase();
  // Re-resolve the locator after each paint; cold startup can replace the H1.
  const deadline = Date.now() + 30_000;
  let actualCanvas: string;
  do {
    actualCanvas = await heading.evaluate((element) =>
      getComputedStyle(element)
        .getPropertyValue("--harborline-canvas")
        .trim()
        .toLowerCase(),
    );
    if (actualCanvas === expectedCanvas) break;
    await page.waitForTimeout(100);
  } while (Date.now() < deadline);
  assert.equal(
    actualCanvas,
    expectedCanvas,
    `Harborline palette: ${width} ${palette}`,
  );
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
  const headingHostWidth = await host.evaluate((element) => {
    const css = getComputedStyle(element);
    const width = parseFloat(css.width);
    return css.boxSizing === "border-box"
      ? width -
          parseFloat(css.paddingInlineStart) -
          parseFloat(css.paddingInlineEnd) -
          parseFloat(css.borderInlineStartWidth) -
          parseFloat(css.borderInlineEndWidth)
      : width;
  });
  const clamp = (min: number, value: number, max: number) =>
    Math.max(min, Math.min(value, max));
  // The shared clock masthead now reflows by its actual content-box width,
  // while undated page headings retain the original viewport title scale.
  const expectedTitlePx =
    view === "home" && width > 700 && headingHostWidth <= 650
      ? Math.min(
          clamp(42, width * 0.06, 74),
          clamp(30, headingHostWidth * 0.11, 48),
        )
      : view === "home" && width <= 700 && headingHostWidth <= 340
        ? clamp(30, headingHostWidth * 0.11, 37)
        : width <= 700
          ? clamp(37, width * 0.1, 48)
          : clamp(42, width * 0.06, 74);
  assert(
    Math.abs(parseFloat(title.fontSize) - expectedTitlePx) < 0.01,
    `Expected ${expectedTitlePx}px at ${width}px viewport / ${headingHostWidth}px card, got ${title.fontSize}`,
  );
  const box = await host.boundingBox();
  const first = await primaryCard.boundingBox();
  assert(box && first);
  const clock = view === "home" ? host.locator(".clock") : null;
  const clockVisible = clock ? await clock.isVisible() : null;
  const clockTypography = clockVisible
    ? await host.evaluate((element) => {
        const root = element.shadowRoot!;
        return Object.fromEntries(
          ["minute", "seconds", "period", "date"].map((role) => {
            const node = root.querySelector(".clock ." + role);
            if (!node) throw Error("Clock role missing: " + role);
            const css = getComputedStyle(node);
            return [
              role,
              {
                family: css.fontFamily,
                size: css.fontSize,
                weight: css.fontWeight,
                lineHeight: css.lineHeight,
              },
            ];
          }),
        );
      })
    : null;
  if (clockTypography) {
    for (const role of ["minute", "seconds", "period"])
      assert.match(
        clockTypography[role].family,
        /^"Harborline Libre Baskerville"/,
      );
    assert.match(clockTypography.date.family, /^"Harborline Lato"/);
  }
  const details = {
    variant: "restored",
    revision: process.env.HARBORLINE_HEADER_REVISION,
    themeRevision: process.env.HARBORLINE_HEADER_THEME_REVISION,
    view,
    width,
    palette,
    tag: "harborline-header",
    title,
    box,
    firstContentY: Math.round(first.y * 100) / 100,
    clockVisible,
    clockTypography,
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
  home: {
    card: "harborline-card:has([data-harborline-accent-card])",
    drawers: ["View calendar"],
  },
  security: {
    card: "harborline-security-alarm",
    drawers: ["Open security activity"],
  },
  weather: { card: "harborline-weather", drawers: [] },
  appliances: {
    card: "harborline-appliances",
    drawers: [
      "Open Demo washer details",
      "Open Demo dryer details",
      "Open Demo dishwasher details",
    ],
  },
} as const;
try {
  for (const [width, colorScheme] of profiles) {
    const compositionOnly = ![390, 768, 1366].includes(width);
    const context = await browser.newContext({
      storageState: state,
      viewport: { width, height: 900 },
      colorScheme,
      hasTouch: width === 390,
      isMobile: width === 390,
      timezoneId: nativeNavigation ? "Pacific/Honolulu" : undefined,
    });
    if (proofTheme) {
      // Seed the same per-browser preference used by HA's theme picker. Pixel
      // emulation alone does not control a persisted HA profile's color mode.
      await context.addInitScript((dark) => {
        window.localStorage.setItem(
          "selectedTheme",
          JSON.stringify({ theme: "Harborline", dark }),
        );
      }, colorScheme === "dark");
    }
    const deviceWrites: string[] = [];
    const mockedClimateCalls: Record<string, unknown>[] = [];
    let checkingNativeControls = false;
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
            const target =
              data.target?.entity_id ?? data.service_data?.entity_id;
            if (
              checkingNativeControls &&
              data.domain === "climate" &&
              (target === "climate.harborline_example_studio" ||
                (Array.isArray(target) &&
                  target.length === 1 &&
                  target[0] === "climate.harborline_example_studio")) &&
              ["set_temperature", "set_hvac_mode"].includes(data.service)
            ) {
              mockedClimateCalls.push(data);
              ws.send(
                JSON.stringify({
                  id: data.id,
                  type: "result",
                  success: true,
                  result: { context: {}, response: null },
                }),
              );
              return;
            }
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
    if (nativeNavigation && !compositionOnly)
      await page.goto(new URL(`/${route}/home`, origin).href);
    for (const [view, check] of compositionOnly ? [] : Object.entries(views)) {
      // Freeze the clock only for the Home masthead screenshot. Recorder
      // fixtures are seeded at real wall-clock time; Activity ranges must use
      // that same clock or the themed test filters out every recorded event.
      if (proofTheme && view === "security")
        await page.clock.setFixedTime(new Date());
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
      if (
        proofTheme &&
        view === "home" &&
        process.env.HARBORLINE_DISPOSABLE_HA === "1"
      ) {
        // The frontend subscribes to the user's persisted theme in Core, which
        // can overwrite localStorage on the next browser context. Set that
        // preference through HA's own frontend user-data API and await its
        // subscription before testing the native computed palette.
        const preference = {
          theme: "Harborline",
          dark: colorScheme === "dark",
        };
        await page.waitForFunction(() => {
          const app = document.querySelector("home-assistant") as unknown as {
            hass?: { connection?: unknown; themes?: unknown };
          } | null;
          return Boolean(app?.hass?.connection && app.hass.themes);
        });
        await page.evaluate(async (value) => {
          const app = document.querySelector("home-assistant") as unknown as {
            hass: {
              connection: {
                sendMessagePromise: (
                  message: Record<string, unknown>,
                ) => Promise<unknown>;
              };
            };
          };
          await app.hass.connection.sendMessagePromise({
            type: "frontend/set_user_data",
            key: "theme",
            value,
          });
        }, preference);
        await page.waitForFunction((expected) => {
          const app = document.querySelector("home-assistant") as unknown as {
            hass?: {
              selectedTheme?: { theme?: string; dark?: boolean };
              themes?: { darkMode?: boolean };
            };
          } | null;
          return (
            app?.hass?.selectedTheme?.theme === expected.theme &&
            app.hass.selectedTheme.dark === expected.dark &&
            app.hass.themes?.darkMode === expected.dark
          );
        }, preference);
      }
      const proof = `${view}-${width}-${colorScheme}`;
      const canonical = page.locator("harborline-header");
      if (view === "home") {
        if (process.env.HARBORLINE_DISPOSABLE_HA === "1") {
          if (process.env.HARBORLINE_TEST_CALENDAR_PRO_MODULE) {
            await visibleCard
              .locator("calendar-card-pro")
              .waitFor({ state: "visible" });
            await visibleCard
              .getByText(demoCalendar.allDaySummary, { exact: true })
              .first()
              .waitFor({ state: "visible" });
          } else {
            await visibleCard
              .getByText("Calendar Card Pro unavailable", { exact: true })
              .waitFor({ state: "visible" });
          }
        }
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
          const expected = [
            ["harborline-security-summary", ".card.security"],
            ["harborline-weather", ".card.weather"],
            ["harborline-team-scoreboard", ".card.scoreboard"],
          ] as const;
          for (const [tag, full] of expected) {
            const card = page.locator(tag);
            assert.equal(await card.count(), 1, proof + " single " + tag);
            const cardWidth = await card.evaluate((outer) => {
              const inner = outer;
              return inner?.clientWidth ?? 0;
            });
            assert(cardWidth > 0, proof + " measured " + tag);
            const presentation = cardWidth <= 280 ? ".home-status-pill" : full;
            await card.locator(presentation).waitFor({ state: "visible" });
          }
          if (proofTheme && width === 390) {
            const assist = page
              .locator(
                'harborline-card ha-card[data-harborline-surface="pill"]',
              )
              .filter({ visible: true });
            // The example Home uses full-width Security, whereas the paired
            // composition fixture exercises the actual two-up compact pills.
            await assist.waitFor({ state: "visible" });
            const tint =
              proofTheme.Harborline.modes[colorScheme]["harborline-tint"];
            assert.match(tint, /^#[0-9a-f]{6}$/i);
            const channels = tint
              .slice(1)
              .match(/.{2}/g)!
              .map((part) => parseInt(part, 16));
            assert.equal(
              await assist.evaluate(
                (el) => getComputedStyle(el).backgroundColor,
              ),
              `rgb(${channels.join(", ")})`,
              proof + " generic Assist uses the public theme tint",
            );
          }
        } else {
          await page
            .locator(
              "harborline-header, harborline-page, harborline-ui-live-heading",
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
        if (view === "weather" && nativeNavigation) {
          await canonical
            .getByText("Station battery", { exact: true })
            .waitFor();
          assert.equal(
            await canonical.locator(".page-heading-slot:not([hidden])").count(),
            1,
            "Weather retains a native station status slot",
          );
          await verifySectionGutters(page, canonical, true);
        } else {
          assert.equal(
            await canonical.locator(".page-heading-slot:not([hidden])").count(),
            0,
            "Unconfigured slots hidden",
          );
          if (view === "appliances" && nativeNavigation)
            await verifySectionGutters(page, canonical, false);
        }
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
      } else if (nativeNavigation) {
        assert.equal(
          await canonical.count(),
          1,
          proof + ": shared Security heading",
        );
        await checkSecurityActivity(page, canonical, proof);
      } else {
        await page
          .locator(
            "harborline-header, harborline-page, harborline-ui-security-navigation",
          )
          .first()
          .waitFor({ state: "visible" });
      }
      if (nativeNavigation) {
        await checkSharedShellStyles(
          page,
          proof + (proofTheme ? " Harborline" : " stock"),
          view !== "weather",
          Boolean(proofTheme),
        );
        const cards = page.locator("ha-card:visible");
        const geometry = await cards.evaluateAll((elements) =>
          elements.map((node) => {
            const rect = node.getBoundingClientRect();
            const style = getComputedStyle(node);
            return {
              width: rect.width,
              height: rect.height,
              left: rect.left,
              right: rect.right,
              radius: style.borderTopLeftRadius,
            };
          }),
        );
        assert(geometry.length > 0, proof + ": rendered cards");
        for (const card of geometry) {
          assert(
            card.width > 0 && card.height > 0,
            proof + ": positive card geometry",
          );
          assert(
            card.left >= -2 && card.right <= width + 2,
            proof + ": card within viewport",
          );
        }
        console.log("VISUAL_CARD_GEOMETRY", proof, JSON.stringify(geometry));
      }
      await page.screenshot({
        path: resolve(proofRoot, proof + ".png"),
        animations: "disabled",
      });
      for (const name of nativeNavigation && view === "security"
        ? []
        : check.drawers) {
        await page.getByRole("button", { name, exact: true }).first().click();
        const dialog = page.getByRole("dialog").first();
        await dialog.waitFor({ state: "visible" });
        assert(
          await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 2),
          `${proof} ${name}: overflow`,
        );
        if (nativeNavigation)
          await checkNativeDrawerScroll(dialog, proof + " " + name);
        if (
          name === "View calendar" &&
          process.env.HARBORLINE_DISPOSABLE_HA === "1"
        ) {
          await dialog.getByText("Next 7 days", { exact: true }).waitFor();
          const icon = dialog.locator(
            ".sheet-device[icon='mdi:calendar-outline']",
          );
          await icon.waitFor();
          // Real HA supplies the icon's SVG; unlike the synthetic renderer proof,
          // require the actual native glyph to be painted.
          await icon.locator("svg").first().waitFor({ state: "visible" });
          const glyph = await icon.locator("svg").first().boundingBox();
          assert(
            glyph && glyph.width > 0 && glyph.height > 0,
            "Native calendar drawer icon is painted",
          );
        }
        if (nativeNavigation && name === "Open Demo dishwasher details") {
          await dialog.getByText("Rinse aid", { exact: true }).waitFor();
          await dialog.getByText("PowerDisk", { exact: true }).waitFor();
        }
        await page.screenshot({
          path: resolve(
            proofRoot,
            proof +
              "-" +
              name.toLowerCase().replace(/[^a-z0-9]+/g, "-") +
              ".png",
          ),
          animations: "disabled",
        });
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden" });
      }
      console.log("PASS", proof);
    }
    if (!compositionOnly && process.env.HARBORLINE_TEST_MINI_GRAPH_MODULE)
      await verifyCardShellParity(
        page,
        new URL("/" + route + "/" + shellParityPath, origin),
        proofRoot,
        Boolean(proofTheme),
        colorScheme,
      );
    if (nativeLayout && !compositionOnly) {
      await page.goto(new URL(nativePath, origin).href);
      const studio = page
        .locator("hui-tile-card")
        .filter({ hasText: "Demo studio" });
      const unavailable = page
        .locator("hui-tile-card")
        .filter({ hasText: "Demo unavailable zone" });
      const target = studio.locator(
        "hui-target-temperature-card-feature ha-control-number-buttons",
      );
      const mode = studio.locator(
        "hui-climate-hvac-modes-card-feature ha-control-select",
      );
      await studio.getByText(/66/).first().waitFor({ state: "visible" });
      await unavailable
        .getByText("Unavailable", { exact: true })
        .waitFor({ state: "visible" });
      assert.equal(
        await unavailable
          .locator(
            "hui-target-temperature-card-feature, hui-climate-hvac-modes-card-feature",
          )
          .count(),
        0,
      );
      await target.waitFor({ state: "visible" });
      await mode.waitFor({ state: "visible" });
      await page
        .locator("hui-entities-card")
        .getByText("Demo refrigerator")
        .waitFor();
      await page
        .locator("hui-entities-card")
        .getByText("Demo freezer")
        .waitFor();
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 2,
        ),
        "Native view must not widen the viewport",
      );
      const proof = ["native-layout", width, colorScheme].join("-");
      await page.screenshot({
        path: resolve(proofRoot, proof + ".png"),
        animations: "disabled",
      });
      const graph = page.locator("hui-history-graph-card");
      await graph.scrollIntoViewIfNeeded();
      const chart = graph.locator("state-history-charts");
      await chart.waitFor({ state: "visible" });
      await chart.locator("canvas").first().waitFor({ state: "visible" });
      await page.screenshot({
        path: resolve(proofRoot, proof + "-history.png"),
        animations: "disabled",
      });
      checkingNativeControls = true;
      for (const [control, value] of [
        [target, 69],
        [mode, "off"],
      ] as const) {
        await control.evaluate(
          (element, nextValue) =>
            element.dispatchEvent(
              new CustomEvent("value-changed", {
                detail: { value: nextValue },
                bubbles: true,
                composed: true,
              }),
            ),
          value,
        );
      }
      for (let i = 0; i < 30 && mockedClimateCalls.length < 2; i += 1)
        await new Promise((resolve) => setTimeout(resolve, 100));
      assert.deepEqual(mockedClimateCalls.map((call) => call.service).sort(), [
        "set_hvac_mode",
        "set_temperature",
      ]);
      const services = Object.fromEntries(
        mockedClimateCalls.map((call) => [call.service, call.service_data]),
      ) as Record<string, Record<string, unknown>>;
      assert.equal(services.set_temperature.temperature, 69);
      assert.equal(services.set_hvac_mode.hvac_mode, "off");
      console.log(
        "PASS",
        proof,
        "two intercepted native commands, no live services",
      );
    }
    if (nativeComposition) {
      checkingNativeControls = false;
      await checkNativeComposition(
        page,
        origin,
        route,
        width,
        colorScheme,
        proofRoot,
        Boolean(proofTheme),
      );
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(deviceWrites, []);
    await context.close();
  }
  if (runsGallery(suite) && process.env.HARBORLINE_WIKI_ARTIFACTS) {
    const { captureWikiGallery } = await import("./wiki-gallery.ts");
    await captureWikiGallery(
      browser,
      origin,
      process.env.HARBORLINE_WIKI_ARTIFACTS,
      { storageState: state, route },
    );
  }
} finally {
  await browser.close();
  if (proofTheme)
    await writeFile(
      resolve(proofRoot, "header-theme-metrics.json"),
      JSON.stringify(themeMeasurements, null, 2) + "\n",
    );
}
if (proofTheme) {
  const expected = ["home", "weather", "appliances"].flatMap((view) =>
    profiles
      .filter(([width]) => [390, 768, 1366].includes(width))
      .map(([width, palette]) => `${view}:${width}:${palette}`),
  );
  assert.deepEqual(
    themeMeasurements
      .map(({ view, width, palette }) => `${view}:${width}:${palette}`)
      .sort(),
    expected.sort(),
    "Each themed view must be measured once at phone, tablet, and desktop widths in both palettes",
  );
}
