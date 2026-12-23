import assert from "node:assert/strict";
import { resolve } from "node:path";
import type { Browser } from "playwright";
import type { HomeAssistant, LovelaceCard } from "../src/types.js";

/** Fictional geometry fixture: exercise real card controls, not just its shell. */
export async function checkAdaptiveClimate(
  browser: Browser,
  url: URL,
  artifacts?: string,
) {
  for (const dark of [false, true]) {
    const page = await browser.newPage({
      viewport: { width: 390, height: 900 },
      colorScheme: dark ? "dark" : "light",
      hasTouch: true,
    });
    try {
      await page.route("**/*", (route) =>
        new URL(route.request().url()).origin === url.origin
          ? route.continue()
          : route.abort(),
      );
      await page.goto(url.href);
      await page.evaluate(async (dark) => {
        const tag = "harborline-ui-home-desktop-climate";
        await customElements.whenDefined(tag);
        const card = document.createElement(tag) as LovelaceCard;
        card.style.display = "block";
        card.style.inlineSize = "320px";
        const zoneOne = "climate.harborline_example_one";
        const zoneTwo = "climate.harborline_example_two";
        const zoneOffline = "climate.harborline_example_offline";
        const config = Object.freeze({
          title: "Adaptive climate",
          zones: Object.freeze([
            Object.freeze({
              entity: zoneOne,
              label: "Long demonstration thermostat label",
            }),
            Object.freeze({ entity: zoneTwo, label: "Studio zone" }),
            Object.freeze({ entity: zoneOffline, label: "Unavailable zone" }),
          ]),
        });
        const state = Object.freeze({
          state: "heat",
          attributes: Object.freeze({
            current_temperature: 66,
            temperature: 68,
            min_temp: 60,
            max_temp: 80,
            supported_features: 1,
            hvac_modes: Object.freeze(["off", "heat", "cool"]),
          }),
        });
        const hass = {
          states: {
            [zoneOne]: state,
            [zoneTwo]: state,
            [zoneOffline]: { state: "unavailable", attributes: {} },
          },
          themes: { darkMode: dark },
          config: { unit_system: { temperature: "°F" } },
          callService: () => {
            throw Error("No device command is allowed in this fixture");
          },
        } as unknown as HomeAssistant;
        card.setConfig(config);
        card.hass = hass;
        document.querySelector("main")?.append(card);
      }, dark);
      const card = page.locator("harborline-ui-home-desktop-climate");
      await card.locator(".desk-climate-zone").first().waitFor();
      await page.waitForFunction(() => {
        const card = document.querySelector(
          "harborline-ui-home-desktop-climate",
        );
        return Array.from(
          card?.shadowRoot?.querySelectorAll("link[rel=stylesheet]") ?? [],
        ).every((link) => Boolean((link as HTMLLinkElement).sheet));
      });
      for (const [viewport, allocated, columns] of [
        [390, 320, 1],
        [390, 360, 1],
        [768, 480, 1],
        [768, 540, 2],
        [1024, 610, 2],
        [1366, 705, 3],
        [1920, 880, 3],
      ] as const) {
        await page.setViewportSize({ width: viewport, height: 900 });
        await card.evaluate((element, allocated) => {
          (element as HTMLElement).style.inlineSize = allocated + "px";
        }, allocated);
        const geometry = await card.evaluate((element) => {
          const grid = element.shadowRoot!.querySelector(".desk-climate-grid")!;
          const zones = Array.from(grid.children);
          const box = (node: Element) => {
            const rect = node.getBoundingClientRect();
            return { left: rect.left, top: rect.top, width: rect.width };
          };
          const boxes = zones.map(box);
          const firstTop = boxes[0].top;
          return {
            columns: boxes.filter((item) => Math.abs(item.top - firstTop) < 1)
              .length,
            labels: zones.map((zone) => zone.getAttribute("aria-label")),
            minWidth: Math.min(...boxes.map((item) => item.width)),
            overflows: [
              grid,
              ...zones,
              ...Array.from(
                grid.querySelectorAll(
                  ".desk-climate-name, .desk-climate-controls, .desk-climate-stepper",
                ),
              ),
            ].filter((node) => node.scrollWidth > node.clientWidth + 2).length,
            offline: zones[2].querySelectorAll("button, select").length,
          };
        });
        assert.equal(
          geometry.columns,
          columns,
          `${allocated}px climate columns`,
        );
        assert.deepEqual(geometry.labels, [
          "Long demonstration thermostat label",
          "Studio zone",
          "Unavailable zone",
        ]);
        assert(geometry.minWidth >= 180, `${allocated}px cramped climate zone`);
        assert.equal(geometry.overflows, 0, `${allocated}px overflow`);
        assert.equal(
          geometry.offline,
          0,
          "Unavailable zones must be read-only",
        );
        assert.equal(await card.getByRole("combobox").count(), 2);
        assert.equal(
          await card.getByRole("button", { name: /Raise setpoint/ }).count(),
          2,
        );
        if (artifacts && [320, 540, 705].includes(allocated))
          await card.screenshot({
            path: resolve(
              artifacts,
              `adaptive-climate-${allocated}-${dark ? "dark" : "light"}.png`,
            ),
            animations: "disabled",
          });
      }
      assert.equal(await card.count(), 1);
    } finally {
      await page.close();
    }
  }
  console.log(
    "PASS adaptive climate: 7 allocated widths in both palettes, no live commands",
  );
}
