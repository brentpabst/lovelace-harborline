/** Sample the painted condition strokes, not just the outer SVG's CSS box. */
import assert from "node:assert/strict";
import { checkWeatherArtScale } from "./weather-art-scale-browser.ts";
import {
  checkWeatherConsolidation,
  checkWeatherParityLayout,
} from "./weather-consolidation-browser.ts";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parse } from "yaml";
import type { Browser } from "playwright";
import {
  checkWeatherFirstPaint,
  waitForWeatherLayout,
} from "./weather-first-paint-browser.ts";
import type { HomeAssistant, LovelaceCard } from "../src/types.js";

const scenes = [
  ["sunny", "clear"],
  ["clear-night", "clear", true],
  ["partlycloudy", "partial"],
  ["partlycloudy", "partial", true],
  ["cloudy", "overcast"],
  ["fog", "fog"],
  ["windy", "wind", false, 18],
  ["sunny", "wind", false, 18],
  ["clear-night", "wind", true, 18],
  ["windy-variant", "wind-cloud", false, 18],
  ["rainy", "rain"],
  ["pouring", "heavy-rain"],
  ["lightning", "storm"],
  ["lightning-rainy", "storm-rain"],
  ["hail", "hail"],
  ["snowy", "snow"],
  ["snowy-rainy", "mix"],
  ["exceptional", "exceptional"],
] as const;

const profiles = [
  ["desktop-wide", 1366, 900],
  ["desktop-narrow", 1366, 320],
  ["tablet", 1024, 480],
  ["before-breakpoint", 701, 350],
  ["at-breakpoint", 700, 350],
  ["phone", 390, 358],
  ["phone-narrow", 320, 288],
] as const;
const label = (index: number) => scenes[index].filter((s) => s).join("-");
type Palette = Record<string, string>;

export async function checkWeatherAmbientFixtures(
  browser: Browser,
  url: URL,
  artifacts?: string,
) {
  // CI uses a self-contained palette fixture. To prove the actual optional
  // theme without a cross-repo build dependency, point at its public YAML.
  const exactThemePath = process.env.HARBORLINE_WEATHER_THEME_FILE;
  const installed = exactThemePath
    ? (parse(await readFile(exactThemePath, "utf8")).Harborline as {
        modes: { light: Palette; dark: Palette };
      } & Palette)
    : undefined;
  await checkWeatherFirstPaint(browser, url, artifacts);
  await checkWeatherConsolidation(browser, url, artifacts);
  await checkWeatherParityLayout(browser, url, artifacts);
  await checkWeatherArtScale(browser, url, artifacts);
  const failures: string[] = [];
  let passed = 0;

  const matrix = profiles.flatMap(([name, viewport, width]) =>
    (["light", "dark"] as const).flatMap((colorScheme) =>
      [false, true].flatMap((themed) =>
        (name === "desktop-wide" || name === "phone"
          ? [false, true]
          : [false]
        ).map((reduced) => ({
          name,
          viewport,
          width,
          colorScheme,
          themed,
          reduced,
        })),
      ),
    ),
  );
  for (const {
    name,
    viewport,
    width,
    colorScheme,
    themed,
    reduced,
  } of matrix) {
    const dark = colorScheme === "dark";
    const theme = themed ? "harborline" : "stock";
    const palette: Palette =
      themed && installed
        ? { ...installed, ...installed.modes[colorScheme] }
        : {
            "primary-background-color": dark ? "#111a29" : "#f5f2ea",
            "ha-card-background": themed
              ? dark
                ? "#1b283a"
                : "#fffdfa"
              : dark
                ? "#202020"
                : "#ffffff",
            "ha-card-border-radius": themed ? "22px" : "17px",
            "primary-text-color": dark ? "#f5f3ee" : "#17263a",
            "primary-color": dark ? "#b9d3f9" : "#203a60",
            ...(themed
              ? {
                  "harborline-radius-card": "22px",
                  "harborline-surface": dark ? "#1b283a" : "#fffdfa",
                  "harborline-ink": dark ? "#f5f3ee" : "#17263a",
                  "harborline-accent": dark ? "#b9d3f9" : "#203a60",
                }
              : {}),
          };
    delete palette.modes;

    const profile = [
      name,
      theme,
      colorScheme,
      reduced ? "static" : "animated",
    ].join("-");
    const page = await browser.newPage({
      viewport: { width: viewport, height: 850 },
      colorScheme,
      reducedMotion: reduced ? "reduce" : "no-preference",
      hasTouch: viewport <= 1024,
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
      await page.evaluate(
        ({ scenes, width, dark, palette }) => {
          const host = document.querySelector("main")!;
          Object.assign(host.style, {
            width: width + "px",
            display: "grid",
            gap: "14px",
          });
          for (const [key, value] of Object.entries(palette)) {
            document.documentElement.style.setProperty("--" + key, value);
          }
          document.body.style.background = "var(--primary-background-color)";
          const entity = "weather.harborline_example_conditions";
          function mount(
            host: HTMLElement,
            presentation: "glimpse" | "local",
            [state, , night, wind]: readonly [
              string,
              string,
              boolean?,
              number?,
            ],
            flags: { compact?: boolean; ambient_motion?: boolean } = {},
          ) {
            const node = document.createElement(
              "harborline-weather",
            ) as LovelaceCard;
            node.setConfig({
              entity,
              show_attributes: presentation === "local",
              title:
                presentation === "glimpse" ? "Home weather" : "Station weather",
              hide_forecast: true,
              ...flags,
            });
            const hass: HomeAssistant = {
              states: {
                [entity]: {
                  state,
                  attributes:
                    state === "unavailable"
                      ? {}
                      : {
                          temperature: 21.3,
                          temperature_unit: "°C",
                          wind_speed: wind ?? 0,
                          wind_speed_unit: "mph",
                        },
                },
                "sun.sun": {
                  state: night ? "below_horizon" : "above_horizon",
                  attributes: {},
                },
              },
              themes: { darkMode: dark },
              config: {
                time_zone: "UTC",
                unit_system: { temperature: "°C" },
              },
              callApi: async <T>() => ({}) as T,
              callWS: async <T>() => ({}) as T,
              callService: async () => {
                throw Error("No device actions in a visual fixture");
              },
            };
            node.hass = hass;
            host.append(node);
          }
          for (const [index, scene] of scenes.entries()) {
            const pair = document.createElement("section");
            pair.dataset.scene = String(index);
            Object.assign(pair.style, { display: "grid", gap: "5px" });
            host.append(pair);
            mount(pair, "glimpse", scene);
            mount(pair, "local", scene);
          }
          const controls = document.createElement("section");
          controls.id = "static-weather-fixtures";
          host.append(controls);
          mount(controls, "glimpse", scenes[0], { compact: true });
          mount(controls, "glimpse", scenes[0], {
            ambient_motion: false,
          });
          mount(controls, "local", scenes[0], { ambient_motion: false });
          mount(controls, "glimpse", ["unavailable", ""]);
          mount(controls, "local", ["unavailable", ""]);
        },
        { scenes, width, dark, palette },
      );
      await page.waitForFunction(() =>
        [...document.querySelectorAll("main harborline-weather")].every(
          (outer) => {
            const inner = outer;
            return (
              inner?.shadowRoot?.querySelector("#content")?.childElementCount &&
              [
                ...inner.shadowRoot.querySelectorAll<HTMLLinkElement>("link"),
              ].every((link) => link.sheet)
            );
          },
        ),
      );

      await waitForWeatherLayout(page);
      const result = await page.evaluate(
        ({ scenes, reduced }) => {
          const issues: Array<{
            scene: number;
            card: string;
            reason: string;
          }> = [];
          const rootOf = (outer: Element) => outer.shadowRoot!;
          const viewOverflow =
            document.documentElement.scrollWidth > innerWidth;
          const overhang = (shape: SVGGraphicsElement, boundary: DOMRect) => {
            const box = shape.getBBox();
            const matrix = shape.getScreenCTM();
            if (!matrix) throw Error("Missing painted transform");
            const style = getComputedStyle(shape);
            const halfStroke =
              style.stroke === "none"
                ? 0
                : Number.parseFloat(style.strokeWidth) / 2;
            // getBBox excludes stroke, including the round linecaps.
            const corners = [
              box.x - halfStroke,
              box.x + box.width + halfStroke,
            ].flatMap((x) =>
              [box.y - halfStroke, box.y + box.height + halfStroke].map((y) =>
                new DOMPoint(x, y).matrixTransform(matrix),
              ),
            );
            return Math.max(
              ...corners.flatMap(({ x, y }) => [
                boundary.left - x,
                x - boundary.right,
                boundary.top - y,
                y - boundary.bottom,
              ]),
            );
          };
          for (const pair of document.querySelectorAll<HTMLElement>(
            "[data-scene]",
          )) {
            const scene = Number(pair.dataset.scene);
            const effect = scenes[scene][1];
            for (const outer of pair.children) {
              const root = rootOf(outer);
              const fail = (reason: string) =>
                issues.push({ scene, card: root.host.localName, reason });
              const atmosphere = root.querySelector<HTMLElement>(".atmosphere");
              const card = root.querySelector("ha-card")!;
              const reading = root.querySelector(
                ".wx-glimpse-main, .wx-conditions-main",
              )!;
              const condition = reading.querySelector(
                ".weather-condition, .wx-condition-name",
              );
              const cardRect = card.getBoundingClientRect();
              if (
                !atmosphere ||
                atmosphere.dataset.effect !== effect ||
                !condition?.textContent?.trim()
              ) {
                fail("condition label or its scene is missing");
                continue;
              }
              const rect = atmosphere.getBoundingClientRect();
              const style = getComputedStyle(atmosphere);
              if (
                atmosphere.getAttribute("aria-hidden") !== "true" ||
                style.pointerEvents !== "none" ||
                !["hidden", "clip"].includes(style.overflow) ||
                rect.left < reading.getBoundingClientRect().right - 1 ||
                rect.right > cardRect.right - 1 ||
                rect.top < cardRect.top ||
                rect.bottom > cardRect.bottom ||
                card.scrollWidth > card.clientWidth + 1
              ) {
                fail(
                  "art escaped its card/reading column or intercepted content",
                );
              }
              const animations = atmosphere.getAnimations({
                subtree: true,
              });
              if (
                Boolean(animations.length) !==
                (!reduced && effect !== "exceptional")
              ) {
                fail("motion must run only when enabled");
              }
              const svg = [
                ...atmosphere.querySelectorAll<SVGSVGElement>(":scope > svg"),
              ];
              const fields = svg.filter((layer) =>
                layer.getAttribute("preserveAspectRatio")?.endsWith("slice"),
              );
              const figures = svg.filter((layer) => !fields.includes(layer));
              const hasField = [
                "rain",
                "heavy-rain",
                "storm-rain",
                "hail",
                "snow",
                "mix",
              ].includes(effect);
              const expectedFigures =
                effect === "wind" || effect === "wind-cloud"
                  ? 2
                  : hasField && effect !== "storm-rain"
                    ? 0
                    : 1;
              if (
                figures.length !== expectedFigures ||
                fields.length !== Number(hasField) ||
                svg.some((layer) => !layer.querySelector("path, circle"))
              )
                fail("unexpected scene composition");
              const samples = reduced
                ? [0]
                : [0, 0.25, 0.5, 0.75, 0.99, 1.5, 1.99];
              for (const fraction of samples) {
                for (const animation of animations) {
                  const timing = animation.effect!.getTiming();
                  animation.pause();
                  animation.currentTime =
                    (timing.delay ?? 0) + fraction * Number(timing.duration);
                }
                for (const figure of figures) {
                  const svgRect = figure.getBoundingClientRect();
                  for (const shape of figure.querySelectorAll<SVGGraphicsElement>(
                    "path, circle",
                  )) {
                    const clipped = Math.max(
                      overhang(shape, svgRect),
                      overhang(shape, rect),
                    );
                    if (clipped > 0.75)
                      fail(
                        "figure stroke clipped by " +
                          clipped.toFixed(1) +
                          "px at " +
                          fraction,
                      );
                  }
                }
              }
              // Capture every scene at the same visible phase, not a random
              // first frame in which the particle opacity may be zero.
              for (const animation of animations) {
                const timing = animation.effect!.getTiming();
                animation.currentTime =
                  (timing.delay ?? 0) + Number(timing.duration) * 0.65;
              }
            }
          }
          const controls = [
            ...document.querySelectorAll("#static-weather-fixtures > *"),
          ].map(rootOf);
          const pill = controls[0].querySelector<SVGSVGElement>(
            ".home-pill-icon svg",
          );
          const staticWorks =
            pill &&
            [
              ...pill.querySelectorAll<SVGGraphicsElement>("path, circle"),
            ].every(
              (shape) => overhang(shape, pill.getBoundingClientRect()) <= 0.75,
            ) &&
            controls.every((root) => !root.querySelector(".atmosphere")) &&
            controls[1].querySelector(".wx-condition-name")?.textContent &&
            controls[2].querySelector(".wx-condition-name")?.textContent &&
            controls[3].textContent?.includes("Conditions unavailable") &&
            controls[4].textContent?.includes("Conditions unavailable");
          return {
            viewOverflow,
            staticWorks: Boolean(staticWorks),
            issues,
          };
        },
        { scenes, reduced },
      );
      for (const finding of result.issues)
        failures.push(
          `${profile}: ${finding.card} ${label(finding.scene)}: ${finding.reason}`,
        );
      if (result.viewOverflow || !result.staticWorks || errors.length)
        failures.push(
          `${profile}: overflow=${result.viewOverflow}, static controls work=${result.staticWorks}, errors=${errors.join(", ")}`,
        );
      if (
        artifacts &&
        themed &&
        !reduced &&
        ["desktop-wide", "desktop-narrow", "phone"].includes(name)
      ) {
        for (const scene of [0, 5, 13, 16]) {
          const path = resolve(
            artifacts,
            `weather-ambient-${profile}-${label(scene)}.png`,
          );
          await page.locator(`[data-scene="${scene}"]`).screenshot({ path });
        }
      }
      passed++;
    } finally {
      await page.close();
    }
  }
  assert.equal(failures.length, 0, failures.slice(0, 24).join("\n"));
  console.log(
    `PASS weather artwork: ${scenes.length} scenes × two cards across ${passed} width/theme/motion cases, plus compact and disabled/missing weather`,
  );
}
