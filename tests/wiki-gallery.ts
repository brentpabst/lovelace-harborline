/** Optional documentation capture: render the real suite on loopback, never a real HA instance. */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import type { Browser } from "playwright";
import type { HomeAssistant, LovelaceCard, EntityState } from "../src/types.js";
import { wikiCards, wikiImageKey } from "../scripts/wiki-catalog.ts";

export async function captureWikiGallery(
  browser: Browser,
  origin: URL,
  directory: string,
) {
  assert.equal(
    origin.hostname,
    "127.0.0.1",
    "Wiki gallery only accepts the local fixture server",
  );
  await mkdir(directory, { recursive: true });
  for (const card of wikiCards)
    for (const example of card.examples)
      for (const dark of [false, true]) {
        const compact =
          example.config.compact === true ||
          card.tag.endsWith("-assist") ||
          card.tag.endsWith("-team-tracker") ||
          (card.tag.endsWith("hockey-feature") &&
            example.config.presentation === "pill") ||
          card.tag.endsWith("-alert-banner");
        const width = compact ? 390 : 1366;
        const page = await browser.newPage({
          viewport: { width, height: 950 },
          colorScheme: dark ? "dark" : "light",
          hasTouch: compact,
        });
        await page.clock.setFixedTime(new Date("2026-01-12T15:00:00Z"));
        const errors: string[] = [];
        const missing: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        page.on("response", (response) => {
          if (response.status() >= 400) missing.push(response.url());
        });
        await page.route("**/*", (route) =>
          new URL(route.request().url()).origin === origin.origin
            ? route.continue()
            : route.abort(),
        );
        await page.goto(new URL("/ordinary-dashboard/wiki", origin).href);
        await page.evaluate(
          async ({ tag, config, dark, compact }) => {
            const main = document.querySelector("main")!;
            // The same semantic palette tokens used by the portable gallery. No logos or real camera streams.
            document.body.style.margin = "0";
            document.body.style.background = dark ? "#142135" : "#f5f2ea";
            main.style.cssText =
              "max-width:" +
              (compact ? "374" : "760") +
              "px;margin:16px auto;border:0;";
            for (const [key, value] of Object.entries({
              "--harborline-radius-card": "22px",
              "--harborline-radius-hero": "24px",
              "--ha-card-border-radius": "22px",
              "--ha-card-background": dark ? "#1b283a" : "#fffdfa",
              "--primary-text-color": dark ? "#f5f3ee" : "#17263a",
              "--secondary-text-color": dark ? "#bfcee0" : "#4b5c74",
              "--primary-color": dark ? "#b9d3f9" : "#203a60",
              "--harborline-drawer-surface": dark ? "#142135" : "#f6f8fc",
              "--harborline-drawer-raised": dark ? "#1a2a40" : "#e8eff7",
              "--harborline-drawer-ink": dark ? "#eff4fb" : "#132740",
              "--harborline-drawer-muted": dark ? "#b6c3d3" : "#485f79",
            }))
              main.style.setProperty(key, value);
            const now = new Date(),
              stamp = now.toISOString();
            const times = (by: number) =>
              new Date(now.getTime() + by * 60000).toISOString();
            const id = (domain: string, name: string) =>
              domain + ".harborline_example_" + name;
            const states: Record<string, EntityState> = {};
            const state = (
              domain: string,
              name: string,
              value: string,
              attributes: Record<string, unknown> = {},
            ) => {
              const entity_id = id(domain, name);
              states[entity_id] = {
                entity_id,
                state: value,
                attributes,
                last_changed: stamp,
                last_updated: stamp,
              };
            };
            state("weather", "forecast", "partlycloudy", {
              friendly_name: "Demo forecast",
              temperature: 18,
              temperature_unit: "°C",
              humidity: 63,
              pressure: 1015,
              wind_speed: 12,
              wind_speed_unit: "km/h",
              wind_bearing: 240,
            });
            state("sun", "daylight", "above_horizon", {
              next_rising: times(1000),
              next_setting: times(250),
            });
            for (const [name, value, unit] of [
              ["station_temperature", 18.4, "°C"],
              ["wind_speed", 12.8, "km/h"],
              ["wind_gust", 21.2, "km/h"],
              ["wind_direction", 240, "°"],
              ["wind_cardinal", "WSW", ""],
              ["humidity", 63, "%"],
              ["dew_point", 10.5, "°C"],
              ["pressure", 1015, "hPa"],
              ["uv_index", 3.2, ""],
              ["solar", 420, "W/m²"],
              ["light", 48000, "lx"],
              ["cloud_base", 830, "m"],
              ["rain_rate", 0, "mm/h"],
              ["rain_today", 2.4, "mm"],
              ["rain_yesterday", 1.8, "mm"],
              ["station_battery", 91, "%"],
              ["lightning_hour", 0, ""],
              ["lightning_3h", 0, ""],
              ["lightning_distance", 15, "km"],
              ["lightning_time", times(-180), ""],
            ])
              state("sensor", String(name), String(value), {
                unit_of_measurement: unit,
              });
            state("sensor", "alert_feed", "1", {
              Alerts: [
                {
                  ID: "fictional-alert",
                  Event: "Demo Wind Advisory",
                  Status: "Actual",
                  Urgency: "Expected",
                  Severity: "Moderate",
                  Ends: times(180),
                  Headline: "Fictional example only",
                  Description: "This is simulated demonstration data.",
                },
              ],
            });
            state("binary_sensor", "lightning", "off");
            state("calendar", "events", "off", {
              friendly_name: "Demo calendar",
            });
            state("climate", "studio", "heat", {
              friendly_name: "Demo thermostat",
              current_temperature: 19.2,
              temperature: 20.5,
              min_temp: 5,
              max_temp: 35,
              target_temp_step: 0.5,
              hvac_modes: ["off", "heat", "cool"],
              supported_features: 1,
            });
            state("climate", "upper", "heat", {
              friendly_name: "Demo upper thermostat",
              current_temperature: 20.4,
              temperature: 21,
              min_temp: 5,
              max_temp: 35,
              target_temp_step: 0.5,
              hvac_modes: ["off", "heat", "cool"],
              supported_features: 1,
            });
            state("climate", "garage", "off", {
              friendly_name: "Demo garage thermostat",
              current_temperature: 16.4,
              temperature: 17,
              min_temp: 5,
              max_temp: 35,
              target_temp_step: 0.5,
              hvac_modes: ["off", "heat", "cool"],
              supported_features: 1,
            });
            state("alarm_control_panel", "panel", "disarmed", {
              friendly_name: "Demo alarm",
              supported_features: 0,
              code_arm_required: false,
              code_format: null,
            });
            state("lock", "entry", "locked", { friendly_name: "Demo lock" });
            state("binary_sensor", "contact", "off", {
              friendly_name: "Demo entry",
              device_class: "door",
            });
            state("binary_sensor", "window", "on", {
              friendly_name: "Demo window",
              device_class: "window",
            });
            state("binary_sensor", "motion", "off", { device_class: "motion" });
            state("event", "detection", stamp, { event_type: "motion" });
            state("camera", "optional", "unavailable", {
              friendly_name: "Unavailable demo camera",
            });
            state("sensor", "scoreboard", "IN", {
              team_name: "Demo Owls",
              opponent_name: "Demo Foxes",
              team_abbr: "OWL",
              opponent_abbr: "FOX",
              team_score: 3,
              opponent_score: 2,
              team_homeaway: "home",
              date: times(-65),
              clock: "04:32",
              quarter: 3,
              venue: "Demo arena",
              team_colors: ["#2d5074", "#f5e7bb"],
              opponent_colors: ["#8d4731", "#f4c7af"],
            });
            for (const kind of ["washer", "dryer", "dishwasher"]) {
              const phase =
                kind === "washer"
                  ? "washing"
                  : kind === "dryer"
                    ? "drying"
                    : "main wash";
              state("sensor", kind, kind === "dishwasher" ? "in_use" : "on", {
                friendly_name: "Demo " + kind,
                run_state: phase,
                current_course: "Normal",
                start_time: times(-20),
                end_time: times(25),
                remain_time: "00:25:00",
                initial_time: "00:45:00",
                water_temp: "Warm",
                spin_speed: "Medium",
                dry_level: "Normal",
              });
              state("sensor", kind + "_phase", phase);
              state("sensor", kind + "_program", "Normal");
            }
            state("sensor", "dishwasher_start", times(-20));
            state("sensor", "dishwasher_end", times(25));
            state("sensor", "dishwasher_remaining", "25", {
              unit_of_measurement: "min",
            });
            state("sensor", "rinse_aid", "71", { unit_of_measurement: "%" });
            state("sensor", "powerdisk", "42", { unit_of_measurement: "%" });
            const generateForecast = (period: string) =>
              Array.from({ length: period === "hourly" ? 12 : 7 }, (_, i) => ({
                datetime: times((i + 1) * (period === "hourly" ? 60 : 1440)),
                temperature: 18 + i / 2,
                templow: 12 + i / 3,
                condition: i % 3 ? "partlycloudy" : "sunny",
                precipitation_probability: 10 + i * 3,
              }));
            const historyRows = (entity: string) =>
              Array.from({ length: 10 }, (_, i) => ({
                entity_id: entity,
                state: entity.startsWith("binary_sensor.")
                  ? i % 2
                    ? "on"
                    : "off"
                  : String(10 + i / 2 + (i % 3)),
                last_changed: times(-90 + i * 10),
                last_updated: times(-90 + i * 10),
              }));
            const hass: HomeAssistant = {
              states,
              themes: { darkMode: dark },
              config: { time_zone: "UTC", unit_system: { temperature: "°C" } },
              locale: { language: "en" },
              user: { name: "Demo" },
              callApi: async <T>(
                method: string,
                path: string,
                params?: object,
              ) => {
                if (method === "GET" && path.startsWith("calendars/")) {
                  const date = (delta: number) =>
                    new Date(now.getTime() + delta * 86400000)
                      .toISOString()
                      .slice(0, 10);
                  return [
                    {
                      summary: "Demo meeting",
                      start: { date: date(0) },
                      end: { date: date(1) },
                    },
                    {
                      summary: "Fictional appointment",
                      start: { date: date(1) },
                      end: { date: date(2) },
                    },
                  ] as T;
                }
                if (path.startsWith("services/weather/get_forecasts"))
                  return {
                    service_response: {
                      [id("weather", "forecast")]: {
                        forecast: generateForecast(
                          String(
                            (params as { type?: string })?.type ?? "daily",
                          ),
                        ),
                      },
                    },
                  } as T;
                if (path.startsWith("history/period/")) {
                  const csv =
                    new URL(path, "http://localhost").searchParams.get(
                      "filter_entity_id",
                    ) ?? "";
                  return csv.split(",").filter(Boolean).map(historyRows) as T;
                }
                return [] as T;
              },
              callWS: async <T>(message: Record<string, unknown>) => {
                if (message.type === "history/history_during_period") {
                  const ids = Array.isArray(message.entity_ids)
                    ? message.entity_ids
                    : message.entity_id
                      ? [message.entity_id]
                      : [];
                  return Object.fromEntries(
                    ids.map((entity) => [
                      entity,
                      historyRows(String(entity)).map((row) => ({
                        s: row.state,
                        lc: row.last_changed,
                        lu: row.last_updated,
                      })),
                    ]),
                  ) as T;
                }
                return {} as T;
              },
              callService: async () => {
                throw Error("Wiki fixture attempted a service call");
              },
            };
            await customElements.whenDefined(tag);
            const card = document.createElement(tag) as LovelaceCard;
            card.setConfig({ ...config });
            card.hass = hass;
            main.append(card);
          },
          { tag: card.tag, config: example.config, dark, compact },
        );
        await page.waitForFunction(() => {
          const host = document.querySelector("main > *");
          function ready(root: Element | ShadowRoot): boolean {
            return (
              [...root.querySelectorAll("link[rel=stylesheet]")].every((link) =>
                Boolean((link as HTMLLinkElement).sheet),
              ) &&
              [...root.querySelectorAll("*")].every(
                (node) => !node.shadowRoot || ready(node.shadowRoot),
              )
            );
          }
          return host?.shadowRoot?.children.length && ready(host.shadowRoot);
        });
        const surface = page.locator("main > *").first();
        await surface.waitFor({ state: "visible" });
        const size = await surface.boundingBox();
        assert(
          size && size.width > 0 && size.height > 0,
          card.tag + " blank wiki fixture",
        );
        const image = resolve(
          directory,
          wikiImageKey(card.tag, example.label) +
            "-" +
            (dark ? "dark" : "light") +
            ".png",
        );
        await surface.screenshot({ path: image, animations: "disabled" });
        assert.deepEqual(errors, [], card.tag + " Wiki runtime errors");
        assert.deepEqual(missing, [], card.tag + " Wiki missing assets");
        await page.close();
        console.log(
          "PASS Wiki screenshot",
          card.tag,
          example.label,
          dark ? "dark" : "light",
        );
      }
}
