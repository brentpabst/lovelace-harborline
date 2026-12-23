import assert from "node:assert/strict";
import type { Browser } from "playwright";
import type { HomeAssistant, LovelaceCard } from "../src/types.js";
import { resolve } from "node:path";
/** Exercise vacuum against the installed bundle at narrow and wide card widths,
 * in both palettes. No physical device calls. */
export async function checkVacuumAppliance(
  browser: Browser,
  url: URL,
  artifacts?: string,
) {
  for (const width of [320, 390, 1366])
    for (const scheme of ["light", "dark"] as const) {
      const page = await browser.newPage({
        viewport: { width, height: 850 },
        hasTouch: width < 700,
        colorScheme: scheme,
      });
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      try {
        await page.goto(url.href);
        await page.waitForFunction(
          () => !!customElements.get("harborline-appliances"),
        );
        await page.evaluate(
          ({ width, scheme }) => {
            const states: HomeAssistant["states"] = {
              "vacuum.fixture": {
                state: "cleaning",
                attributes: { fan_speed: "normal", supported_features: 0 },
              },
              "sensor.fixture_charge": {
                state: "84",
                attributes: {
                  device_class: "battery",
                  unit_of_measurement: "%",
                },
              },
              "sensor.fixture_time": {
                state: "28",
                attributes: { unit_of_measurement: "min" },
              },
              "sensor.fixture_area": {
                state: "36",
                attributes: { unit_of_measurement: "m²" },
              },
              "sensor.fixture_station": { state: "idle", attributes: {} },
              "select.fixture_map": { state: "Demo map", attributes: {} },
              "binary_sensor.fixture_mop": { state: "on", attributes: {} },
              "sensor.fixture_filter": {
                state: "71",
                attributes: { unit_of_measurement: "%" },
              },
            };
            const translations: Record<string, string> = {
              "sensor.fixture_time": "stats_time",
              "sensor.fixture_area": "stats_area",
              "sensor.fixture_station": "station_state",
              "select.fixture_map": "active_map",
              "binary_sensor.fixture_mop": "water_mop_attached",
              "sensor.fixture_filter": "lifespan_filter",
            };
            const hass: HomeAssistant = {
              states,
              config: { unit_system: { length: "mi" } },
              themes: { darkMode: scheme === "dark" },
              devices: { fixture: { id: "fixture" } },
              entities: Object.fromEntries(
                Object.keys(states).map((entity_id) => [
                  entity_id,
                  {
                    entity_id,
                    device_id: "fixture",
                    translation_key: translations[entity_id],
                  },
                ]),
              ),
            };
            const main = document.querySelector("main")!;
            const dark = scheme === "dark";
            main.replaceChildren();
            const palette = {
              "primary-text-color": dark ? "#f7f7f7" : "#202b3d",
              "secondary-text-color": dark ? "#b8c7d9" : "#42556d",
              "primary-color": dark ? "#b6d6ff" : "#203f64",
              "ha-card-background": dark ? "#1a2738" : "#fcfbf9",
              "divider-color": dark ? "#324961" : "#d7dbdc",
            };
            for (const [key, value] of Object.entries(palette))
              main.style.setProperty("--" + key, value);
            const card = document.createElement(
              "harborline-appliances",
            ) as LovelaceCard;
            card.style.width = Math.min(width - 32, 360) + "px";
            card.setConfig({ kind: "vacuum", device: "fixture" });
            card.hass = hass;
            main.append(card);
            const fixture = { hass, calls: 0, moreInfo: "" };
            hass.callService = async () => {
              fixture.calls++;
              throw Error("Unexpected service call");
            };
            window.addEventListener(
              "hass-more-info",
              (e) => (fixture.moreInfo = (e as CustomEvent).detail.entityId),
            );
            Object.assign(window, { vacuumFixture: fixture });
          },
          { width, scheme },
        );
        const card = page.locator("harborline-appliances");
        await card.getByText("Cleaning", { exact: true }).waitFor();
        assert.equal(
          await card.getByText("Vacuum", { exact: true }).count(),
          1,
        );
        assert.equal(
          await card.getByText("Battery 84%", { exact: true }).count(),
          1,
        );
        assert.equal(
          await card.getByText("28 min", { exact: true }).count(),
          1,
        );
        assert.equal(
          await card.getByText("388 ft²", { exact: true }).count(),
          1,
        );
        assert.equal(
          await card
            .locator("[aria-label='Cycle stages'], .cycle-countdown-bar")
            .count(),
          0,
        );
        assert.equal(
          await card
            .getByRole("progressbar", { name: "Battery level" })
            .getAttribute("value"),
          "84",
        );
        assert(
          await card.evaluate((el) => {
            const root = el.shadowRoot!.querySelector("ha-card")!;
            return root.scrollWidth <= root.clientWidth + 1;
          }),
          "No horizontal overflow",
        );
        if (artifacts)
          await card.screenshot({
            path: resolve(artifacts, `vacuum-${width}-${scheme}.png`),
          });
        await card.locator(".card-surface__trigger").click();
        await card.getByText("Reported readings", { exact: true }).waitFor();
        assert.equal(
          await card.getByText("Filter life", { exact: true }).count(),
          1,
        );
        assert.equal(await card.getByText("71%", { exact: true }).count(), 1);
        await card
          .getByRole("button", { name: "View in Home Assistant" })
          .click();
        const native = await page.evaluate(() => {
          const f = (
            window as unknown as {
              vacuumFixture: { calls: number; moreInfo: string };
            }
          ).vacuumFixture;
          return { calls: f.calls, moreInfo: f.moreInfo };
        });
        assert.deepEqual(native, { calls: 0, moreInfo: "vacuum.fixture" });
        // Native more-info closes the shared drawer asynchronously. Wait for
        // that exit before changing states, and assert against the card surface
        // rather than accidentally matching the drawer's duplicate status.
        await card
          .getByText("Reported readings", { exact: true })
          .waitFor({ state: "hidden" });
        const surface = card.locator("ha-card[data-harborline-card]");
        assert.equal(await surface.count(), 1);
        for (const [state, label] of [
          ["docked", "Docked"],
          ["unknown", "Status unknown"],
          ["unavailable", "Unavailable"],
        ]) {
          await card.evaluate((el, state) => {
            const f = (
              window as unknown as { vacuumFixture: { hass: HomeAssistant } }
            ).vacuumFixture;
            f.hass.states["vacuum.fixture"]!.state = state;
            (el as LovelaceCard).hass = { ...f.hass };
          }, state);
          await surface.getByText(label, { exact: true }).waitFor();
          assert.equal(
            await surface.getByText("Cleaning time", { exact: true }).count(),
            0,
          );
          assert.equal(
            await surface.getByText("Area cleaned", { exact: true }).count(),
            0,
          );
        }
        assert.deepEqual(errors, []);
      } finally {
        await page.close();
      }
    }
}
