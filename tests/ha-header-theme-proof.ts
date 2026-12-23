/** Exact public Theme and Cards revisions in a fresh HA container. */
import assert from "node:assert/strict";
import { mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { chromium } from "playwright";
import type { Locator } from "playwright";
import { parse } from "yaml";

type Palette = "dark" | "light";
const localRoot = await realpath(".local");
const state = await realpath(process.env.HARBORLINE_STORAGE ?? "");
assert(state.startsWith(localRoot + sep), "Use only disposable auth storage");
const origin = new URL(process.env.HARBORLINE_TEST_ORIGIN ?? "");
assert.equal(origin.hostname, "127.0.0.1");
assert.equal(origin.protocol, "http:");
assert(origin.port && !origin.username && !origin.password);
const route = process.env.HARBORLINE_TEST_ROUTE;
assert(route && /^[a-z0-9-]+$/.test(route));
const variant = process.env.HARBORLINE_HEADER_PROOF;
assert(
  variant === "candidate" ||
    variant === "before-home" ||
    variant === "before-plain",
);
const revision = process.env.HARBORLINE_HEADER_REVISION ?? "";
const themeRevision = process.env.HARBORLINE_HEADER_THEME_REVISION ?? "";
assert.match(revision, /^[0-9a-f]{64}$/);
assert.match(themeRevision, /^[0-9a-f]{64}$/);
const theme: {
  Harborline: { modes: Record<Palette, Record<string, string>> };
} = parse(
  await readFile(
    resolve(localRoot, "proof-theme/themes/harborline.yaml"),
    "utf8",
  ),
);
const out = resolve(localRoot, "header-theme-proof");
await mkdir(out, { recursive: true });
const browser = await chromium.launch();
const rows: object[] = [];
const titles = {
  home: {
    title: "Hello, Harborline!",
    content: "harborline-card:has([data-harborline-accent-card])",
  },
  weather: { title: "Weather", content: "harborline-weather" },
  appliances: {
    title: "Appliances",
    content: "harborline-appliances",
  },
} as const;

async function measure(node: Locator) {
  return node.evaluate((el) => {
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
}

try {
  for (const [width, palette] of [
    [390, "light"],
    [390, "dark"],
    [1366, "light"],
    [1366, "dark"],
  ] as const) {
    const context = await browser.newContext({
      storageState: state,
      viewport: { width, height: 900 },
      colorScheme: palette,
      hasTouch: width === 390,
      isMobile: width === 390,
      timezoneId: "Pacific/Honolulu",
    });
    const writes: string[] = [];
    await context.route("**/*", async (r) => {
      const url = new URL(r.request().url());
      if (url.origin !== origin.origin) return r.abort();
      if (
        url.pathname.startsWith("/api/services/") &&
        url.pathname !== "/api/services/weather/get_forecasts"
      ) {
        writes.push(url.pathname);
        return r.abort();
      }
      return r.continue();
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.setDefaultTimeout(18_000);
    await page.routeWebSocket("**/*", (ws) => {
      if (new URL(ws.url()).host !== origin.host) {
        ws.close();
        return;
      }
      const transport = ws.connectToServer();
      ws.onMessage((message) => {
        if (typeof message === "string") {
          const data = JSON.parse(message);
          if (
            data.type === "call_service" &&
            (data.domain !== "weather" || data.service !== "get_forecasts")
          ) {
            writes.push(data.domain + "/" + data.service);
            return;
          }
        }
        transport.send(message);
      });
    });
    await page.clock.setFixedTime(new Date("2026-12-01T15:14:13Z"));
    await page.goto(new URL("/" + route + "/home", origin).href);
    for (const view of ["home", "weather", "appliances"] as const) {
      const { title, content } = titles[view];
      if (view !== "home") {
        const href = "/" + route + "/" + view;
        await page
          .getByRole("tab", { name: title, exact: true })
          .or(page.locator('a[href="' + href + '"]'))
          .filter({ visible: true })
          .first()
          .click();
        await page.waitForURL((url) => url.pathname === href);
      }
      if (view === "home" && variant === "before-plain") continue;
      const tag: string =
        view === "home"
          ? variant === "candidate"
            ? "harborline-header"
            : "harborline-page"
          : variant === "before-plain"
            ? "harborline-page"
            : "hui-heading-card";
      const host: Locator = page.locator(tag).filter({
        has: page.getByText(title, { exact: true }),
        visible: true,
      });
      await host.first().waitFor({ state: "visible" });
      assert.equal(
        await host.count(),
        1,
        "One visible header component on " + view,
      );
      const heading =
        view === "home"
          ? host.getByRole("heading", { level: 1, name: title, exact: true })
          : host
              .getByText(title, { exact: true })
              .filter({ visible: true })
              .first();
      await heading.waitFor({ state: "visible" });
      assert.equal(await heading.count(), 1);
      const item = page.locator(content).filter({ visible: true }).first();
      await item.waitFor({ state: "visible" });
      await page.waitForFunction(() => {
        const loaded = [...document.fonts].map((font) =>
          font.family.replace(/["']/g, ""),
        );
        return ["Harborline Libre Baskerville", "Harborline Lato"].every(
          (family) => loaded.includes(family),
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
      assert(
        fonts.every((group) => group.some((font) => font[2] === "loaded")),
        "Both exact bundled fonts are loaded, not just system fallbacks",
      );
      await page.waitForTimeout(200);
      const titleDetails = await measure(heading);
      assert.equal(
        titleDetails.canvas.toLowerCase(),
        theme.Harborline.modes[palette]["harborline-canvas"].toLowerCase(),
        "Rendered palette must come from the exact Harborline theme",
      );
      assert(
        titleDetails.textBox[2] > 0 && titleDetails.textBox[3] > 0,
        "Heading must have visible text",
      );
      if (titleDetails.clientWidth)
        assert(
          titleDetails.scrollWidth <= titleDetails.clientWidth + 2,
          "Heading must not overflow",
        );
      const clock = view === "home" ? host.locator(".clock") : null;
      const clockVisible = clock ? await clock.isVisible() : null;
      if (clock)
        assert.equal(
          clockVisible,
          width > 700,
          "Phone-vs-desktop clock visibility",
        );
      const box = await host.boundingBox();
      assert(box);
      const first = await item.boundingBox();
      assert(first);
      const details = {
        variant,
        revision,
        themeRevision,
        view,
        width,
        palette,
        tag,
        title: titleDetails,
        box,
        firstContentY: Math.round(first.y * 100) / 100,
        clockVisible,
        clockBox: clockVisible ? await clock?.boundingBox() : null,
        clockText: clockVisible
          ? (await clock?.innerText())?.replace(/\s+/g, " ")
          : null,
        fonts,
      };
      rows.push(details);
      console.log("HEADER_METRICS " + JSON.stringify(details));
      await page.screenshot({
        path: resolve(out, view + "-" + width + "-" + palette + ".png"),
        animations: "disabled",
      });
    }
    assert.deepEqual(
      writes,
      [],
      "No device commands may be attempted by this fixture",
    );
    assert.deepEqual(errors, [], "No frontend page errors");
    await context.close();
  }
} finally {
  await browser.close();
  await writeFile(
    resolve(out, "measurements.json"),
    JSON.stringify(rows, null, 2) + "\n",
  );
}
assert.equal(rows.length, variant === "before-plain" ? 8 : 12);
