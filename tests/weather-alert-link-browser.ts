import assert from "node:assert/strict";
import type { Browser } from "playwright";
import type { HomeAssistant, LovelaceCard } from "../src/types.js";

export async function checkWeatherAlertLink(browser: Browser, url: URL) {
  for (const width of [390, 1366]) {
    const page = await browser.newPage({
      viewport: { width, height: 850 },
      hasTouch: width === 390,
      colorScheme: width === 390 ? "dark" : "light",
    });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    try {
      const target = new URL(url);
      target.search = "?preserve=1";
      target.hash = "weather-alerts";
      await page.goto(target.href);
      await page.waitForFunction(() =>
        customElements.get("harborline-weather"),
      );
      await page.evaluate(() => {
        const weather = "weather.harborline_example_conditions";
        const nws = "sensor.harborline_example_alerts";
        const hass = {
          states: {
            [weather]: {
              state: "rainy",
              attributes: { temperature: 20, temperature_unit: "°C" },
            },
            [nws]: { state: "unavailable", attributes: {} },
          },
          config: { time_zone: "UTC" },
          callApi: async () => ({}),
          callWS: async () => ({}),
        } as unknown as HomeAssistant;
        const main = document.querySelector("main")!;
        const mount = (id: string, link?: string) => {
          const card = document.createElement(
            "harborline-weather",
          ) as LovelaceCard;
          card.id = id;
          card.setConfig({
            entity: weather,
            nws,
            hide_forecast: true,
            show_details: false,
            ambient_motion: false,
            alerts_drawer_id: link,
          });
          main.append(card);
          card.hass = hass;
        };
        mount("unconfigured");
        mount("first", "weather-alerts");
        mount("duplicate", "weather-alerts");
        const feed = (state: string) => {
          hass.states[nws] = {
            state,
            attributes: {
              Alerts:
                state === "1"
                  ? [
                      {
                        Event: "Flood Watch",
                        Status: "Actual",
                        Ends: new Date(Date.now() + 3600000).toISOString(),
                        Description: "Fictional alert details",
                      },
                    ]
                  : [],
            },
          } as HomeAssistant["states"][string];
          for (const card of main.querySelectorAll("harborline-weather"))
            (card as LovelaceCard).hass = { ...hass };
        };
        Object.assign(window, { feed });
      });
      const dialog = page.locator("#first dialog");
      const allOpen = page.locator("harborline-weather dialog[open]");
      await page.locator("#first .weather").waitFor();
      assert.equal(
        await allOpen.count(),
        0,
        "unavailable feed must not open a drawer",
      );
      await page.evaluate(() =>
        (window as unknown as { feed: (state: string) => void }).feed("0"),
      );
      assert.equal(await allOpen.count(), 0, "empty feed must not open");
      await page.evaluate(() =>
        (window as unknown as { feed: (state: string) => void }).feed("1"),
      );
      await dialog.locator("article").waitFor();
      await page.locator("#first dialog[open]").waitFor();
      assert.equal(await allOpen.count(), 1, "only one visible owner may open");
      assert.match(await dialog.innerText(), /Fictional alert details/);
      const close = dialog.locator(".harborline-drawer-dismiss");
      if (width === 390) await close.tap();
      else await page.keyboard.press("Escape");
      await page.waitForFunction(() => location.hash === "");
      assert.equal(new URL(page.url()).search, "?preserve=1");
      await page.evaluate(() =>
        (window as unknown as { feed: (state: string) => void }).feed("1"),
      );
      assert.equal(
        await allOpen.count(),
        0,
        "telemetry may not reopen a dismissed drawer",
      );
      const alert = page.locator("#first button[data-action=alerts]");
      if (width === 390) await alert.tap();
      else await alert.click();
      await page.locator("#first dialog[open]").waitFor();
      await close.click();
      await page.locator("#first dialog[open]").waitFor({ state: "hidden" });
      await page.evaluate(() => {
        history.pushState(history.state, "", "#weather-alerts");
        window.dispatchEvent(new Event("location-changed"));
      });
      await page.locator("#first dialog[open]").waitFor();
      await page.goBack();
      await page.locator("#first dialog[open]").waitFor({ state: "hidden" });
      await page.evaluate(() => {
        location.hash = "other-drawer";
      });
      await page.waitForFunction(() => location.hash === "#other-drawer");
      assert.equal(await allOpen.count(), 0);
      await page.evaluate(() => {
        location.hash = "weather-alerts";
      });
      await page.locator("#first dialog[open]").waitFor();
      await page.evaluate(() => document.querySelector("#first")!.remove());
      await page.locator("#duplicate dialog[open]").waitFor();
      await page.locator("#duplicate .harborline-drawer-dismiss").click();
      await page.waitForFunction(() => !location.hash);
      assert.deepEqual(errors, []);
      console.log("PASS weather alert deep link", width);
    } finally {
      await page.close();
    }
  }
}
