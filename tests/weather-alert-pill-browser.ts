import assert from "node:assert/strict";
import type { Browser } from "playwright";
import type { HomeAssistant, LovelaceCard } from "../src/types.js";

/** Compare the actual alert and generic pill using identical content and width. */
export async function checkWeatherAlertPill(browser: Browser, url: URL) {
  for (const width of [390, 1366]) {
    for (const colorScheme of ["light", "dark"] as const) {
      const page = await browser.newPage({
        viewport: { width, height: 850 },
        colorScheme,
        hasTouch: width === 390,
      });
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      try {
        await page.goto(url.href);
        await page.waitForFunction(
          () =>
            customElements.get("harborline-weather-alerts") &&
            customElements.get("harborline-card"),
        );
        await page.evaluate((dark) => {
          const main = document.querySelector("main")!;
          main.style.width = "min(100%, 360px)";
          const nws = "sensor.harborline_example_alert_feed";
          const lightning = "binary_sensor.harborline_example_lightning";
          const hass = {
            states: {
              [nws]: {
                state: "2",
                attributes: {
                  Alerts: [
                    {
                      Event: "Flood Watch",
                      ID: "a",
                      Status: "Actual",
                      Ends: new Date(Date.now() + 3600000).toISOString(),
                      Description: "Fixture flood information",
                    },
                    {
                      Event: "Wind Advisory",
                      ID: "b",
                      Status: "Actual",
                      Ends: new Date(Date.now() + 7200000).toISOString(),
                    },
                  ],
                },
              },
              [lightning]: { state: "off", attributes: {} },
            },
            config: { time_zone: "UTC" },
            themes: { darkMode: dark },
          } as unknown as HomeAssistant;
          const alert = document.createElement(
            "harborline-weather-alerts",
          ) as LovelaceCard;
          alert.setConfig({
            nws,
            binary_entities: { is_lightning: lightning },
          });
          alert.hass = hass;
          main.append(alert);
          const setLightning = (state: string) => {
            hass.states[lightning] = {
              state,
              attributes: {},
            } as HomeAssistant["states"][string];
            alert.hass = { ...hass };
          };
          Object.assign(window, { setLightning });
        }, colorScheme === "dark");
        const alert = page.locator("harborline-weather-alerts");
        const surface = alert.locator("ha-card[data-harborline-surface=pill]");
        const trigger = surface.locator("button[data-action=alert-banner]");
        await trigger.waitFor();
        const title = await surface.locator(".card-header__title").innerText();
        const subtitle = await surface
          .locator(".card-header__subtitle")
          .innerText();
        assert.match(title, /Flood Watch/);
        assert.match(subtitle, /1 more|\+1|1 other/i);
        await page.evaluate(
          ({ title, subtitle }) => {
            const ref = document.createElement(
              "harborline-card",
            ) as LovelaceCard;
            ref.setConfig({
              variant: "pill",
              title,
              details: subtitle,
              icon: "mdi:alert-outline",
              details_entity: "sensor.harborline_example_alert_feed",
            });
            ref.hass = {
              states: {
                "sensor.harborline_example_alert_feed": {
                  state: "2",
                  attributes: {},
                },
              },
            } as unknown as HomeAssistant;
            document.querySelector("main")!.append(ref);
          },
          { title, subtitle },
        );
        const reference = page
          .locator("harborline-card ha-card[data-harborline-surface=pill]")
          .first();
        await reference.locator(".card-surface__trigger").waitFor();
        const measure = async (locator: typeof surface) =>
          locator.evaluate(async (el) => {
            const links = [
              ...(
                el.getRootNode() as ShadowRoot
              ).querySelectorAll<HTMLLinkElement>("link[rel=stylesheet]"),
            ];
            await Promise.all(
              links.map((link) =>
                link.sheet
                  ? Promise.resolve()
                  : new Promise<void>((resolve) => {
                      link.addEventListener("load", () => resolve(), {
                        once: true,
                      });
                      link.addEventListener("error", () => resolve(), {
                        once: true,
                      });
                    }),
              ),
            );
            const rect = el.getBoundingClientRect();
            const arrow = el
              .querySelector(".card-surface__trigger svg")!
              .getBoundingClientRect();
            const icon = el
              .querySelector(".card-header__icon")!
              .getBoundingClientRect();
            const text = el.querySelector(".card-header__title")!;
            const label = text.getBoundingClientRect();
            const style = getComputedStyle(el);
            return {
              arrow: [
                arrow.top - rect.top,
                rect.right - arrow.right,
                arrow.width,
                arrow.height,
              ],
              icon: [
                icon.left - rect.left,
                icon.width,
                label.left - icon.right,
              ],
              font: getComputedStyle(text).fontSize,
              radius: style.borderRadius,
              padding: [
                style.paddingBlockStart,
                style.paddingInlineStart,
                style.paddingInlineEnd,
              ],
              height: rect.height,
              hit: el
                .querySelector(".card-surface__trigger")!
                .getBoundingClientRect().width,
            };
          });
        const a = await measure(surface),
          b = await measure(reference);
        const close = (x: number[], y: number[]) =>
          x.forEach((v, i) =>
            assert(
              Math.abs(v - y[i]) <= 1,
              "Shared pill geometry differs: " + JSON.stringify({ a: x, b: y }),
            ),
          );
        close(a.arrow, b.arrow);
        close(a.icon, b.icon);
        assert.equal(a.font, b.font);
        assert.equal(a.radius, b.radius);
        assert.deepEqual(a.padding, b.padding);
        assert(a.hit >= 44);
        if (width === 1366) {
          await page.route("**/example-*.svg", (route) =>
            route.fulfill({
              contentType: "image/svg+xml",
              body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><circle cx="8" cy="8" r="7" fill="#678"/></svg>',
            }),
          );
          await page.evaluate(() => {
            const pair = document.createElement(
              "harborline-card",
            ) as LovelaceCard;
            pair.setConfig({
              variant: "pill",
              title: "A @ B",
              pill_entity: "sensor.example_pair",
              tap_action: { action: "navigate", navigation_path: "/example" },
            });
            pair.hass = {
              states: {
                "sensor.example_pair": {
                  state: "Scheduled",
                  attributes: {
                    logos: [
                      { url: "/example-a.svg", alt: "A", label: "A" },
                      { url: "/example-b.svg", alt: "B", label: "B" },
                    ],
                  },
                },
              },
            } as unknown as HomeAssistant;
            document.querySelector("main")!.append(pair);
          });
          const paired = page
            .locator("harborline-card ha-card[data-harborline-surface=pill]")
            .last();
          await paired.locator("[data-pill-paired]").waitFor();
          await measure(paired);
          for (const themed of [false, true]) {
            await page.evaluate((themed) => {
              const root = document.documentElement;
              if (themed) {
                root.style.setProperty(
                  "--harborline-ui-tint",
                  "rgb(220, 235, 248)",
                );
                root.style.setProperty(
                  "--harborline-ui-accent",
                  "rgb(16, 53, 86)",
                );
              } else {
                root.style.removeProperty("--harborline-ui-tint");
                root.style.removeProperty("--harborline-ui-accent");
              }
            }, themed);
            for (const pill of [reference, surface, paired]) {
              await pill.scrollIntoViewIfNeeded();
              await page.mouse.move(1000, 750);
              const read = () =>
                pill.evaluate((el) => {
                  const button = el.querySelector(".card-surface__trigger")!;
                  const glyph = button.querySelector("svg")!;
                  return {
                    surface: getComputedStyle(el).backgroundImage,
                    trigger: getComputedStyle(button).backgroundColor,
                    opacity: getComputedStyle(glyph).opacity,
                    hit: button.getBoundingClientRect().width,
                  };
                });
              const before = await read();
              const box = (await pill.boundingBox())!;
              await page.mouse.move(box.x + 15, box.y + box.height / 2);
              const body = await read();
              assert.equal(
                body.trigger,
                before.trigger,
                "Pill body hover must not paint a detached disclosure rectangle",
              );
              assert.notEqual(
                body.surface,
                before.surface,
                "Whole pill should visibly respond to hover",
              );
              assert.equal(body.opacity, "1");
              assert.equal(body.hit, 44);
              await pill.locator(".card-surface__trigger").hover();
              const arrow = await read();
              assert.deepEqual(
                arrow,
                body,
                "Pill and chevron hover must share feedback",
              );
              await page.mouse.move(1000, 750);
              assert.deepEqual(
                await read(),
                before,
                "Pointer exit should clear hover",
              );
            }
          }
        }
        if (width === 390) await trigger.tap();
        else await trigger.click();
        const dialog = alert.locator("dialog[open]");
        await dialog.waitFor();
        assert.match(await dialog.innerText(), /Fixture flood information/);
        await dialog.locator(".harborline-drawer-dismiss").click();
        await dialog.waitFor({ state: "hidden" });
        await page.evaluate(() =>
          (
            window as unknown as { setLightning: (s: string) => void }
          ).setLightning("on"),
        );
        await surface.locator(".nearby").waitFor();
        const combined = await measure(surface);
        close(combined.arrow, a.arrow);
        assert(combined.height > a.height);
        if (width === 390) await surface.locator(".card-header__title").tap();
        else await surface.locator(".card-header__title").click();
        await dialog.waitFor();
        assert.match(await dialog.innerText(), /lightning/i);
        await dialog.locator(".harborline-drawer-dismiss").click();
        await dialog.waitFor({ state: "hidden" });
        assert.deepEqual(errors, []);
        console.log(
          "PASS weather alerts shared pill geometry",
          width,
          colorScheme,
        );
      } finally {
        await page.close();
      }
    }
  }
}
