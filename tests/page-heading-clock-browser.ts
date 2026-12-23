/** Clock parity through the default resource and standalone artifact. Fictional inputs only. */
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { unzipSync } from "fflate";
import { chromium } from "playwright";
import type { Locator, Page, Route } from "playwright";
import { verifyClockContainer } from "./header-container-proof.ts";
import type { HomeAssistant, LovelaceCard } from "../src/types.js";

const archive = unzipSync(
  await readFile(process.argv[2] ?? "release/harborline-header.zip"),
);
const reference = process.env.HARBORLINE_CLOCK_BASELINE_DIST;
const roots = {
  suite: resolve("dist"),
  original: reference && resolve(reference),
};
const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", "http://127.0.0.1");
  const parts = url.pathname.split("/").slice(1);
  const [mode, ...rest] = parts;
  if (mode !== "heading" && mode !== "suite" && mode !== "original") {
    response.writeHead(404).end();
    return;
  }
  const path = rest.join("/");
  if (path.startsWith("files/")) {
    const file = path.slice(6);
    if (
      !file
        .split("/")
        .every((part) => /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/.test(part))
    ) {
      response.writeHead(404).end();
      return;
    }
    try {
      const base = mode === "heading" ? undefined : roots[mode];
      const bytes =
        mode === "heading" && Object.hasOwn(archive, file)
          ? archive[file]
          : base
            ? await readFile(resolve(base, file))
            : undefined;
      if (!bytes) {
        response.writeHead(404).end();
        return;
      }
      response
        .writeHead(200, {
          "Content-Type": file.endsWith(".css")
            ? "text/css"
            : "text/javascript",
        })
        .end(bytes);
    } catch {
      response.writeHead(404).end();
    }
    return;
  }
  const entry = mode === "heading" ? "ui/page-heading.mjs" : "harborline.js";
  const token =
    url.searchParams.get("tokens") === "harborline"
      ? "--harborline-font-display: Georgia, serif;"
      : "";
  response
    .writeHead(200, { "Content-Type": "text/html" })
    .end(
      '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">' +
        "<style>body{margin:0;background:#fffdfa;font-family:system-ui;--ha-font-family-body:system-ui,sans-serif;" +
        "--primary-text-color:#181818;--secondary-text-color:#444444;--primary-color:#20436a;--divider-color:#dddddd;" +
        token +
        "}@media(prefers-color-scheme:dark){body{background:#1b283a;--primary-text-color:#eee;--secondary-text-color:#bbb;--primary-color:#9bc4f0;--divider-color:#555}}</style>" +
        '<main></main><script type="module" src="/' +
        mode +
        "/files/" +
        entry +
        '"></script>',
    );
});

const now = new Date("2026-12-21T07:04:56.250Z");
const canonical = "harborline-header";
const legacy = "harborline-ui-live-heading";
const options = {
  greeting: true,
  eyebrow: "Fictional overview",
  sun_entity: "sun.harborline_example_daylight",
  quote_entity: "sensor.harborline_example_heading_quote",
  quote_attribute: "copy",
  author_attribute: "source",
};
const afterSunrise = "2026-12-21T16:07:00.000Z";
const fixture: HomeAssistant = {
  config: { time_zone: "Pacific/Honolulu" },
  user: { name: "  Ada   Lovelace " },
  states: {
    [options.sun_entity]: {
      state: "above_horizon",
      attributes: {
        next_rising: afterSunrise,
        next_setting: "2026-12-21T07:20:00.000Z",
      },
    },
    [options.quote_entity]: {
      state: "ready",
      attributes: {
        copy: "Small things make a good day.",
        source: "Fixture author",
      },
    },
  },
};

async function mount(page: Page, tag: string, clock = true) {
  await page.evaluate(
    async ({ tag, options, fixture, clock }) => {
      await customElements.whenDefined(tag);
      const element = document.createElement(tag) as LovelaceCard;
      if (tag === "harborline-header") {
        element.setConfig({
          title: "Home fallback",
          ...(clock ? { clock: options } : {}),
        });
      } else {
        element.setConfig({
          title: "Home fallback",
          presentation: "home",
          ...options,
        });
      }
      element.hass = fixture;
      document.querySelector("main")!.append(element);
    },
    { tag, options, fixture, clock },
  );
  return page.locator(tag).last();
}

async function inspect(card: Locator) {
  const frame = card.locator("header");
  await frame.waitFor({ state: "visible" });
  return frame.evaluate((element) => {
    const value = (sel: string) => element.querySelector(sel)?.textContent;
    const solar = (kind: string) => {
      const time = element.querySelector<HTMLTimeElement>(kind + " time");
      return [
        time?.textContent,
        time?.dateTime,
        time?.getAttribute("aria-label"),
      ];
    };
    const readBox = (node: Element) => {
      const { x, y, width, height } = node.getBoundingClientRect();
      const root = element.getBoundingClientRect();
      return [x - root.x, y - root.y, width, height].map(
        (v) => Math.round(v * 100) / 100,
      );
    };
    const heading = element.querySelector("h1")!;
    const type = getComputedStyle(heading);
    const clock = element.querySelector<HTMLElement>(".clock")!;
    const eyebrow = element.querySelector<HTMLElement>(".eyebrow")!;
    return {
      content: {
        title: value("h1"),
        byline: value(".author"),
        quote: value(".quote"),
        date: value(".date"),
        minute: value(".minute"),
        seconds: value(".seconds"),
        period: value(".period"),
        eyebrow: value(".eyebrow"),
        rise: solar(".sunrise"),
        set: solar(".sunset"),
        clockHidden: clock.hidden,
        eyebrowHidden: eyebrow.hidden,
        titles: element.querySelectorAll("h1").length,
      },
      geometry: {
        frame: readBox(element),
        title: readBox(heading),
        clock: readBox(clock),
        quote: readBox(element.querySelector("blockquote")!),
        font: [
          type.fontFamily,
          type.fontSize,
          type.lineHeight,
          type.letterSpacing,
        ],
      },
    };
  });
}

await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
try {
  const address = server.address();
  assert(address && typeof address !== "string");
  const origin = "http://127.0.0.1:" + address.port;
  const browser = await chromium.launch({
    executablePath:
      process.env.HARBORLINE_CHROMIUM_PATH || process.env.HARBORLINE_CHROMIUM,
  });
  try {
    for (const [width, palette, tokens] of [
      [390, "light", "default"],
      [390, "dark", "harborline"],
      [700, "light", "default"],
      [701, "dark", "default"],
      [1440, "light", "harborline"],
      [1440, "dark", "default"],
    ] as const) {
      const page = await browser.newPage({
        viewport: { width, height: 900 },
        colorScheme: palette,
        timezoneId: "UTC",
      });
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("response", (response) => {
        if (response.status() >= 400) errors.push(response.url());
      });
      await page.route("**/*", (route) =>
        new URL(route.request().url()).origin === origin
          ? route.continue()
          : route.abort(),
      );
      await page.clock.setFixedTime(now);
      const query = "?tokens=" + tokens;
      await page.goto(origin + "/heading/studio" + query);
      const card = await mount(page, canonical);
      const actual = await inspect(card);
      assert.deepEqual(actual.content, {
        title: "Hello, Ada!",
        byline: "— Fixture author",
        quote: "Small things make a good day.",
        date: "Sunday, December 20",
        minute: "9:04",
        seconds: ":56",
        period: "PM",
        eyebrow: "Fictional overview",
        rise: ["Mon 6:07 AM", afterSunrise, "Sunrise: Mon 6:07 AM"],
        set: ["9:20 PM", "2026-12-21T07:20:00.000Z", "Sunset: 9:20 PM"],
        clockHidden: width <= 700,
        eyebrowHidden: width <= 700,
        titles: 1,
      });
      assert.equal(await page.locator(canonical).count(), 1);
      assert.equal(await card.locator(".clock").isVisible(), width > 700);
      assert.equal(
        await page.evaluate(() =>
          Boolean(customElements.get("harborline-ui-live-heading")),
        ),
        false,
        "The standalone header must not register a legacy tag",
      );
      assert(
        await card.evaluate((el) => el.scrollWidth <= el.clientWidth + 2),
        "No header overflow",
      );

      // The timer advances without another HA state update.
      await page.clock.setFixedTime(new Date("2026-12-21T07:04:57.300Z"));
      await page.waitForFunction(
        () =>
          document
            .querySelector("harborline-header")
            ?.shadowRoot?.querySelector(".seconds")?.textContent === ":57",
      );
      await card.evaluate((el, hass) => {
        const header = el as LovelaceCard;
        header.hass = {
          ...hass,
          config: { time_zone: "UTC" },
          user: undefined,
          states: {
            "sun.harborline_example_daylight": {
              state: "unavailable",
              attributes:
                hass.states["sun.harborline_example_daylight"]!.attributes,
            },
          },
        };
      }, fixture);
      assert.equal(await card.locator("h1").textContent(), "Home fallback");
      assert.equal(await card.locator(".minute").textContent(), "7:04");
      assert(await card.locator(".sun-times").isHidden());
      assert(await card.locator("blockquote").isHidden());
      await card.evaluate((el) =>
        (el as LovelaceCard).setConfig({ title: "Ordinary heading" }),
      );
      assert.equal(await card.locator("h1").textContent(), "Ordinary heading");
      assert.equal(await card.locator(".clock").count(), 0);

      await page.clock.setFixedTime(now);
      await page.goto(origin + "/heading/empty" + query);
      await page.evaluate(() =>
        customElements.whenDefined("harborline-header"),
      );
      assert.equal(
        await page.locator("header,h1").count(),
        0,
        "No header without that view’s config",
      );
      await page.goto(origin + "/suite/home" + query);
      await page.evaluate(() =>
        customElements.whenDefined("harborline-header"),
      );
      assert.deepEqual(
        await page.evaluate(() => [
          Boolean(customElements.get("harborline-ui-live-heading")),
          Boolean(customElements.get("harborline-page-heading")),
          Boolean(customElements.get("harborline-page")),
        ]),
        [false, false, false],
        "Removed header types never register in the suite",
      );
      const suiteHeader = await mount(page, canonical);
      assert.deepEqual(
        await inspect(suiteHeader),
        actual,
        "Standalone and suite share identical header",
      );

      if (reference) {
        await page.goto(origin + "/original/home" + query);
        const before = await inspect(await mount(page, legacy));
        assert.deepEqual(
          actual,
          before,
          "Original layout and exact values must match",
        );
      }
      assert.deepEqual(errors, []);
      await page.close();
      console.log(
        "PASS clock",
        width,
        palette,
        tokens,
        reference
          ? "original and shared parity"
          : "standalone and suite parity",
      );
    }

    for (const mode of ["heading", "suite"])
      for (const colorScheme of ["light", "dark"] as const)
        for (const [viewportWidth, cardWidth] of [
          [1366, 320],
          [1366, 340],
          [1366, 344],
          [1366, 360],
          [1366, 1065],
          [768, 640],
          [768, 360],
          [390, 320],
          [390, 390],
        ] as const)
          for (const solar of [false, true]) {
            const page = await browser.newPage({
              viewport: { width: viewportWidth, height: 900 },
              colorScheme,
            });
            const errors: string[] = [];
            page.on("pageerror", (e) => errors.push(e.message));
            await page.clock.setFixedTime(now);
            await page.goto(origin + "/" + mode + "/rails?tokens=harborline");
            const card = await mount(page, canonical);
            await card.evaluate(
              (element, { cardWidth, solar, fixture, options }) => {
                const card = element as LovelaceCard;
                (element as HTMLElement).style.width = cardWidth + "px";
                card.setConfig({
                  title: "Home fallback",
                  clock: solar
                    ? options
                    : { greeting: true, eyebrow: "Fictional overview" },
                });
                card.hass = { ...fixture, user: { name: "Example" } };
              },
              { cardWidth, solar, fixture, options },
            );
            await verifyClockContainer(card, {
              rail: viewportWidth > 700 ? cardWidth <= 650 : cardWidth <= 390,
              clockVisible: viewportWidth > 700,
              label: `${mode} ${colorScheme} ${viewportWidth}/${cardWidth} solar=${solar}`,
            });
            const titleSize = await card
              .locator("h1")
              .evaluate((heading) =>
                parseFloat(getComputedStyle(heading).fontSize),
              );
            const clamp = (min: number, value: number, max: number) =>
              Math.max(min, Math.min(value, max));
            const expected =
              viewportWidth > 700 && cardWidth <= 650
                ? Math.min(
                    clamp(42, viewportWidth * 0.06, 74),
                    clamp(30, cardWidth * 0.11, 48),
                  )
                : viewportWidth <= 700 && cardWidth <= 340
                  ? clamp(30, cardWidth * 0.11, 37)
                  : viewportWidth <= 700
                    ? clamp(37, viewportWidth * 0.1, 48)
                    : clamp(42, viewportWidth * 0.06, 74);
            assert(
              Math.abs(titleSize - expected) < 0.01,
              `Clock heading size ${titleSize} expected ${expected} at ${viewportWidth}/${cardWidth}`,
            );
            const proofRoot = process.env.HARBORLINE_VISUAL_ARTIFACTS;
            if (
              proofRoot &&
              mode === "heading" &&
              solar &&
              (cardWidth === 340 || cardWidth === 1065)
            ) {
              await mkdir(proofRoot, { recursive: true });
              await card.screenshot({
                path: resolve(
                  proofRoot,
                  `heading-container-${viewportWidth}-${cardWidth}-${colorScheme}.png`,
                ),
                animations: "disabled",
              });
            }
            if (
              solar &&
              (cardWidth === 340 ||
                cardWidth === 344 ||
                cardWidth === 390 ||
                cardWidth === 1065)
            ) {
              const before = await card.locator("h1").boundingBox();
              await card.evaluate(
                (el, { options, fixture }) => {
                  const heading = el as LovelaceCard;
                  heading.setConfig({
                    title: "Home fallback",
                    clock: options,
                    drawer: {
                      id: "briefing",
                      title: "Fictional briefing",
                      trigger_label: "Daily briefing",
                      trigger_style: "inline",
                      icon: "mdi:white-balance-sunny",
                      card: { type: "markdown", content: "Fictional details" },
                    },
                  });
                  heading.hass = { ...fixture, user: { name: "Example" } };
                },
                { options, fixture },
              );
              const launcher = card.getByRole("button", {
                name: "Daily briefing",
              });
              await launcher.waitFor({ state: "visible" });
              const rhythm = await card.locator("header").evaluate((frame) => {
                const button = frame.querySelector(
                  "button.configurable-drawer-trigger",
                )!;
                const root = button.parentElement!;
                const visible = [...frame.children].filter(
                  (el) =>
                    el !== root &&
                    getComputedStyle(el).display !== "none" &&
                    el.getBoundingClientRect().height > 0,
                );
                const previous = Math.max(
                  ...visible.map((el) => el.getBoundingClientRect().bottom),
                );
                return {
                  gap: root.getBoundingClientRect().top - previous,
                  height: button.getBoundingClientRect().height,
                  margin: parseFloat(getComputedStyle(root).marginBlockStart),
                };
              });
              assert.equal(
                rhythm.margin,
                10,
                "Rich inline launcher needs one shared 10px gap",
              );
              assert(
                Math.abs(rhythm.gap - 10) <= 1,
                "Launcher follows preceding content with shared spacing: " +
                  JSON.stringify(rhythm),
              );
              assert.equal(Math.round(rhythm.height), 44);
              const horizontal = await launcher.evaluate((el) => {
                const frame = el.closest("header")!;
                const title = frame.querySelector("h1")!;
                const icon = el.querySelector("ha-icon")!;
                const rect = el.getBoundingClientRect(),
                  frameRect = frame.getBoundingClientRect();
                const titleRect = title.getBoundingClientRect(),
                  iconRect = icon.getBoundingClientRect();
                return {
                  button: rect.left - frameRect.left,
                  icon: iconRect.left - frameRect.left,
                  title: titleRect.left - frameRect.left,
                  right: frameRect.right - rect.right,
                  padding: parseFloat(getComputedStyle(el).paddingInlineStart),
                  outline: parseFloat(getComputedStyle(el).outlineOffset),
                };
              });
              assert(
                Math.abs(horizontal.button - (horizontal.title - 10)) <= 2,
                `Rich launcher inset should be 10px left of title: ${JSON.stringify(horizontal)}`,
              );
              assert(
                Math.abs(horizontal.icon - horizontal.button) <= 1,
                `Launcher icon starts at button edge: ${JSON.stringify(horizontal)}`,
              );
              assert(
                horizontal.button >= 4 && horizontal.right >= 4,
                "Focus outline remains inside header bounds",
              );
              await launcher.focus();
              assert(
                await launcher.evaluate((el) => el.matches(":focus-visible")),
                "Keyboard focus remains visible",
              );
              const focus = await launcher.evaluate((el) => {
                const css = getComputedStyle(el);
                return {
                  outline: parseFloat(css.outlineWidth),
                  offset: parseFloat(css.outlineOffset),
                  style: css.outlineStyle,
                };
              });
              assert(
                focus.style !== "none" &&
                  focus.outline >= 2 &&
                  focus.offset >= 0,
                "Visible keyboard focus outline",
              );
              assert(
                horizontal.button >= focus.outline + focus.offset - 0.5,
                "Focus outline is not clipped at the start",
              );

              const delta = await card.locator("header").evaluate((frame) => {
                const root = frame.querySelector<HTMLElement>(
                  ".page-heading-drawer-trigger",
                )!;
                const withGap = frame.getBoundingClientRect().height;
                const before = root.style.marginBlockStart;
                root.style.marginBlockStart = "0px";
                const withoutGap = frame.getBoundingClientRect().height;
                root.style.marginBlockStart = before;
                return withGap - withoutGap;
              });
              // Stacked desktop rails already provide 8px below the clock; the
              // new shared supporting-row margin collapses to a total 10px.
              const expectedDelta =
                viewportWidth > 700 && cardWidth <= 650 ? 2 : 10;
              assert(
                Math.abs(delta - expectedDelta) <= 1,
                "Expected supporting-row height increment: " +
                  JSON.stringify({
                    viewportWidth,
                    cardWidth,
                    expectedDelta,
                    delta,
                  }),
              );
              assert.deepEqual(
                await card.locator("h1").boundingBox(),
                before,
                "Launcher does not alter heading typography/geometry",
              );
              if (proofRoot && mode === "heading")
                await card.screenshot({
                  path: resolve(
                    proofRoot,
                    `heading-inline-launcher-${viewportWidth}-${cardWidth}-${colorScheme}.png`,
                  ),
                  animations: "disabled",
                });
            }
            assert.deepEqual(errors, []);
            await page.close();
          }

    // A slow stylesheet must not expose the masthead before readiness and cannot hide it forever.
    const phone = await browser.newPage({
      viewport: { width: 390, height: 840 },
    });
    let stalled: Route | undefined;
    await phone.route("**/live-heading-clock-colon.css", (route) => {
      stalled = route;
    });
    await phone.goto(origin + "/heading/cold");
    const card = await mount(phone, canonical);
    assert(await card.locator("header").isHidden());
    await card.locator("header").waitFor({ state: "visible", timeout: 2500 });
    assert(await card.locator(".clock").isHidden());
    await stalled?.abort();
    await phone.close();
    console.log(
      "PASS cold mobile header: no unstyled clock; finite style timeout",
    );
  } finally {
    await browser.close();
  }
} finally {
  server.close();
}
