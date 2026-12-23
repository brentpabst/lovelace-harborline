import assert from "node:assert/strict";
import type { Browser } from "playwright";
import type { HomeAssistant, LovelaceCard } from "../src/types.js";

/** Exercise the generated component entry through actual browser render and
 * interaction, with no native integration, real devices or outbound services. */
export async function verifyApplianceDeviceFixtures(
  browser: Browser,
  origin: URL,
) {
  for (const width of [390, 1366]) {
    for (const harborline of [false, true]) {
      for (const dark of [false, true]) {
        const name = [
          width,
          harborline ? "harborline" : "stock",
          dark ? "dark" : "light",
        ].join("-");
        const page = await browser.newPage({
          viewport: { width, height: 850 },
          colorScheme: dark ? "dark" : "light",
          hasTouch: width === 390,
        });
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await page.route("**/*", (route) =>
          new URL(route.request().url()).origin === origin.origin
            ? route.continue()
            : route.abort(),
        );
        try {
          await page.goto(
            new URL("/ordinary-dashboard/appliance-device-fixtures", origin)
              .href,
          );
          await page.evaluate(
            async ({ harborline, dark }) => {
              const mount = document.querySelector("main")!;
              const palette = harborline
                ? {
                    "--harborline-drawer-surface": dark ? "#142135" : "#f6f8fc",
                    "--harborline-drawer-raised": dark ? "#1a2a40" : "#e8eff7",
                    "--harborline-drawer-ink": dark ? "#eff4fb" : "#132740",
                    "--harborline-drawer-muted": dark ? "#b6c3d3" : "#485f79",
                  }
                : {};
              for (const [key, value] of Object.entries({
                "--ha-card-background": dark ? "#202020" : "#fff",
                "--primary-text-color": dark ? "#eee" : "#17263a",
                "--secondary-text-color": dark ? "#bbb" : "#485f79",
                "--primary-color": dark ? "#b9d3f9" : "#203a60",
                ...palette,
              }))
                mount.style.setProperty(key, value);
              const commands: object[] = [];
              const hass: HomeAssistant = {
                states: {},
                entities: {},
                devices: {},
                themes: { darkMode: dark },
                config: { time_zone: "UTC" },
                locale: { language: "en" },
                callWS: async <T>() => ({}) as T,
                callApi: async <T>() => [] as T,
                callService: async <T>(
                  domain: string,
                  service: string,
                  data?: object,
                  target?: object,
                ) => {
                  commands.push({ domain, service, data, target });
                  return {} as T;
                },
              };
              const add = (
                id: string,
                owner: string,
                state: string,
                attrs: Record<string, unknown> = {},
                role?: string,
              ) => {
                hass.states[id] = { state, attributes: attrs };
                hass.entities![id] = {
                  entity_id: id,
                  device_id: owner,
                  ...(role ? { platform: "miele", translation_key: role } : {}),
                };
                hass.devices![owner] = {
                  id: owner,
                  model:
                    owner === "fictional-dish" ? "Dishwasher" : "Fictional",
                };
              };
              add("sensor.fictional_laundry_a", "fictional-wash-a", "on", {
                run_state: "washing",
                current_course: "normal",
                water_temp: "warm",
                remote_start: "on",
              });
              add("sensor.fictional_laundry_b", "fictional-wash-b", "off", {
                run_state: "-",
                current_course: "normal",
                water_temp: "warm",
              });
              add("sensor.fictional_laundry_c", "fictional-dryer", "on", {
                run_state: "drying",
                current_course: "normal",
                dry_level: "normal",
              });
              add(
                "sensor.fictional_cleaning",
                "fictional-dish",
                "in_use",
                {},
                "status",
              );
              add(
                "sensor.fictional_stage",
                "fictional-dish",
                "main_dishwash",
                {},
                "program_phase",
              );
              add(
                "sensor.fictional_rinse",
                "fictional-dish",
                "62",
                { unit_of_measurement: "%" },
                "rinse_aid_level",
              );
              add(
                "sensor.fictional_disk",
                "fictional-dish",
                "34",
                { unit_of_measurement: "%" },
                "power_disk_level",
              );
              const climateAttrs = {
                current_temperature: 68,
                temperature: 70,
                min_temp: 50,
                max_temp: 80,
                hvac_modes: ["off", "heat"],
                supported_features: 1,
              };
              add("climate.fictional_blue", "fictional-thermo-a", "heat", {
                ...climateAttrs,
                friendly_name: "Thermostat A",
              });
              add("climate.fictional_green", "fictional-thermo-b", "heat", {
                ...climateAttrs,
                friendly_name: "Thermostat B",
              });
              const defs = [
                [
                  "washer",
                  "harborline-appliance-cycle-card",
                  { kind: "washer", device: "fictional-wash-a" },
                ],
                [
                  "dryer",
                  "harborline-appliance-cycle-card",
                  { kind: "dryer", device: "fictional-dryer" },
                ],
                [
                  "dishwasher",
                  "harborline-appliance-cycle-card",
                  { kind: "dishwasher", device: "fictional-dish" },
                ],
                [
                  "legacy-dishwasher",
                  "harborline-appliance-cycle-card",
                  {
                    kind: "dishwasher",
                    title: "Dishwasher",
                    entity: "sensor.fictional_cleaning",
                    phase_entity: "sensor.fictional_stage",
                  },
                ],
                [
                  "climate",
                  "harborline-ui-home-desktop-climate",
                  { zones: [{ device: "fictional-thermo-a" }] },
                ],
              ] as const;
              for (const [fixture, tag, config] of defs) {
                await customElements.whenDefined(tag);
                const card = document.createElement(tag) as LovelaceCard;
                card.dataset.deviceFixture = fixture;
                card.setConfig(config);
                card.hass = hass;
                mount.append(card);
              }
              Object.assign(globalThis, {
                fictionalDeviceHass: hass,
                fictionalCommands: commands,
              });
            },
            { harborline, dark },
          );
          const card = (name: string) =>
            page.locator('[data-device-fixture="' + name + '"]');
          const washer = card("washer");
          await washer
            .getByText("Washing", { exact: true })
            .first()
            .waitFor({ state: "visible" });
          await card("dryer")
            .getByText("Drying", { exact: true })
            .first()
            .waitFor({ state: "visible" });
          await card("dishwasher")
            .getByText("Cleaning", { exact: true })
            .first()
            .waitFor({ state: "visible" });
          const legacy = card("legacy-dishwasher");
          await legacy
            .getByRole("button", { name: "Open Dishwasher details" })
            .click();
          const legacySheet = legacy.getByRole("dialog");
          await legacySheet
            .getByText("Rinse aid", { exact: true })
            .waitFor({ state: "visible" });
          await legacySheet
            .getByText("62%", { exact: true })
            .waitFor({ state: "visible" });
          await legacySheet
            .getByText("PowerDisk", { exact: true })
            .waitFor({ state: "visible" });
          await legacySheet
            .getByText("34%", { exact: true })
            .waitFor({ state: "visible" });
          assert.equal(
            await legacySheet
              .getByRole("button", {
                name: /Start cycle|Pause cycle|Resume cycle/,
              })
              .count(),
            0,
          );
          await page.keyboard.press("Escape");
          await legacySheet.waitFor({ state: "hidden" });
          const open = washer.getByRole("button", {
            name: "Open Washer details",
            exact: true,
          });
          await open.click();
          const sheet = washer.getByRole("dialog");
          await sheet.waitFor({ state: "visible" });
          assert.equal(
            await sheet
              .getByRole("button", {
                name: /Start cycle|Pause cycle|Resume cycle/,
              })
              .count(),
            0,
          );
          await page.keyboard.press("Escape");
          await sheet.waitFor({ state: "hidden" });
          await washer.evaluate((el) =>
            (el as LovelaceCard).setConfig({
              kind: "washer",
              device: "fictional-wash-b",
            }),
          );
          await washer
            .getByText("Off", { exact: true })
            .first()
            .waitFor({ state: "visible" });
          await washer.evaluate((el) =>
            (el as LovelaceCard).setConfig({
              kind: "washer",
              device: "fictional-missing",
            }),
          );
          await washer
            .getByText("Unavailable", { exact: true })
            .first()
            .waitFor({ state: "visible" });
          assert.equal(await open.count(), 0);
          const climate = card("climate");
          await climate
            .getByText("Thermostat A", { exact: true })
            .waitFor({ state: "visible" });
          await climate
            .getByRole("button", { name: "Raise setpoint for Thermostat A" })
            .click();
          await climate.evaluate((el) =>
            (el as LovelaceCard).setConfig({
              zones: [{ device: "fictional-thermo-b" }],
            }),
          );
          await climate
            .getByText("Thermostat B", { exact: true })
            .waitFor({ state: "visible" });
          await climate
            .getByRole("button", { name: "Raise setpoint for Thermostat B" })
            .click();
          await climate.evaluate((el) =>
            (el as LovelaceCard).setConfig({
              zones: [
                {
                  device: "fictional-thermo-b",
                  entity: "climate.fictional_blue",
                },
              ],
            }),
          );
          await climate
            .getByText("Thermostat A", { exact: true })
            .waitFor({ state: "visible" });
          assert.equal(
            await climate
              .getByRole("button", { name: /Raise setpoint/ })
              .count(),
            0,
          );
          const commands = await page.evaluate(
            () =>
              (globalThis as unknown as { fictionalCommands: object[] })
                .fictionalCommands,
          );
          assert.deepEqual(commands, [
            {
              domain: "climate",
              service: "set_temperature",
              data: { temperature: 71 },
              target: { entity_id: "climate.fictional_blue" },
            },
            {
              domain: "climate",
              service: "set_temperature",
              data: { temperature: 71 },
              target: { entity_id: "climate.fictional_green" },
            },
          ]);
          assert.deepEqual(errors, [], name);
          console.log(
            "PASS appliance/thermostat device rebind and mock-only controls",
            name,
          );
        } finally {
          await page.close();
        }
      }
    }
  }
}
