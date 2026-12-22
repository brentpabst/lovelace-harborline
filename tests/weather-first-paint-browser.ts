/** Hold the nested CSS request deliberately; a sheet object is not layout readiness. */
import assert from "node:assert/strict";
import { resolve } from "node:path";
import type { Browser, Page } from "playwright";
import type { HomeAssistant, LovelaceCard } from "../src/types.js";

const stationCss = "/weather-station-tooltip-colors.css";
const injectedImport = "/harborline-test-delayed-import.css";

export async function waitForWeatherLayout(page: Page) {
  await page.waitForFunction(() => {
    const fixtures = [
      ...document.querySelectorAll("[data-scene] harborline-weather-feature"),
    ];
    return (
      fixtures.length > 0 &&
      fixtures.every((outer) => {
        const root = outer.shadowRoot?.firstElementChild?.shadowRoot;
        const stage = root?.querySelector(".wx-conditions, .wx-glimpse-stage");
        return stage && getComputedStyle(stage).display === "grid";
      })
    );
  });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((done) =>
      requestAnimationFrame(() => requestAnimationFrame(() => done())),
    );
  });
}

export async function checkWeatherFirstPaint(
  browser: Browser,
  url: URL,
  artifacts?: string,
) {
  const tag = "harborline-weather-feature";
  const profiles = [
    [1366, 320, "light", "delayed"],
    [1024, 480, "dark", "delayed"],
    [1366, 320, "dark", "failed"],
    [390, 358, "light", "failed"],
  ] as const;
  for (const [viewport, width, colorScheme, scenario] of profiles) {
    const label = `${scenario} ${viewport}/${width} ${colorScheme}`;
    const page = await browser.newPage({
      viewport: { width: viewport, height: 820 },
      colorScheme,
      reducedMotion: viewport === 390 ? "reduce" : "no-preference",
    });
    page.setDefaultTimeout(8000);
    let release!: () => void;
    const held = new Promise<void>((done) => {
      release = done;
    });
    let block = true;
    let requestedHeading = false;
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", async (route) => {
      const request = new URL(route.request().url());
      if (request.origin !== url.origin) return route.abort();
      if (request.pathname.endsWith("/page-heading-type.css"))
        requestedHeading = true;
      if (request.pathname.endsWith(injectedImport)) {
        await held;
        if (!page.isClosed())
          await route.fulfill({
            contentType: "text/css",
            body: "/* completed synthetic import */",
          });
        return;
      }
      if (block && request.pathname.endsWith(stationCss)) {
        if (scenario === "failed") return route.abort("failed");
        const original = await route.fetch();
        assert(
          original.ok(),
          "The actual Station stylesheet must be available",
        );
        return route.fulfill({
          response: original,
          contentType: "text/css",
          body:
            '@import url(".' +
            injectedImport +
            '");\n' +
            (await original.text()),
        });
      }
      return route.continue();
    });
    async function mount() {
      await page.waitForFunction(
        (tag) => Boolean(customElements.get(tag)),
        tag,
      );
      await page.evaluate(
        ({ tag, width, dark }) => {
          const main = document.querySelector("main")!;
          main.style.width = width + "px";
          main.style.setProperty(
            "--primary-color",
            dark ? "#b9d3f9" : "#203a60",
          );
          main.dataset.scene = "cold-paint";
          const entity = "weather.harborline_example_conditions";
          const hass: HomeAssistant = {
            states: {
              [entity]: {
                state: "sunny",
                attributes: { temperature: 21.3, temperature_unit: "°C" },
              },
            },
            themes: { darkMode: dark },
            config: { time_zone: "UTC", unit_system: { temperature: "°C" } },
            callApi: async <T>() => ({}) as T,
            callWS: async <T>() => ({}) as T,
            callService: async () => {
              throw Error("Cold weather fixture cannot invoke actions");
            },
          };
          for (const presentation of ["glimpse", "local"]) {
            const card = document.createElement(tag) as LovelaceCard;
            card.id = presentation;
            card.setConfig({
              presentation,
              entity,
              title:
                presentation === "local" ? "Station weather" : "Home weather",
              whole_card_action: true,
              details_path: "/fixture/weather",
              hide_forecast: true,
            });
            card.hass = hass;
            main.append(card);
          }
        },
        { tag, width, dark: colorScheme === "dark" },
      );
    }
    async function geometry() {
      return page.locator("#local .atmosphere").evaluate((art) => {
        const bounds = art.getBoundingClientRect();
        const card = art.closest("ha-card")!.getBoundingClientRect();
        const stage = art.closest(".wx-conditions")!;
        const text = stage
          .querySelector(".wx-conditions-main")!
          .getBoundingClientRect();
        return {
          grid: getComputedStyle(stage).display === "grid",
          width: bounds.width,
          height: bounds.height,
          widthOfCard: card.width,
          inside:
            bounds.left >= card.left &&
            bounds.right <= card.right &&
            document.documentElement.scrollWidth <= innerWidth,
          separateFromReading: bounds.left >= text.right - 1,
        };
      });
    }
    try {
      await page.goto(url.href);
      const request = page.waitForRequest((request) =>
        new URL(request.url()).pathname.endsWith(
          scenario === "delayed" ? injectedImport : stationCss,
        ),
      );
      await mount();
      await request;
      await page.waitForFunction(() => {
        const city =
          document.querySelector("#local")?.shadowRoot?.firstElementChild
            ?.shadowRoot;
        const art = city?.querySelector(".atmosphere");
        return art && getComputedStyle(art).position === "absolute";
      });
      const cold = await geometry();
      assert.equal(
        cold.grid,
        false,
        label + ": the cold case must not measure a loaded grid",
      );
      assert(
        cold.inside && cold.widthOfCard === width,
        label + ": cold artwork escaped: " + JSON.stringify(cold),
      );
      await page
        .locator("#local .wx-main-temp")
        .filter({ hasText: "21.3" })
        .waitFor();
      const navigate = page.getByRole("button", {
        name: "Open Weather dashboard",
      });
      await navigate.focus();
      assert(
        await navigate.evaluate(
          (node) => (node.getRootNode() as ShadowRoot).activeElement === node,
        ),
        label + ": navigation was hidden or blocked",
      );
      block = false;
      if (scenario === "failed") {
        await page.reload();
        await mount();
      } else {
        release();
      }
      await waitForWeatherLayout(page);
      const ready = await geometry();
      assert(
        ready.grid &&
          ready.inside &&
          ready.height > 20 &&
          ready.separateFromReading,
        label + ": artwork failed to recover: " + JSON.stringify(ready),
      );
      if (artifacts)
        await page.locator("main").screenshot({
          path: resolve(
            artifacts,
            `weather-first-paint-recovered-${scenario}-${viewport}-${colorScheme}.png`,
          ),
        });
      assert.equal(
        requestedHeading,
        false,
        label +
          ": current conditions must not request legacy heading typography",
      );
      if (viewport === 1366 && scenario === "delayed") {
        await page.evaluate(() => {
          const legacy = document.createElement(
            "harborline-ui-station-heading",
          ) as LovelaceCard;
          legacy.id = "legacy-heading";
          legacy.setConfig({
            title: "Legacy weather heading",
            eyebrow: "Local conditions",
          });
          legacy.hass = { states: {} };
          document.querySelector("main")!.append(legacy);
        });
        const legacy = page.locator("#legacy-heading h1");
        await legacy.waitFor();
        await page.waitForFunction(() => {
          const root = document.querySelector("#legacy-heading")?.shadowRoot;
          const link = root?.querySelector<HTMLLinkElement>(
            'link[href$="/page-heading-type.css"]',
          );
          const heading = root?.querySelector(".wx-page-title .eyebrow");
          return Boolean(
            link?.sheet &&
            heading &&
            getComputedStyle(heading).fontSize === "12px" &&
            getComputedStyle(heading).marginBlockEnd === "4px",
          );
        });
        assert(
          requestedHeading,
          "Legacy Station heading must still load its typography directly",
        );
      }
      assert.deepEqual(errors, [], label);
      console.log("PASS weather cold-paint containment and recovery", label);
    } finally {
      release();
      await page.close();
    }
  }
}
