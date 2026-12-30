/** Optional documentation capture: render the real suite on loopback, never a real HA instance. */
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { parse } from "yaml";
import { basename, resolve } from "node:path";
import type { Browser } from "playwright";
import type { HomeAssistant, LovelaceCard, EntityState } from "../src/types.js";
import { wikiCards, wikiImageKey } from "../scripts/wiki-catalog.ts";
import { readPngDimensions } from "../scripts/png-dimensions.ts";
import { demoCalendar, demoMediaPlayerStates } from "./ha-fixtures.ts";
import {
  calendarProFixturePath,
  loadCalendarProFixture,
} from "./calendar-pro-fixture.ts";

export async function captureWikiGallery(
  browser: Browser,
  origin: URL,
  directory: string,
  native?: { storageState: string; route: string },
) {
  assert.equal(
    origin.hostname,
    "127.0.0.1",
    "Wiki gallery only accepts the local fixture server",
  );
  if (native)
    assert.equal(
      process.env.HARBORLINE_DISPOSABLE_HA,
      "1",
      "Native captures require the disposable fictional HA instance",
    );
  await mkdir(directory, { recursive: true });
  const themeRoot = process.env.HARBORLINE_WIKI_THEME_ROOT;
  assert(
    themeRoot,
    "Set HARBORLINE_WIKI_THEME_ROOT to a clean checkout of the public Harborline Theme repository",
  );
  const themeRevision = execFileSync(
    "git",
    ["-C", themeRoot, "rev-parse", "HEAD"],
    { encoding: "utf8" },
  ).trim();
  assert.match(themeRevision, /^[a-f0-9]{40,64}$/);
  assert.equal(
    execFileSync(
      "git",
      ["-C", themeRoot, "status", "--porcelain", "--untracked-files=no"],
      { encoding: "utf8" },
    ).trim(),
    "",
    "Use the exact committed Theme files",
  );
  const theme = parse(
    await readFile(resolve(themeRoot, "themes/harborline.yaml"), "utf8"),
  ).Harborline as Record<string, unknown> & {
    modes: Record<"light" | "dark", Record<string, string>>;
  };
  const fontAssets = [
    "fonts.js",
    "fonts.css",
    "Lato-Regular.ttf",
    "Lato-Bold.ttf",
    "Lato-Black.ttf",
    "LibreBaskerville-Variable.ttf",
  ];
  const fonts = new Map(
    await Promise.all(
      fontAssets.map(
        async (file) =>
          [
            file,
            await readFile(resolve(themeRoot, "assets/fonts", file)),
          ] as const,
      ),
    ),
  );
  const expectedFonts = [
    '400 20px "Harborline Libre Baskerville"',
    '700 20px "Harborline Libre Baskerville"',
    '400 20px "Harborline Lato"',
    '700 20px "Harborline Lato"',
    '900 20px "Harborline Lato"',
  ];
  if (native)
    assert.equal(
      execFileSync(
        "git",
        ["status", "--porcelain", "--untracked-files=all", "--", "src"],
        {
          encoding: "utf8",
        },
      ).trim(),
      "",
      "Native Wiki captures require exact committed runtime source",
    );
  const cardsRevision = execFileSync("git", ["rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim();
  const runtimeTree = execFileSync("git", ["rev-parse", "HEAD:src"], {
    encoding: "utf8",
  }).trim();
  const captures: object[] = [];
  const examplesFor = (card: (typeof wikiCards)[number]) =>
    card.examples.map((example) => ({
      ...example,
      scenario: example.scenario ?? "active",
    }));

  for (const card of wikiCards)
    for (const example of examplesFor(card))
      for (const dark of [false, true]) {
        const compact =
          example.config.compact === true ||
          example.config.variant === "pill" ||
          (card.tag === "harborline-team-scoreboard" &&
            ["pill", "details"].includes(
              String(example.config.presentation),
            )) ||
          card.tag === "harborline-weather-alerts";
        const width = compact ? 390 : 1366;
        const actualNativeScene =
          native &&
          (card.tag === "harborline-card" && example.label === "Native tile"
            ? "wiki-native-tile"
            : card.tag === "harborline-card" &&
                example.label === "Accent calendar" &&
                calendarProFixturePath
              ? "wiki-native-calendar"
              : card.tag === "harborline-card" &&
                  example.label === "Native camera"
                ? "wiki-native-camera"
                : card.tag === "harborline-header" &&
                    example.label === "Nested status and action"
                  ? "wiki-native-heading"
                  : null);

        const page = await browser.newPage({
          viewport: { width, height: 950 },
          colorScheme: dark ? "dark" : "light",
          hasTouch: compact,
          ...(native ? { storageState: native.storageState } : {}),
        });
        await page.clock.setFixedTime(
          new Date(
            actualNativeScene === "wiki-native-calendar"
              ? "2026-12-01T15:14:13Z"
              : "2026-01-12T15:00:00Z",
          ),
        );
        const errors: string[] = [];
        const missing: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        page.on("response", (response) => {
          if (response.status() >= 400) missing.push(response.url());
        });
        await page.route("**/*", async (route) => {
          const url = new URL(route.request().url());
          if (url.origin !== origin.origin) return route.abort();
          if (
            url.pathname === "/wiki-fixture-owl.svg" ||
            url.pathname === "/wiki-fixture-fox.svg"
          ) {
            const owl = url.pathname === "/wiki-fixture-owl.svg";
            return route.fulfill({
              contentType: "image/svg+xml",
              body:
                '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" rx="4" fill="' +
                (owl ? "#356489" : "#a95131") +
                '"/><path fill="white" d="' +
                (owl ? "M3 4h10v7L8 14l-5-3z" : "M2 3l6 3 6-3-2 10H4z") +
                '"/></svg>',
            });
          }
          if (url.pathname.startsWith("/wiki-theme/fonts/")) {
            const file = url.pathname.slice("/wiki-theme/fonts/".length);
            const body = fonts.get(file);
            if (!body) return route.fulfill({ status: 404 });
            return route.fulfill({
              body,
              contentType: file.endsWith(".js")
                ? "text/javascript"
                : file.endsWith(".css")
                  ? "text/css"
                  : "font/ttf",
            });
          }
          return route.continue();
        });
        if (native) {
          await page.goto(
            new URL(
              "/" + native.route + "/" + (actualNativeScene || "home"),
              origin,
            ).href,
          );
          await page.waitForFunction(
            (tag) =>
              Boolean(
                customElements.get(tag) &&
                customElements.get("ha-card") &&
                customElements.get("ha-icon") &&
                (
                  document.querySelector("home-assistant") as
                    (HTMLElement & { hass?: HomeAssistant }) | null
                )?.hass,
              ),
            card.tag,
            { timeout: 30_000 },
          );

          if (!actualNativeScene)
            await page.evaluate(() => {
              const app =
                document.querySelector<HTMLElement>("home-assistant")!;
              app.style.visibility = "hidden";
              app.style.opacity = "0";
              app.style.pointerEvents = "none";
              const main = document.createElement("main");
              main.id = "wiki-capture";
              main.style.visibility = "visible";
              document.body.append(main);
            });
        } else {
          await page.goto(new URL("/ordinary-dashboard/wiki", origin).href, {
            waitUntil: "domcontentloaded",
          });
          await page.waitForFunction(
            () => Boolean(customElements.get("harborline-tv")),
            undefined,
            { timeout: 120_000 },
          );
        }
        const calendarScene =
          card.tag === "harborline-card" && example.label === "Accent calendar";
        let actualCalendar = false;
        if (calendarScene && native && calendarProFixturePath) {
          await page.waitForFunction(
            () => Boolean(customElements.get("calendar-card-pro")),
            undefined,
            { timeout: 30_000 },
          );
          actualCalendar = true;
        } else if (calendarScene && !native) {
          actualCalendar = await loadCalendarProFixture(page);
        }
        await page.addScriptTag({
          url: new URL("/wiki-theme/fonts/fonts.js", origin).href,
          type: "module",
        });
        await page.waitForFunction(() => {
          const names = [...document.fonts].map((face) =>
            face.family.replace(/["']/g, ""),
          );
          return ["Harborline Libre Baskerville", "Harborline Lato"].every(
            (name) => names.includes(name),
          );
        });
        const loadedFonts = await page.evaluate(async (names) => {
          const loaded = await Promise.all(
            names.map((name) => document.fonts.load(name)),
          );
          await document.fonts.ready;
          return loaded.map((faces) =>
            faces.map((face) => ({
              family: face.family,
              weight: face.weight,
              status: face.status,
            })),
          );
        }, expectedFonts);
        assert(
          loadedFonts.every((faces) =>
            faces.some((face) => face.status === "loaded"),
          ),
          "Actual Harborline theme font faces must load before illustrations",
        );
        const palette = Object.fromEntries(
          Object.entries({
            ...theme,
            ...theme.modes[dark ? "dark" : "light"],
          }).filter(
            (entry): entry is [string, string] => typeof entry[1] === "string",
          ),
        );
        if (actualNativeScene) {
          const actual = page.locator(card.tag).first();
          await actual.waitFor({ state: "visible" });
          await actual.evaluate(
            (host, values) => {
              const el = host as HTMLElement;
              el.style.display = "block";
              el.style.maxWidth = values.maxWidth;
              el.style.marginInline = "auto";
              // Native panel backgrounds use the HA profile theme, not the
              // locally forced illustration palette. Transparent headers need
              // the corresponding canvas color in their cropped capture.
              if (el.localName === "harborline-header")
                el.style.backgroundColor = "var(--primary-background-color)";
              for (const [name, value] of Object.entries(values.palette))
                el.style.setProperty("--" + name, value);
            },
            {
              palette,
              maxWidth: card.tag === "harborline-card" ? "760px" : "1200px",
            },
          );
        } else
          await page.evaluate(
            async ({
              tag,
              config,
              dark,
              compact,
              palette,
              native,
              scenario,
              demoMediaPlayers,
            }) => {
              const main = document.querySelector<HTMLElement>(
                native ? "#wiki-capture" : "main",
              )!;
              // Exact theme values from the committed public YAML; no approximated palette.
              for (const [name, value] of Object.entries(palette)) {
                document.documentElement.style.setProperty("--" + name, value);
                main.style.setProperty("--" + name, value);
              }
              document.body.style.margin = "0";
              document.body.style.background =
                "var(--primary-background-color)";
              document.body.style.color = "var(--primary-text-color)";
              document.body.style.fontFamily = "var(--ha-font-family-body)";
              const wideHeading = tag === "harborline-header";
              main.style.cssText =
                "max-width:" +
                (config.pill_entity === "sensor.harborline_example_matchup_pill"
                  ? "156.5"
                  : compact
                    ? "374"
                    : wideHeading
                      ? "1200"
                      : "760") +
                "px;margin:16px auto;border:0;";
              if (native)
                main.style.cssText +=
                  ";position:absolute;z-index:2147483647;inset-inline:0;top:0;width:calc(100% - 32px);background:var(--primary-background-color);visibility:visible;";
              main.style.fontFamily = "var(--ha-font-family-body)";
              main.style.color = "var(--primary-text-color)";
              for (const [name, value] of Object.entries(palette))
                main.style.setProperty("--" + name, value);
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
              state("sensor", "outdoor_aqi", "42", {
                device_class: "aqi",
                time: times(-60),
                attribution: "Fixture regional AirNow",
              });
              state("sensor", "outdoor_pm25", "7.5", {
                device_class: "pm25",
                unit_of_measurement: "µg/m³",
              });
              state("sensor", "outdoor_pm10", "14", {
                device_class: "pm10",
                unit_of_measurement: "µg/m³",
              });
              state("sensor", "outdoor_ozone", "0.032", {
                device_class: "ozone",
                unit_of_measurement: "ppm",
              });
              state("sensor", "water_temperature", "72.2", {
                unit_of_measurement: "°F",
                circulating: true,
                heating: true,
                estimate: "Heating estimate: ~45 min · ETA 8:30 PM",
              });
              state("sensor", "matchup_pill", "Sat 7 PM", {
                title: "OWL @ FOX",
                logos: [
                  { url: "/wiki-fixture-owl.svg", alt: "Owl Club" },
                  { url: "/wiki-fixture-fox.svg", alt: "Fox Club" },
                ],
              });
              const wetStation =
                tag === "harborline-weather" &&
                config.show_rain_indicator === true;
              state(
                "weather",
                "forecast",
                wetStation ? "rainy" : "partlycloudy",
                {
                  friendly_name: "Demo forecast",
                  temperature: 18,
                  temperature_unit: "°C",
                  humidity: 63,
                  pressure: 1015,
                  wind_speed: 12,
                  wind_speed_unit: "km/h",
                  wind_bearing: 240,
                },
              );
              for (const [name, value] of [
                ["station_data", "on"],
                ["station_rain", wetStation ? "on" : "off"],
                ["station_freezing", "off"],
                ["station_lightning", "off"],
              ])
                state("binary_sensor", name, value);
              const skyFixture =
                tag === "harborline-weather-details" &&
                config.presentation === "sky";
              state("sun", "daylight", "above_horizon", {
                next_rising: times(skyFixture ? 960 : 1000),
                next_setting: times(skyFixture ? 120 : 250),
              });
              for (const [name, value, unit] of [
                ["station_temperature", 18.4, "°C"],
                ["wind_speed", 12.8, "km/h"],
                ["wind_gust", 21.2, "km/h"],
                ["wind_lull", 7.6, "km/h"],
                ["wind_direction", 240, "°"],
                ["wind_cardinal", "WSW", ""],
                ["humidity", 63, "%"],
                ["dew_point", 10.5, "°C"],
                ["pressure", 1015, "hPa"],
                ["uv_index", 3.2, ""],
                ["solar", 420, "W/m²"],
                ["light", 48000, "lx"],
                ["cloud_base", 830, "m"],
                ["rain_rate", wetStation ? 12.8 : 0, "mm/h"],
                ["rain_today", 2.4, "mm"],
                ["rain_yesterday", 1.8, "mm"],
                ["station_battery", 91, "%"],
                ["lightning_hour", 0, ""],
                ["lightning_3h", 0, ""],
                ["lightning_distance", 15, "km"],
                ["lightning_time", times(-180), ""],
              ])
                state("sensor", String(name), String(value), {
                  friendly_name: String(name).replaceAll("_", " "),
                  unit_of_measurement: unit,
                });
              state("sensor", "pressure_trend", "steady");
              state("sensor", "rain_intensity", wetStation ? "heavy" : "none");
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
              state("binary_sensor", "motion", "off", {
                device_class: "motion",
              });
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
                ...(tag === "harborline-team-scoreboard" &&
                config.presentation === "details"
                  ? {
                      sport: "hockey",
                      team_shots_on_target: 12,
                      opponent_shots_on_target: 10,
                      tv_network: "ESPN+",
                      last_play: "Demo shot blocked",
                      event_url: "https://www.espn.com/nhl/game/_/gameId/123",
                    }
                  : {}),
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
                if (kind !== "dishwasher")
                  state("binary_sensor", kind + "_completed", "off");
              }
              state(
                "vacuum",
                "vacuum",
                tag === "harborline-appliances" &&
                  config.kind === "vacuum" &&
                  scenario === "idle"
                  ? "docked"
                  : "cleaning",
                { fan_speed: "normal", friendly_name: "Fixture vacuum" },
              );
              state("sensor", "vacuum_battery", "84", {
                device_class: "battery",
                unit_of_measurement: "%",
              });
              state("sensor", "vacuum_duration", "28", {
                unit_of_measurement: "min",
              });
              state("sensor", "vacuum_area", "36", {
                unit_of_measurement: "m²",
              });
              state("sensor", "vacuum_station", "idle");
              state("select", "vacuum_map", "Demo map");
              state("binary_sensor", "vacuum_mop", "on");
              for (const [name, row] of Object.entries(demoMediaPlayers) as [
                string,
                { state: string; attributes: Record<string, unknown> },
              ][])
                state("media_player", name, row.state, row.attributes);
              if (
                tag === "harborline-appliances" &&
                scenario !== "active" &&
                config.kind !== "vacuum"
              ) {
                const kind = String(config.kind);
                const previous = states[id("sensor", kind)];
                if (scenario === "idle") {
                  state("sensor", kind, "off", {
                    friendly_name: "Demo " + kind,
                  });
                  state("sensor", kind + "_phase", "idle");
                  state("sensor", kind + "_program", "Normal");
                  if (kind !== "dishwasher") {
                    state("binary_sensor", kind + "_completed", "on");
                    states[
                      id("binary_sensor", kind + "_completed")
                    ].last_changed = times(-120);
                  }
                } else {
                  state("sensor", kind, "on", {
                    ...previous.attributes,
                    run_state: "Delay Set",
                    reserve_time: "07:00:00",
                    start_time: stamp,
                    end_time: times(465),
                    remain_time: "00:45:00",
                  });
                  state("sensor", kind + "_phase", "Delay Set");
                }
              }
              state("sensor", "dishwasher_start", times(-20));
              state("sensor", "dishwasher_end", times(25));
              state("sensor", "dishwasher_remaining", "25", {
                unit_of_measurement: "min",
              });
              state("sensor", "rinse_aid", "71", { unit_of_measurement: "%" });
              state("sensor", "powerdisk", "42", { unit_of_measurement: "%" });
              const generateForecast = (period: string) =>
                Array.from(
                  { length: period === "hourly" ? 12 : 7 },
                  (_, i) => ({
                    datetime: times(
                      (i + 1) * (period === "hourly" ? 60 : 1440),
                    ),
                    temperature: 18 + i / 2,
                    templow: 12 + i / 3,
                    condition: i % 3 ? "partlycloudy" : "sunny",
                    precipitation_probability: 10 + i * 3,
                  }),
                );
              const historyRows = (
                entity: string,
                start?: string,
                end?: string,
              ) => {
                const startMs = start ? Date.parse(start) : -Infinity;
                const endMs = end ? Date.parse(end) : Infinity;
                if (skyFixture && entity === id("sun", "daylight")) {
                  return [
                    {
                      entity_id: entity,
                      state: "below_horizon",
                      attributes: {
                        next_rising: times(-480),
                        next_setting: times(120),
                      },
                      last_changed: times(-510),
                      last_updated: times(-510),
                    },
                  ].filter(
                    (row) =>
                      Date.parse(row.last_updated) >= startMs &&
                      Date.parse(row.last_updated) <= endMs,
                  );
                }
                if (
                  entity === id("sensor", "dishwasher") &&
                  scenario === "idle"
                )
                  return [
                    ["in_use", -180],
                    ["program_ended", -130],
                    ["off", -120],
                  ]
                    .map(([value, minutes]) => ({
                      entity_id: entity,
                      state: String(value),
                      last_changed: times(Number(minutes)),
                      last_updated: times(Number(minutes)),
                    }))
                    .filter(
                      (row) =>
                        Date.parse(row.last_updated) >= startMs &&
                        Date.parse(row.last_updated) <= endMs,
                    );
                return Array.from({ length: 49 }, (_, i) => {
                  const reading = entity.endsWith("_wind_gust")
                    ? i === 42
                      ? 32.8
                      : 17 + 5 * Math.sin(i / 6)
                    : entity.endsWith("_wind_speed")
                      ? 10 + 3 * Math.sin(i / 8)
                      : entity.endsWith("_pressure")
                        ? 1010 + i * (5 / 48)
                        : entity.endsWith("_solar")
                          ? Math.max(0, 420 * Math.sin((i - 15) / 12))
                          : 13 + 4 * Math.sin(i / 8) + (i % 3) * 0.6;
                  return {
                    entity_id: entity,
                    state: entity.startsWith("binary_sensor.")
                      ? i % 2
                        ? "on"
                        : "off"
                      : String(Math.round(reading * 10) / 10),
                    attributes: {
                      unit_of_measurement:
                        states[entity]?.attributes?.unit_of_measurement,
                    },
                    last_changed: times(-1440 + i * 30),
                    last_updated: times(-1440 + i * 30),
                  };
                }).filter(
                  (row) =>
                    Date.parse(row.last_updated) >= startMs &&
                    Date.parse(row.last_updated) <= endMs,
                );
              };
              const deviceId = (name: string) =>
                "harborline_example_" + name + "_device";
              const devices: NonNullable<HomeAssistant["devices"]> = {};
              const entities: NonNullable<HomeAssistant["entities"]> = {};
              for (const [entity, value] of Object.entries(states)) {
                const name = entity
                  .split(".")[1]
                  .replace("harborline_example_", "");
                const domain = entity.split(".")[0];
                const owner =
                  domain === "climate"
                    ? name
                    : domain === "camera" ||
                        name === "motion" ||
                        name === "detection"
                      ? "camera"
                      : domain === "alarm_control_panel"
                        ? "alarm"
                        : domain === "lock"
                          ? "lock"
                          : name === "contact"
                            ? "entry"
                            : name === "window"
                              ? "window"
                              : domain === "binary_sensor" &&
                                  name.startsWith("station_")
                                ? "station_status"
                                : name.startsWith("vacuum")
                                  ? "vacuum"
                                  : name.startsWith("washer")
                                    ? "washer"
                                    : name.startsWith("dryer")
                                      ? "dryer"
                                      : name.startsWith("dishwasher") ||
                                          name === "rinse_aid" ||
                                          name === "powerdisk"
                                        ? "dishwasher"
                                        : domain === "sensor" &&
                                            name !== "scoreboard"
                                          ? "station"
                                          : undefined;
                if (!owner) continue;
                const device = deviceId(owner);
                devices[device] = { id: device, name: "Demo " + owner };
                entities[entity] = {
                  entity_id: entity,
                  device_id: device,
                  original_name: value.attributes.friendly_name
                    ? String(value.attributes.friendly_name)
                    : name.replaceAll("_", " "),
                };
              }
              const nativeHass = native
                ? (
                    document.querySelector("home-assistant") as
                      (HTMLElement & { hass?: HomeAssistant }) | null
                  )?.hass
                : undefined;
              const hass: HomeAssistant = {
                ...nativeHass,
                // Synthetic fixed-date forecast/history requests must not reuse
                // the live disposable dashboard's separate connection-keyed cache.
                ...{ connection: undefined },
                states,
                entities,
                devices,
                themes: { ...nativeHass?.themes, darkMode: dark },
                config: {
                  ...nativeHass?.config,
                  time_zone: "UTC",
                  unit_system: {
                    ...nativeHass?.config?.unit_system,
                    temperature: "°C",
                  },
                },
                locale: { ...nativeHass?.locale, language: "en" },
                user: { ...nativeHass?.user, name: "Demo" },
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
                    const request = new URL(path, "http://localhost");
                    const csv =
                      request.searchParams.get("filter_entity_id") ?? "";
                    const start = decodeURIComponent(
                      request.pathname.split("/").pop() ?? "",
                    );
                    const end =
                      request.searchParams.get("end_time") ?? undefined;
                    return csv
                      .split(",")
                      .filter(Boolean)
                      .map((entity) => historyRows(entity, start, end)) as T;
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
                        historyRows(
                          String(entity),
                          typeof message.start_time === "string"
                            ? message.start_time
                            : undefined,
                          typeof message.end_time === "string"
                            ? message.end_time
                            : undefined,
                        ).map((row) => ({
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
            {
              tag: card.tag,
              config: example.config,
              dark,
              compact,
              palette,
              native: Boolean(native),
              scenario: example.scenario,
              demoMediaPlayers: demoMediaPlayerStates,
            },
          );
        await page.waitForFunction(
          ({ actual, tag }) => {
            const locate = (
              root: Document | ShadowRoot,
            ): Element | undefined => {
              const direct = root.querySelector(tag);
              if (direct) return direct;
              for (const child of root.querySelectorAll("*")) {
                if (child.shadowRoot) {
                  const found = locate(child.shadowRoot);
                  if (found) return found;
                }
              }
              return undefined;
            };
            const host = actual
              ? locate(document)
              : (document.querySelector("#wiki-capture > *") ??
                document.querySelector("main > *"));
            function ready(root: Element | ShadowRoot): boolean {
              const importsDone = (sheet: CSSStyleSheet): boolean => {
                try {
                  return [...sheet.cssRules].every(
                    (rule) =>
                      !(rule instanceof CSSImportRule) ||
                      Boolean(rule.styleSheet && importsDone(rule.styleSheet)),
                  );
                } catch {
                  return false;
                }
              };
              return (
                [...root.querySelectorAll("link[rel=stylesheet]")].every(
                  (link) => {
                    const sheet = (link as HTMLLinkElement).sheet;
                    return Boolean(sheet && importsDone(sheet));
                  },
                ) &&
                [...root.querySelectorAll("*")].every(
                  (node) => !node.shadowRoot || ready(node.shadowRoot),
                )
              );
            }
            return host?.shadowRoot?.children.length && ready(host.shadowRoot);
          },
          { actual: Boolean(actualNativeScene), tag: card.tag },
        );
        await page.evaluate(async () => {
          await document.fonts.ready;
          await new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          );
        });
        const surface = page
          .locator(
            actualNativeScene
              ? card.tag
              : native
                ? "#wiki-capture > *"
                : "main > *",
          )
          .first();
        await surface.waitFor({ state: "visible" });
        if (example.label === "Paired-logo pill") {
          const logos = surface.locator(".embedded-pill-logo");
          await logos
            .last()
            .evaluate((img) => (img as HTMLImageElement).decode());
          const icon = surface.locator(".card-header__icon");
          await icon.waitFor({ state: "visible" });
          assert.equal(await icon.getAttribute("icon"), "mdi:hockey-puck");
          const paired = await surface.evaluate((host) => {
            const root = host.shadowRoot!;
            const title = root
              .querySelector(".card-header__title")!
              .getBoundingClientRect();
            const bounds = root
              .querySelector(".card-header__icon")!
              .getBoundingClientRect();
            return {
              iconBeforeTitle: Math.abs(title.left - bounds.right - 8) <= 0.5,
              pairs: [
                ...root.querySelectorAll(".embedded-pill-logo-group"),
              ].map((group) => ({
                label: group.textContent,
                visible:
                  group.getBoundingClientRect().right <= title.right + 1 &&
                  group.getBoundingClientRect().left >= title.left - 1,
                gap: getComputedStyle(group).columnGap,
                loaded:
                  (group.querySelector("img") as HTMLImageElement)
                    .naturalWidth > 0,
              })),
            };
          });
          const separator = surface.locator(".embedded-pill-logo-separator");
          assert.deepEqual(
            await separator.evaluate((element) => {
              const style = getComputedStyle(element);
              return [style.marginInlineStart, style.marginInlineEnd];
            }),
            ["4px", "4px"],
          );
          assert(paired.iconBeforeTitle);
          assert.deepEqual(paired.pairs, [
            { label: "OWL", visible: true, loaded: true, gap: "5px" },
            { label: "FOX", visible: true, loaded: true, gap: "5px" },
          ]);
        }
        if (!compact && card.tag === "harborline-weather") {
          if (example.config.show_rain_indicator === true) {
            await surface
              .getByText(/Heavy rain · 12\.80 mm\/h/)
              .waitFor({ state: "visible" });
          }
          await surface
            .getByText(/Tomorrow: sunny/i)
            .waitFor({ state: "visible" });
          await surface
            .getByRole("img", { name: "Sea-level pressure over 24 hours" })
            .waitFor({ state: "visible" });
        }
        if (
          card.tag === "harborline-weather-details" &&
          example.config.presentation === "sky"
        ) {
          const bar = surface.getByRole("progressbar", {
            name: "Daylight elapsed",
          });
          await bar.waitFor({ state: "visible" });
          assert.equal(await bar.getAttribute("aria-valuenow"), "80.00");
        }
        if (
          card.tag === "harborline-weather-history" &&
          example.label === "Pressure"
        ) {
          await surface
            .getByRole("button", { name: "Pressure", exact: true })
            .click();
          await surface
            .getByText("Rising", { exact: true })
            .waitFor({ state: "visible" });
          await surface
            .getByRole("img", { name: "Pressure · last 24 hours" })
            .waitFor({ state: "visible" });
        }
        if (card.tag === "harborline-moon") {
          await surface
            .getByText(/^[0-9]+% illuminated$/)
            .waitFor({ state: "visible" });
          await surface
            .getByText(/^Next (new|full) moon ·/)
            .waitFor({ state: "visible" });
          assert.equal(await surface.locator(".moon-disk").count(), 1);
        }
        if (card.tag === "harborline-weather-forecast")
          await surface
            .getByText(example.label === "Hourly" ? /4\s*PM/i : /Tue.*1\/13/i)
            .first()
            .waitFor({ state: "visible" });
        if (card.tag === "harborline-tv") {
          if (example.label === "Television") {
            await surface.getByText("Playing").waitFor({ state: "visible" });
            await surface
              .getByText("Fixture feature · HDMI 1")
              .waitFor({ state: "visible" });
            await surface
              .locator("select[data-tv-source]")
              .waitFor({ state: "visible" });
            await surface
              .locator('button[data-action^="transport:"]')
              .first()
              .waitFor({ state: "visible" });
            await surface
              .locator('button[data-action^="volume:"]')
              .first()
              .waitFor({ state: "visible" });
            await surface
              .locator('[data-action="tv-details"]')
              .waitFor({ state: "visible" });
          } else {
            await surface.getByText("Off", { exact: true }).waitFor({
              state: "visible",
            });
            await surface
              .getByRole("button", { name: "Turn on" })
              .waitFor({ state: "visible" });
            await surface
              .getByRole("button", { name: "Turn off" })
              .waitFor({ state: "visible" });
            assert.equal(
              await surface
                .locator('button[data-action^="transport:"]')
                .count(),
              0,
            );
          }
        }
        if (card.tag === "harborline-air-quality") {
          const gauge = surface.getByRole("img", { name: "US AQI 42, Good" });
          await gauge.waitFor({ state: "visible" });
          assert.equal(await gauge.locator("[data-aqi-level]").count(), 6);
          assert.equal(
            await gauge
              .locator('[aria-current=true][data-aqi-level="0"]')
              .count(),
            1,
          );
          const gaugeBox = await gauge.boundingBox();
          assert(
            gaugeBox && gaugeBox.height >= 24 && gaugeBox.width >= 200,
            "AQI scale spans the card rather than a compact circular gauge",
          );
          for (const label of [
            "Fine particles (PM2.5)",
            "Inhalable particles (PM10)",
            "Ozone (O₃)",
          ])
            await surface
              .getByText(label, { exact: true })
              .waitFor({ state: "visible" });
          await surface
            .getByText("Estimated concentrations", { exact: true })
            .waitFor({ state: "visible" });
        }
        if (
          native &&
          card.tag === "harborline-card" &&
          example.label === "Native camera"
        ) {
          const geometry = await surface.evaluate(async (host) => {
            const collect = (
              node: Element | ShadowRoot,
              selector: string,
            ): Element[] => [
              ...node.querySelectorAll(selector),
              ...[...node.querySelectorAll("*")].flatMap((child) =>
                child.shadowRoot ? collect(child.shadowRoot, selector) : [],
              ),
            ];
            const deadline = performance.now() + 10_000;
            const toBox = (node?: Element) => {
              const r = node?.getBoundingClientRect();
              return r
                ? { x: r.x, y: r.y, width: r.width, height: r.height }
                : undefined;
            };
            const measure = () => {
              const slot = collect(
                host.shadowRoot!,
                ".embedded-card-content",
              )[0];
              const player = collect(
                host.shadowRoot!,
                "hui-picture-entity-card",
              )[0];
              const img = collect(host.shadowRoot!, "hui-image")[0];
              const outside = toBox(slot);
              const placeholder = img?.shadowRoot?.querySelector(
                "ha-camera-placeholder",
              );
              const icon = toBox(
                placeholder?.shadowRoot?.querySelector("ha-svg-icon") ??
                  undefined,
              );
              const frame = toBox(placeholder ?? undefined);
              return {
                ok: Boolean(
                  outside &&
                  icon &&
                  frame &&
                  icon.width > 0 &&
                  icon.height > 0 &&
                  Math.abs(outside.width - frame.width) <= 4 &&
                  Math.abs(outside.height - frame.height) <= 4 &&
                  Math.abs(
                    outside.y + outside.height / 2 - (icon.y + icon.height / 2),
                  ) <= 4 &&
                  Math.abs(
                    outside.x + outside.width / 2 - (icon.x + icon.width / 2),
                  ) <= 4,
                ),
                slot: outside,
                player: toBox(player),
                image: toBox(img),
                placeholder: frame,
                icon,
              };
            };
            let result = measure();
            while (!result.ok && performance.now() < deadline) {
              await new Promise((done) => setTimeout(done, 100));
              result = measure();
            }
            return result;
          });
          if (!geometry.ok)
            await surface.screenshot({
              path: resolve(directory, "failed-native-camera-diagnostic.png"),
              animations: "disabled",
            });
          assert(
            geometry.ok,
            "Unavailable native camera glyph is not centered: " +
              JSON.stringify(geometry),
          );
        }
        if (calendarScene)
          await surface
            .getByText(
              actualCalendar
                ? actualNativeScene === "wiki-native-calendar"
                  ? demoCalendar.allDaySummary
                  : "Demo meeting"
                : String(
                    example.config.unavailable_text ??
                      "Embedded card unavailable",
                  ),
              { exact: true },
            )
            .waitFor({ state: "visible" });
        if (native && card.tag === "harborline-card") {
          if (example.label === "Native tile")
            await surface
              .locator(".embedded-card-content hui-tile-card")
              .waitFor({ state: "visible" });
          else if (example.label === "Missing optional child")
            await surface
              .getByText("Trend chart unavailable", { exact: true })
              .waitFor({ state: "visible" });
        }
        if (
          native &&
          ((card.tag === "harborline-card" &&
            example.label === "Native tile") ||
            (card.tag === "harborline-header" &&
              example.label === "Nested status and action"))
        ) {
          const expected =
            card.tag === "harborline-card" ? /66(?:[.,]0+)?\s*°F/ : /63\s*%/;
          const tile = surface.locator("hui-tile-card");
          await tile.waitFor({ state: "visible" });
          const proof = await tile.evaluate(async (host, wanted) => {
            function textOf(root: Element | ShadowRoot): string {
              if (root instanceof Element) {
                const computed = getComputedStyle(root);
                if (
                  ["STYLE", "SCRIPT"].includes(root.tagName) ||
                  computed.display === "none" ||
                  computed.visibility === "hidden"
                )
                  return "";
              }
              const own = [...root.childNodes]
                .filter((node) => node.nodeType === Node.TEXT_NODE)
                .map((node) => node.textContent ?? "")
                .join(" ");
              const children = [...root.children]
                .map((node) => textOf(node))
                .join(" ");
              const nested =
                root instanceof Element && root.shadowRoot
                  ? textOf(root.shadowRoot)
                  : "";
              return [own, children, nested].join(" ");
            }
            const stateRegex = new RegExp(wanted);
            const end = performance.now() + 10_000;
            let rendered = textOf(host).replace(/\s+/g, " ").trim();
            while (!stateRegex.test(rendered) && performance.now() < end) {
              await new Promise((done) => setTimeout(done, 100));
              rendered = textOf(host).replace(/\s+/g, " ").trim();
            }
            if (stateRegex.test(rendered)) return { ok: true, rendered };
            const config = (
              host as Element & {
                _config?: { entity?: string };
                _stateObj?: EntityState;
              }
            )._config;
            const state = (host as Element & { _stateObj?: EntityState })
              ._stateObj;
            const app = document.querySelector(
              "home-assistant",
            ) as HTMLElement & { hass?: HomeAssistant };
            return {
              ok: false,
              rendered,
              configuredEntity: config?.entity,
              tileState: state?.state,
              nativeState: config?.entity
                ? app.hass?.states[config.entity]?.state
                : undefined,
            };
          }, expected.source);
          if (!proof.ok)
            await surface.screenshot({
              path: resolve(directory, "failed-native-tile-diagnostic.png"),
              animations: "disabled",
            });
          assert(
            proof.ok,
            "Native Tile must visibly paint the synthetic state: " +
              JSON.stringify(proof),
          );
        }
        if (native)
          await surface.evaluate(async (host) => {
            // Native HA icon assets are asynchronous; ensure visible mdi icons have
            // painted before the capture rather than publishing empty placeholders.
            const deadline = performance.now() + 10_000;
            const collect = (root: Element | ShadowRoot): Element[] => [
              ...root.querySelectorAll("ha-icon[icon^='mdi:']"),
              ...[...root.querySelectorAll("*")].flatMap((node) =>
                node.shadowRoot ? collect(node.shadowRoot) : [],
              ),
            ];
            const painted = (root: Element | ShadowRoot): boolean =>
              Boolean(root.querySelector("svg path, svg use")) ||
              [...root.querySelectorAll("*")].some(
                (node) => node.shadowRoot && painted(node.shadowRoot),
              );
            const visible = (node: Element) => {
              const rect = node.getBoundingClientRect();
              return (
                rect.width > 0 &&
                rect.height > 0 &&
                getComputedStyle(node).visibility !== "hidden"
              );
            };
            let missing: Element[];
            do {
              missing = collect(host.shadowRoot ?? host).filter(
                (node) => visible(node) && !painted(node.shadowRoot ?? node),
              );
              if (!missing.length) return;
              await new Promise((done) => setTimeout(done, 100));
            } while (performance.now() < deadline);
            throw Error(
              "Unpainted native HA icons: " +
                missing.map((node) => node.getAttribute("icon")).join(", "),
            );
          });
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
        const typography = await surface.evaluate((host) => {
          const nodes: Element[] = [];
          function visit(root: Element | ShadowRoot) {
            for (const node of root.querySelectorAll("*")) {
              nodes.push(node);
              if (node.shadowRoot) visit(node.shadowRoot);
            }
          }
          if (host.shadowRoot) visit(host.shadowRoot);
          const visible = (node: Element) => {
            const rect = node.getBoundingClientRect();
            return (
              rect.width > 0 &&
              rect.height > 0 &&
              getComputedStyle(node).visibility !== "hidden"
            );
          };
          const role = (selector: string) => {
            const node = nodes.find(
              (el) => el.matches(selector) && visible(el),
            );
            if (!node) return undefined;
            const css = getComputedStyle(node);
            return {
              family: css.fontFamily,
              size: css.fontSize,
              weight: css.fontWeight,
              lineHeight: css.lineHeight,
            };
          };
          return {
            title: role("h1"),
            minute: role(".clock .minute"),
            seconds: role(".clock .seconds"),
            period: role(".clock .period"),
            date: role(".clock .date"),
            eyebrow: role(".eyebrow"),
            fontFamilies: [
              ...new Set(
                nodes
                  .filter(
                    (node) =>
                      visible(node) &&
                      node.children.length === 0 &&
                      node.textContent?.trim() &&
                      !node.closest("svg") &&
                      !["STYLE", "SCRIPT"].includes(node.tagName),
                  )
                  .map((node) => getComputedStyle(node).fontFamily),
              ),
            ].sort(),
          };
        });
        if (typography.title)
          assert.match(
            typography.title.family,
            /^"Harborline Libre Baskerville"/,
            card.tag + " title must use the actual theme display font",
          );
        for (const role of [
          typography.minute,
          typography.seconds,
          typography.period,
        ])
          if (role)
            assert.match(
              role.family,
              /^"Harborline Libre Baskerville"/,
              "Clock typography must use the loaded display font",
            );
        if (typography.date)
          assert.match(
            typography.date.family,
            /^"Harborline Lato"/,
            "Date must use the loaded UI font",
          );
        if (actualNativeScene === "wiki-native-heading") {
          const contrast = await surface.evaluate((host) => {
            const heading = host.shadowRoot!.querySelector("h1")!;
            const luminance = (color: string): number => {
              const channels = color.match(/[\d.]+/g);
              if (!channels || channels.length < 3)
                throw new Error(
                  "Expected an opaque RGB capture color: " + color,
                );
              if (channels.length === 4 && Number(channels[3]) !== 1)
                throw new Error("Expected opaque capture color: " + color);
              const [r, g, b] = channels.slice(0, 3).map((channel) => {
                const value = Number(channel) / 255;
                return value <= 0.04045
                  ? value / 12.92
                  : ((value + 0.055) / 1.055) ** 2.4;
              });
              return 0.2126 * r + 0.7152 * g + 0.0722 * b;
            };
            const foreground = getComputedStyle(heading).color;
            const background = getComputedStyle(host).backgroundColor;
            const values = [luminance(foreground), luminance(background)].sort(
              (a, b) => b - a,
            );
            return {
              foreground,
              background,
              ratio: (values[0] + 0.05) / (values[1] + 0.05),
            };
          });
          assert(
            contrast.ratio >= 4.5,
            "Native heading capture has insufficient contrast: " +
              JSON.stringify(contrast),
          );
        }
        const png = await surface.screenshot({
          path: image,
          animations: "disabled",
        });
        captures.push({
          file: basename(image),
          tag: card.tag,
          example: example.label,
          palette: dark ? "dark" : "light",
          viewport: width,
          ...readPngDimensions(png),
          hash: createHash("sha256").update(png).digest("hex"),
          typography,
          loadedFonts,
        });
        // The published Wiki remains English. Exercise selected live locale
        // changes in the real component, both palettes and narrow phone width.
        const czechProof = (
          {
            "harborline-weather":
              example.config.compact === true ? "Počasí" : "Aktuální počasí",
            "harborline-weather-rain": "Déšť a blesky",
            "harborline-weather-history": "Historie stanice",
            "harborline-air-quality": "Kvalita venkovního ovzduší",
            "harborline-moon": "Měsíc",
          } as Record<string, string>
        )[card.tag];
        if (native && !actualNativeScene && czechProof) {
          await page.setViewportSize({ width: 390, height: 950 });
          await surface.evaluate((host) => {
            const target = host as LovelaceCard;
            const hass = target.hass!;
            target.hass = {
              ...hass,
              locale: { ...hass.locale, language: "cs-CZ", time_format: "24" },
            };
          });
          await surface.getByText(czechProof, { exact: true }).first().waitFor({
            state: "visible",
          });
          if (
            card.tag === "harborline-weather" &&
            example.config.compact === true
          )
            await surface
              .getByText(/Polojasno/)
              .first()
              .waitFor({
                state: "visible",
              });
          if (card.tag === "harborline-air-quality") {
            const labelsFit = await surface
              .locator(".wx-aq-reading span")
              .evaluateAll((labels) =>
                labels.every(
                  (label) => label.scrollWidth <= label.clientWidth + 1,
                ),
              );
            assert(
              labelsFit,
              "Czech AQI pollutant labels must not clip or overlap",
            );
          }
          const bounds = await surface.boundingBox();
          assert(
            bounds && bounds.width <= 390 && bounds.height > 0,
            "Czech mobile card must render within the viewport",
          );
          const proofDirectory = resolve(directory, "../../render-proof");
          await mkdir(proofDirectory, { recursive: true });
          await surface.screenshot({
            path: resolve(proofDirectory, "czech-" + basename(image)),
            animations: "disabled",
          });
        }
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
  await writeFile(
    resolve(directory, "../illustration-manifest.json"),
    JSON.stringify(
      {
        themeRevision,
        cardsRevision,
        runtimeTree,
        captureEnvironment: native
          ? "disposable-home-assistant"
          : "loopback-component-fixture",
        fontAssets: Object.fromEntries(
          [...fonts].map(([name, bytes]) => [
            name,
            createHash("sha256").update(bytes).digest("hex"),
          ]),
        ),
        captures,
      },
      null,
      2,
    ) + "\n",
  );
}
