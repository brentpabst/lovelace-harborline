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
  for (const [dark, touch] of [
    [false, false],
    [true, false],
    [false, true],
    [true, true],
  ] as const) {
    const page = await browser.newPage({
      viewport: { width: 390, height: 900 },
      colorScheme: dark ? "dark" : "light",
      hasTouch: touch,
    });
    try {
      await page.route("**/*", (route) =>
        new URL(route.request().url()).origin === url.origin
          ? route.continue()
          : route.abort(),
      );
      await page.goto(url.href);
      await page.evaluate(async (dark) => {
        const tag = "harborline-climate";
        await customElements.whenDefined(tag);
        const card = document.createElement(tag) as LovelaceCard;
        card.style.display = "block";
        card.style.inlineSize = "320px";
        const zoneOne = "climate.harborline_example_one";
        const zoneTwo = "climate.harborline_example_two";
        const zoneOffline = "climate.harborline_example_offline";
        const zoneRange = "climate.harborline_example_range";
        const config = Object.freeze({
          title: "Adaptive climate",
          zones: Object.freeze([
            Object.freeze({
              entity: zoneOne,
              label: "Long demonstration thermostat label",
            }),
            Object.freeze({ entity: zoneTwo, label: "Studio zone" }),
            Object.freeze({ entity: zoneOffline, label: "Unavailable zone" }),
            Object.freeze({ entity: zoneRange, label: "Range zone" }),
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
            [zoneTwo]: {
              ...state,
              attributes: { ...state.attributes, temperature: 70.5 },
            },
            [zoneOffline]: { state: "unavailable", attributes: {} },
            [zoneRange]: {
              ...state,
              state: "heat_cool",
              attributes: {
                ...state.attributes,
                supported_features: 2,
                target_temp_low: 65,
                target_temp_high: 75,
                hvac_modes: ["off", "heat_cool"],
              },
            },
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
      const card = page.locator("harborline-climate");
      await card.locator(".desk-climate-zone").first().waitFor();
      await page.waitForFunction(() => {
        const card = document.querySelector("harborline-climate");
        return Array.from(
          card?.shadowRoot?.querySelectorAll("link[rel=stylesheet]") ?? [],
        ).every((link) => Boolean((link as HTMLLinkElement).sheet));
      });
      for (const [viewport, allocated, columns, controlColumns] of [
        [390, 220, 1, 1],
        [390, 320, 1, 2],
        [390, 360, 1, 2],
        [768, 480, 1, 2],
        [768, 540, 2, 2],
        [1024, 610, 2, 2],
        [1366, 662, 3, 2],
        [1366, 705, 3, 2],
        [1920, 880, 3, 2],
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
            cardContentWidth: grid.getBoundingClientRect().width,
            readings: zones.map((zone) => {
              const reading = zone.querySelector(
                ".desk-climate-reading strong",
              )!;
              const css = getComputedStyle(reading);
              return {
                size: parseFloat(css.fontSize),
                lineHeight: parseFloat(css.lineHeight),
                weight: css.fontWeight,
                font: css.fontFamily,
              };
            }),
            controlColumns: zones.map((zone) => {
              const children = Array.from(
                zone.querySelector(".desk-climate-controls")!.children,
              );
              const top = children[0].getBoundingClientRect().top;
              return children.filter(
                (child) =>
                  Math.abs(child.getBoundingClientRect().top - top) < 1,
              ).length;
            }),
            controls: zones.map((zone) =>
              Array.from(
                zone.querySelectorAll(
                  ".desk-climate-stepper, .desk-climate-range, .desk-climate-blank, select",
                ),
              ).map((el) => {
                const rect = el.getBoundingClientRect();
                const css = getComputedStyle(el);
                return {
                  top: rect.top,
                  height: rect.height,
                  appearance: css.appearance,
                  tag: el.localName,
                };
              }),
            ),
            minimumButtonWidth: Math.min(
              ...Array.from(grid.querySelectorAll(".desk-climate-step")).map(
                (el) => el.getBoundingClientRect().width,
              ),
            ),
            minimumButtonHeight: Math.min(
              ...Array.from(grid.querySelectorAll(".desk-climate-step")).map(
                (el) => el.getBoundingClientRect().height,
              ),
            ),

            overflows: [
              grid,
              ...zones,
              ...Array.from(
                grid.querySelectorAll(
                  ".desk-climate-name, .desk-climate-controls, .desk-climate-stepper, .desk-climate-reading",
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
          "Range zone",
        ]);
        assert(geometry.minWidth >= 180, `${allocated}px cramped climate zone`);
        // The readout scales with the overall climate card content, not its nested zone.
        // At the reference desktop allocation (705px) that restores ~33px rather than 26px.
        const expectedReading = Math.max(
          26,
          Math.min(40, geometry.cardContentWidth * 0.05),
        );
        for (const reading of geometry.readings) {
          assert(
            Math.abs(reading.size - expectedReading) < 0.1,
            `${allocated}px climate readout ${reading.size}px; expected ${expectedReading}px`,
          );
          assert(
            Math.abs(reading.lineHeight - reading.size) < 0.1,
            `${allocated}px readout line height`,
          );
          assert.equal(reading.weight, "400");
          assert.match(reading.font, /serif/i);
        }
        assert.deepEqual(
          geometry.controlColumns,
          Array(4).fill(controlColumns),
          `${allocated}px setpoint/mode rows`,
        );
        assert(
          geometry.minimumButtonWidth >= 24,
          `${allocated}px setpoint touch width ${geometry.minimumButtonWidth}`,
        );
        assert(
          geometry.minimumButtonHeight >= (touch ? 42 : 30),
          `${allocated}px setpoint touch height ${geometry.minimumButtonHeight}`,
        );
        for (const controls of geometry.controls) {
          assert.equal(controls.length, 2);
          const [setpoint, mode] = controls;
          assert(Math.abs(setpoint.height - mode.height) < 1);
          assert(mode.height >= (touch ? 44 : 34));
          if (controlColumns === 2)
            assert(Math.abs(setpoint.top - mode.top) < 1);
          if (mode.tag === "select")
            assert.equal(
              mode.appearance,
              "none",
              "Use styled native select chrome, not platform-specific inset painting",
            );
        }
        assert.equal(geometry.overflows, 0, `${allocated}px overflow`);
        assert.equal(
          geometry.offline,
          0,
          "Unavailable zones must be read-only",
        );
        assert.equal(await card.getByRole("combobox").count(), 3);
        assert.equal(
          await card.getByRole("button", { name: /Raise setpoint/ }).count(),
          2,
        );
        if (artifacts && [320, 540, 662, 705].includes(allocated))
          await card.screenshot({
            path: resolve(
              artifacts,
              `adaptive-climate-${allocated}-${dark ? "dark" : "light"}-${touch ? "touch" : "pointer"}.png`,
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
    "PASS adaptive climate: 9 allocated widths, both palettes and pointer/touch profiles, no live commands",
  );
}
