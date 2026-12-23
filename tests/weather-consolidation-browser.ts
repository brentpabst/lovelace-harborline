import assert from "node:assert/strict";
import type { Browser } from "playwright";
import type { HomeAssistant, LovelaceCard } from "../src/types.js";

/** Full visibility combinations and one logical adaptive instance, in both modes. */
export async function checkWeatherConsolidation(
  browser: Browser,
  url: URL,
  artifactDirectory?: string,
) {
  for (const colorScheme of ["light", "dark"] as const) {
    const page = await browser.newPage({
      viewport: { width: 1366, height: 950 },
      colorScheme,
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
      await page.evaluate((dark) => {
        const host = document.querySelector("main")!;
        Object.assign(host.style, {
          display: "grid",
          gridTemplateColumns: "repeat(3, 344px)",
          gap: "12px",
        });
        document.documentElement.style.setProperty(
          "--primary-text-color",
          dark ? "#f5f3ee" : "#17263a",
        );
        document.documentElement.style.setProperty(
          "--ha-card-background",
          dark ? "#202020" : "#fff",
        );
        const weather = "weather.harborline_example_conditions";
        const rain = "binary_sensor.harborline_example_raining";
        const summary = "sensor.harborline_example_outlook";
        const hass = {
          states: {
            [weather]: {
              state: "sunny",
              attributes: {
                temperature: 21.3,
                temperature_unit: "°C",
                wind_speed: 9,
                wind_speed_unit: "mph",
                wind_bearing: 270,
              },
            },
            [rain]: { state: "off", attributes: {} },
            [summary]: {
              state: "Clear tomorrow",
              attributes: {
                updated_at: new Date().toISOString(),
                forecast_entity: weather,
                source: "ai_task",
                long_outlook: "Clear tomorrow.",
              },
            },
            "sun.sun": { state: "above_horizon", attributes: {} },
          },
          themes: { darkMode: dark },
          config: { time_zone: "UTC", unit_system: { temperature: "°C" } },
          callApi: async () => ({}),
          callWS: async () => ({}),
          callService: async () => {
            throw Error("No device services in visual fixtures");
          },
        } as unknown as HomeAssistant;
        const mount = (id: string, flags: object) => {
          const card = document.createElement(
            "harborline-weather",
          ) as LovelaceCard;
          card.id = id;
          card.setConfig({
            entity: weather,
            summary_entity: summary,
            binary_entities: { is_raining: rain },
            ambient_motion: false,
            ...flags,
          });
          card.hass = hass;
          host.append(card);
        };
        for (let i = 0; i < 8; i++) {
          mount("case-" + i, {
            show_outlook: Boolean(i & 1),
            show_attributes: Boolean(i & 2),
            show_rain_indicator: Boolean(i & 4),
          });
        }
        mount("adaptive", { responsive: true, show_details: true });
        mount("compact", { compact: true });
        mount("no-details", {
          show_details: false,
          whole_card_action: true,
          details_path: "/fixture/weather",
        });
        mount("no-details-compact", { show_details: false, compact: true });
      }, colorScheme === "dark");
      await page.waitForFunction(() =>
        [...document.querySelectorAll("harborline-weather")].every(
          (card) =>
            Boolean(
              card.shadowRoot?.querySelector(
                ".wx-conditions, .home-status-pill",
              ),
            ) &&
            [
              ...(card.shadowRoot?.querySelectorAll<HTMLLinkElement>("link") ??
                []),
            ].every((link) => Boolean(link.sheet)),
        ),
      );
      const visibility = await page.evaluate(() =>
        Array.from({ length: 8 }, (_, i) => {
          const root = document.querySelector("#case-" + i)!.shadowRoot!;
          const label = root.querySelector(".wx-outlook .eyebrow");
          const text = root.querySelector(".wx-outlook strong");
          return {
            outlook: Boolean(label?.textContent?.includes("What Changes Next")),
            inline: Boolean(
              label &&
              text &&
              getComputedStyle(label).display === "inline" &&
              getComputedStyle(text).display === "inline",
            ),
            attributes: Boolean(root.querySelector(".wx-condition-data")),
            rain: Boolean(
              root
                .querySelector(".wx-chip")
                ?.textContent?.includes("Dry at station"),
            ),
            conditionCount: root.querySelectorAll(".wx-conditions").length,
          };
        }),
      );
      for (const [i, row] of visibility.entries()) {
        assert.deepEqual(
          row,
          {
            outlook: Boolean(i & 1),
            inline: Boolean(i & 1),
            attributes: Boolean(i & 2),
            rain: Boolean(i & 4),
            conditionCount: 1,
          },
          colorScheme + ": case " + i,
        );
      }
      const noDetails = page.locator("#no-details");
      assert.equal(
        await noDetails.locator('button[data-action="weather"]').count(),
        0,
      );
      assert.equal(await noDetails.locator(".card-surface").count(), 0);
      const informationalPill = page.locator(
        "#no-details-compact .home-status-pill",
      );
      assert.equal(
        await informationalPill.locator(".home-pill-arrow").count(),
        0,
      );
      assert.equal(await informationalPill.isEnabled(), false);
      await noDetails.locator(".wx-conditions").click();
      assert.equal(await page.locator("#no-details dialog[open]").count(), 0);
      assert(!page.url().endsWith("/fixture/weather"));
      const adaptive = page.locator("#adaptive");
      assert.equal(await adaptive.locator(".wx-conditions").count(), 1);
      assert.equal(
        await adaptive
          .getByRole("button", { name: "Weather details", exact: true })
          .count(),
        1,
      );
      assert.equal(await page.locator("#compact .home-status-pill").count(), 1);
      await adaptive.evaluate((e) => {
        e.style.width = "175px";
      });
      await adaptive.locator(".home-status-pill").waitFor();
      assert.equal(await page.locator("#adaptive").count(), 1);
      assert.equal(await adaptive.locator(".wx-conditions").count(), 0);
      await adaptive.evaluate((e) => {
        e.style.width = "344px";
      });
      await adaptive.locator(".wx-conditions").waitFor();
      assert.equal(await adaptive.locator(".home-status-pill").count(), 0);
      if (artifactDirectory)
        await page.screenshot({
          path: artifactDirectory + "/weather-" + colorScheme + ".png",
          fullPage: true,
        });
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  }
}
