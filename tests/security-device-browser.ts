import assert from "node:assert/strict";
import type { Browser } from "playwright";
import type { HomeAssistant, LovelaceCard } from "../src/types.js";

/** Render device-first security cards from the shipped package without hardware. */
export async function verifySecurityDeviceFixtures(
  browser: Browser,
  origin: URL,
) {
  for (const width of [390, 800, 1366]) {
    for (const dark of [false, true]) {
      for (const harborline of [false, true]) {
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
            new URL("/ordinary-dashboard/security-device-fixtures", origin)
              .href,
          );
          await page.evaluate(
            async ({ dark, harborline }) => {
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
              const requests: string[][] = [];
              const commands: object[] = [];
              const hass: HomeAssistant = {
                states: {},
                devices: {},
                entities: {},
                themes: { darkMode: dark },
                config: { time_zone: "UTC" },
                locale: { language: "en" },
                callWS: async <T>(message: Record<string, unknown>) => {
                  if (
                    message.type === "history/history_during_period" &&
                    Array.isArray(message.entity_ids)
                  )
                    requests.push(message.entity_ids);
                  return {} as T;
                },
                callService: async <T>(domain: string, service: string) => {
                  commands.push({ domain, service });
                  return {} as T;
                },
              };
              const add = (
                entity: string,
                device: string,
                state: string,
                attrs: Record<string, unknown>,
              ) => {
                hass.states[entity] = { state, attributes: attrs };
                hass.entities![entity] = {
                  entity_id: entity,
                  device_id: device,
                };
                hass.devices![device] = { id: device, name: device };
              };
              const pin = {
                code_format: "number",
                code_arm_required: true,
                supported_features: 3,
              };
              add(
                "alarm_control_panel.harborline_example_one",
                "panel-a",
                "disarmed",
                pin,
              );
              add(
                "alarm_control_panel.harborline_example_two",
                "panel-b",
                "armed_away",
                pin,
              );
              add("lock.harborline_example_first", "entry-a", "unlocked", {
                friendly_name: "Fictional entry A",
              });
              add("lock.harborline_example_second", "entry-b", "locked", {
                friendly_name: "Fictional entry B",
              });
              add("binary_sensor.harborline_example_contact", "door-a", "on", {
                device_class: "door",
                friendly_name: "Fictional contact",
              });
              add("camera.harborline_example_first", "camera-a", "idle", {
                friendly_name: "Fictional camera A",
              });
              add("camera.harborline_example_second", "camera-b", "idle", {
                friendly_name: "Fictional camera B",
              });
              const timeline = {
                type: "custom:harborline-security-timeline",
                sources: [{ device: "entry-a", role: "lock" }],
              };
              const summary = {
                type: "custom:harborline-security-summary",
                title: "Security",
                compact: false,
                responsive: false,
                alarm: "alarm_control_panel.harborline_example_one",
                groups: {
                  locks: [{ entity: "lock.harborline_example_first" }],
                  doors: [
                    {
                      entity: "binary_sensor.harborline_example_contact",
                      lock: "lock.harborline_example_first",
                    },
                  ],
                },
              };
              add("sensor.harborline_example_pill", "pill-a", "1 to check", {
                tone: "danger",
              });
              const defs = [
                [
                  "generic-pill",
                  "harborline-card",
                  {
                    variant: "pill",
                    title: "Security",
                    icon: "mdi:shield-home-outline",
                    pill_entity: "sensor.harborline_example_pill",
                    whole_card_action: true,
                    wide_card: summary,
                    drawer: {
                      id: "fixture-security-quick-summary",
                      title: "Security details",
                      subtitle: "Entry points",
                      trigger_label: "Open security details",
                      icon: "mdi:shield-home-outline",
                      card: summary,
                    },
                  },
                ],
                [
                  "alarm",
                  "harborline-security-alarm",
                  { alarm_device: "panel-a" },
                ],
                [
                  "summary",
                  "harborline-security-summary",
                  {
                    alarm_device: "panel-a",
                    groups: { doors: [{ device: "door-a" }] },
                  },
                ],
                [
                  "entry",
                  "harborline-security-entry",
                  { groups: { locks: [{ device: "entry-a" }] } },
                ],
                [
                  "camera",
                  "harborline-security-cameras",
                  { cameras: [{ device: "camera-a" }] },
                ],
                ["timeline", "harborline-security-timeline", timeline],
                [
                  "heading",
                  "harborline-header",
                  { title: "Fictional Security", slots: { actions: timeline } },
                ],
              ] as const;
              for (const [fixture, tag, config] of defs) {
                await customElements.whenDefined(tag);
                const card = document.createElement(tag) as LovelaceCard;
                card.dataset.securityDeviceFixture = fixture;
                if (fixture === "generic-pill") card.style.width = "156.5px";
                card.setConfig(config);
                card.hass = hass;
                mount.append(card);
              }
              Object.assign(globalThis, {
                securityFixtureHass: hass,
                securityFixtureRequests: requests,
                securityFixtureCommands: commands,
              });
            },
            { dark, harborline },
          );
          const card = (name: string) =>
            page.locator('[data-security-device-fixture="' + name + '"]');
          await card("alarm")
            .getByText("Disarmed", { exact: true })
            .first()
            .waitFor();
          assert(
            await card("alarm")
              .getByRole("button", { name: "Keypad", exact: true })
              .isDisabled(),
          );
          await card("alarm").evaluate((el) =>
            (el as LovelaceCard).setConfig({ alarm_device: "panel-b" }),
          );
          await card("alarm")
            .getByText("Armed away", { exact: true })
            .first()
            .waitFor();
          await card("summary")
            .getByText("Fictional contact", { exact: true })
            .first()
            .waitFor();
          await card("entry")
            .getByText("Fictional entry A", { exact: true })
            .first()
            .waitFor();
          assert.equal(
            await card("entry")
              .getByRole("button", { name: /^Lock Fictional/ })
              .count(),
            0,
          );
          await card("camera")
            .getByText("Fictional camera A", { exact: true })
            .first()
            .waitFor();
          await card("camera").evaluate((el) =>
            (el as LovelaceCard).setConfig({
              cameras: [{ device: "camera-b" }],
            }),
          );
          await card("camera")
            .getByText("Fictional camera B", { exact: true })
            .first()
            .waitFor();
          assert.equal(
            await card("camera")
              .getByText("Fictional camera A", { exact: true })
              .count(),
            0,
          );
          await page.waitForFunction(() => {
            const requests = (
              globalThis as typeof globalThis & {
                securityFixtureRequests: string[][];
              }
            ).securityFixtureRequests;
            return requests.some((ids) =>
              ids.includes("lock.harborline_example_first"),
            );
          });
          await card("timeline").evaluate((el) =>
            (el as LovelaceCard).setConfig({
              sources: [{ role: "lock", device: "entry-b" }],
            }),
          );
          await page.waitForFunction(() => {
            const requests = (
              globalThis as typeof globalThis & {
                securityFixtureRequests: string[][];
              }
            ).securityFixtureRequests;
            return requests.some((ids) =>
              ids.includes("lock.harborline_example_second"),
            );
          });
          await card("camera").evaluate((el) =>
            (el as LovelaceCard).setConfig({
              cameras: [{ device: "missing-camera" }],
            }),
          );
          await card("camera")
            .getByText("Camera unavailable", { exact: true })
            .waitFor();
          const activity = card("heading").getByRole("button", {
            name: "Open security activity",
          });
          await activity.click();
          await card("heading").getByRole("dialog").waitFor();
          await page.keyboard.press("Escape");
          await card("heading")
            .getByRole("dialog")
            .waitFor({ state: "hidden" });
          assert.equal(
            await activity.evaluate(
              (el) => el === (el.getRootNode() as ShadowRoot).activeElement,
            ),
            true,
          );
          assert.deepEqual(
            await page.evaluate(
              () =>
                (
                  globalThis as typeof globalThis & {
                    securityFixtureCommands: object[];
                  }
                ).securityFixtureCommands,
            ),
            [],
          );
          // A generic entity-driven pill must embed the same configured
          // canonical full security summary without substituting static text.
          const generic = card("generic-pill");
          const openDetails = generic.getByRole("button", {
            name: "Open security details",
            exact: true,
          });
          await generic.getByText("1 to check", { exact: true }).waitFor();
          assert.equal(
            await generic
              .locator(".card-header__subtitle")
              .getAttribute("data-pill-tone"),
            "danger",
          );
          await generic.evaluate((el) => {
            const hass = (
              globalThis as typeof globalThis & {
                securityFixtureHass: HomeAssistant;
              }
            ).securityFixtureHass;
            hass.states["binary_sensor.harborline_example_contact"]!.state =
              "off";
            (el as LovelaceCard).hass = hass;
          });
          await openDetails.click();
          const configured = generic.locator(
            "dialog#harborline-configured-drawer",
          );
          const nested = configured.locator("harborline-security-summary");
          await configured.waitFor({ state: "visible" });
          await nested.waitFor({ state: "visible", timeout: 8000 });
          await nested
            .getByText("Fictional entry A", { exact: true })
            .waitFor();
          await nested.getByText("Disarmed", { exact: true }).first().waitFor();
          const lock = nested.getByRole("button", {
            name: "Lock Fictional entry A",
            exact: true,
          });
          await lock.click();
          const confirm = nested.getByRole("button", {
            name: "Confirm lock",
            exact: true,
          });
          await confirm.waitFor();
          await page.keyboard.press("Escape");
          await confirm.waitFor({ state: "hidden" });
          assert.equal(await configured.getAttribute("open"), "");
          assert.match(
            new URL(page.url()).hash,
            /fixture-security-quick-summary/,
          );
          await lock.click();
          await confirm.waitFor();
          // The paired contact may change while confirmation is open. The
          // existing feature guard must still prevent a real command.
          await generic.evaluate((el) => {
            const hass = (
              globalThis as typeof globalThis & {
                securityFixtureHass: HomeAssistant;
              }
            ).securityFixtureHass;
            hass.states["binary_sensor.harborline_example_contact"]!.state =
              "on";
            (el as LovelaceCard).hass = hass;
          });
          await confirm.waitFor({ state: "hidden" });
          await nested
            .getByText("Fictional contact", { exact: true })
            .waitFor();
          await page.keyboard.press("Escape");
          await configured
            .getByRole("button", { name: "Close details" })
            .click();
          await configured.waitFor({ state: "hidden" });
          await page.waitForFunction(() => !location.hash);
          assert.equal(
            await openDetails.evaluate(
              (el) => el === (el.getRootNode() as ShadowRoot).activeElement,
            ),
            true,
          );
          assert.deepEqual(
            await page.evaluate(
              () =>
                (
                  globalThis as typeof globalThis & {
                    securityFixtureCommands: object[];
                  }
                ).securityFixtureCommands,
            ),
            [],
          );
          // Exercise actual DOM controls on all three presentations, not internal
          // submit methods. Every service is recorded in a fictional object.
          for (const [fixture, tag, compact] of [
            ["lock-home", "harborline-security-summary", false],
            ["lock-compact", "harborline-security-summary", true],
            ["lock-entry", "harborline-security-entry", false],
          ] as const) {
            await page.evaluate(
              ({ fixture, tag, compact }) => {
                const hass = (
                  globalThis as typeof globalThis & {
                    securityFixtureHass: HomeAssistant;
                  }
                ).securityFixtureHass;
                document.querySelector("main")!.replaceChildren();
                hass.states["binary_sensor.harborline_example_contact"]!.state =
                  "off";
                const element = document.createElement(tag) as LovelaceCard;
                element.dataset.securityDeviceFixture = fixture;
                element.setConfig({
                  compact,
                  groups: {
                    locks: [{ entity: "lock.harborline_example_first" }],
                    doors: [
                      {
                        entity: "binary_sensor.harborline_example_contact",
                        lock: "lock.harborline_example_first",
                      },
                    ],
                  },
                });
                element.hass = hass;
                document.querySelector("main")!.append(element);
              },
              { fixture, tag, compact },
            );
            const host = card(fixture);
            const open = async () => {
              if (compact)
                await host.locator("[data-action='security-overview']").click();
              await host
                .locator(
                  "[data-action='security-lock:lock.harborline_example_first']",
                )
                .click();
              await host
                .getByRole("button", { name: "Confirm lock", exact: true })
                .waitFor();
            };
            const count = () =>
              page.evaluate(
                () =>
                  (
                    globalThis as typeof globalThis & {
                      securityFixtureCommands: object[];
                    }
                  ).securityFixtureCommands.length,
              );
            const before = await count();
            await open();
            await page.keyboard.press("Escape");
            await host.getByRole("dialog").waitFor({ state: "hidden" });
            assert.equal(await count(), before);
            await open();
            await host
              .getByRole("button", { name: "Confirm lock", exact: true })
              .click();
            await host
              .getByText("Lock request sent.", { exact: false })
              .waitFor();
            assert.equal(await count(), before + 1);
            assert.equal(
              await host
                .getByRole("button", { name: "Confirm lock", exact: true })
                .count(),
              0,
            );
            await page.keyboard.press("Escape");
            await host.getByRole("dialog").waitFor({ state: "hidden" });
            await page.evaluate((fixture) => {
              const hass = (
                globalThis as typeof globalThis & {
                  securityFixtureHass: HomeAssistant;
                }
              ).securityFixtureHass;
              hass.states["binary_sensor.harborline_example_contact"]!.state =
                "on";
              (
                document.querySelector(
                  "[data-security-device-fixture='" + fixture + "']",
                ) as LovelaceCard
              ).hass = hass;
            }, fixture);
            if (compact)
              await host.locator("[data-action='security-overview']").click();
            await host
              .getByText("Fictional contact", { exact: true })
              .first()
              .waitFor();
            assert.equal(
              await host
                .locator(
                  "[data-action='security-lock:lock.harborline_example_first']",
                )
                .count(),
              0,
            );
            assert.equal(await count(), before + 1);
            if (compact) await page.keyboard.press("Escape");
          }
          assert.deepEqual(errors, []);
          console.log(
            "PASS device-first Security runtime",
            width,
            harborline ? "harborline" : "stock",
            dark ? "dark" : "light",
          );
        } finally {
          await page.close();
        }
      }
    }
  }
}
