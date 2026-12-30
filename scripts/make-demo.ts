import { calendarChild, calendarDrawer } from "./calendar-child.ts";
/** Author the self-contained fictional example without any Home Assistant export. */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { prettyJson, root, runningAsScript } from "./release-model.ts";
import type { Demo, JsonObject } from "./release-model.ts";

const eid = (domain: string, name: string) =>
  `${domain}.harborline_example_${name}`;
const card = (name: string, config: JsonObject = {}) => ({
  type: `custom:${name}`,
  ...config,
});

function place(
  value: JsonObject,
  columns: string | number = "full",
  screen?: string,
): JsonObject {
  return {
    ...value,
    grid_options: { columns, rows: "auto" },
    ...(screen
      ? { visibility: [{ condition: "screen", media_query: screen }] }
      : {}),
  };
}
const mobile = (value: JsonObject, columns: string | number = "full") =>
  place(value, columns, "(max-width: 700px)");
const wide = (value: JsonObject, columns: string | number = "full") =>
  place(value, columns, "(min-width: 701px)");
const section = (...cards: JsonObject[]): JsonObject => ({
  type: "grid",
  cards,
});
const page = (title: string, ...sections: JsonObject[]): JsonObject => ({
  title,
  path: title.toLowerCase(),
  type: "sections",
  max_columns: 3,
  sections,
});
const titleOnlyHeading = (title: string) =>
  place(card("harborline-header", { title }));

export function makeDemo(): Demo {
  // The synthetic demo has no actual device registry. Bind each fictional
  // reading explicitly rather than asking a legacy anchor to imply siblings.
  const station = {
    entities: {
      temperature: eid("sensor", "station_temperature"),
      dew_point: eid("sensor", "station_dew_point"),
      humidity: eid("sensor", "station_humidity"),
      sea_level_pressure: eid("sensor", "station_pressure"),
      wind_speed: eid("sensor", "station_wind_speed"),
      wind_gust: eid("sensor", "station_wind_gust"),
      precipitation_rate: eid("sensor", "station_precipitation_rate"),
      precipitation_today: eid("sensor", "station_precipitation_today"),
      battery: eid("sensor", "station_battery"),
    },
  };
  const weather = eid("weather", "forecast");
  const nws = eid("sensor", "alert_feed");
  const alarm = eid("alarm_control_panel", "panel");
  const contact = eid("binary_sensor", "sample_contact");
  const groups = { doors: [{ entity: contact, name: "Demo contact" }] };
  const weatherConfig = { entity: weather, nws, ...station };
  const bindings = {
    observations: card("harborline-weather", {
      show_details: false,
      show_rain_indicator: true,
      ...weatherConfig,
    }),
    wind: card("harborline-weather-details", {
      presentation: "wind",
      ...station,
    }),
    washer: card("harborline-appliances", {
      kind: "washer",
      title: "Demo washer",
      icon: "mdi:washing-machine",
      entity: eid("sensor", "washer"),
      phase_entity: eid("sensor", "washer_phase"),
      program_entity: eid("sensor", "washer_program"),
    }),
  };

  const views = [
    page(
      "Home",
      section(
        place(
          card("harborline-header", {
            title: "Home",
            clock: { greeting: true, sun_entity: eid("sun", "daylight") },
          }),
        ),
        mobile(card("harborline-weather-alerts", { nws, ...station })),
        place(
          card("harborline-security-summary", {
            title: "Security",
            responsive: true,
            read_only: true,
            alarm,
            groups,
          }),
        ),
        place(
          card("harborline-weather", {
            title: "Weather",
            responsive: true,
            details_path: "/lovelace-harborline/weather",
            ...weatherConfig,
          }),
        ),
        mobile(
          card("harborline-card", {
            variant: "pill",
            title: "Assist",
            details: "Open Home Assistant Assist",
            icon: "mdi:microphone",
            tap_action: {
              action: "assist",
              pipeline_id: "preferred",
              start_listening: false,
            },
          }),
          6,
        ),
        place(
          card("harborline-card", {
            variant: "accent",
            title: "Demo calendar",
            details: "Family calendar",
            whole_card_action: true,
            unavailable_text: "Calendar Card Pro unavailable",
            card: calendarChild({ entities: [eid("calendar", "events")] }),
            drawer: calendarDrawer(
              { entities: [eid("calendar", "events")] },
              "demo-calendar",
              "Demo calendar",
              "Calendar Card Pro unavailable",
            ),
          }),
        ),
        wide(
          card("harborline-climate", {
            title: "Demo climate",
            zones: [{ entity: eid("climate", "studio"), label: "Demo zone" }],
          }),
        ),
        place(
          card("harborline-tv", {
            title: "Demo television",
            entity: eid("media_player", "living"),
          }),
        ),
        place(
          card("harborline-team-scoreboard", {
            presentation: "auto",
            title: "Demo game",
            entity: eid("sensor", "scoreboard"),
          }),
        ),
      ),
    ),
    page(
      "Security",
      section(
        place(
          card("harborline-header", {
            title: "Security",
            slots: {
              actions: card("harborline-security-timeline", {
                sources: [
                  { entity: contact, role: "door", label: "Demo contact" },
                ],
              }),
            },
          }),
        ),
        place(
          card("harborline-security-alarm", {
            alarm,
            groups,
            read_only: true,
          }),
        ),
        place(
          card("harborline-security-entry", {
            groups,
            read_only: true,
          }),
        ),
        place(
          card("harborline-security-cameras", {
            title: "Optional demo camera",
            cameras: [eid("camera", "optional")],
          }),
        ),
      ),
    ),
    page(
      "Weather",
      section(
        place(
          card("harborline-header", {
            title: "Weather",
            sections_style: "even-gutters",
            slots: {
              status: {
                type: "tile",
                name: "Station battery",
                entity: eid("sensor", "station_battery"),
                tap_action: { action: "more-info" },
                icon_tap_action: { action: "more-info" },
              },
            },
          }),
        ),
        place({ $binding: "observations" }),
        place({ $binding: "wind" }),
        place(
          card("harborline-weather-forecast", {
            entity: weather,
            period: "hourly",
          }),
        ),
        place(
          card("harborline-weather-forecast", {
            entity: weather,
            period: "daily",
          }),
        ),
        place(card("harborline-weather-rain", station)),
        place(
          card("harborline-weather-details", {
            presentation: "sky",
            ...station,
          }),
        ),
        place(
          card("harborline-air-quality", {
            aqi_standard: "us",
            aqi_entity: eid("sensor", "outdoor_aqi"),
            pm25_entity: eid("sensor", "outdoor_pm25"),
            pm10_entity: eid("sensor", "outdoor_pm10"),
            ozone_entity: eid("sensor", "outdoor_ozone"),
          }),
        ),
        place(card("harborline-moon", {})),
        place(card("harborline-weather-history", station)),
        place(
          card("harborline-card", {
            title: "Optional demo station camera",
            content_inset: "full-bleed",
            card: {
              type: "picture-entity",
              entity: eid("camera", "optional"),
              camera_view: "live",
              show_name: false,
              show_state: false,
            },
          }),
        ),
      ),
    ),
    page(
      "Appliances",
      section(
        titleOnlyHeading("Appliances"),
        place({ $binding: "washer" }),
        place(
          card("harborline-appliances", {
            kind: "dryer",
            title: "Demo dryer",
            icon: "mdi:tumble-dryer",
            entity: eid("sensor", "dryer"),
            phase_entity: eid("sensor", "dryer_phase"),
          }),
        ),
        place(
          card("harborline-appliances", {
            kind: "dishwasher",
            title: "Demo dishwasher",
            icon: "mdi:dishwasher",
            entity: eid("sensor", "dishwasher"),
            phase_entity: eid("sensor", "dishwasher_phase"),
            supplies: {
              rinse_aid: eid("sensor", "rinse_aid"),
              powerdisk: eid("sensor", "powerdisk"),
            },
          }),
        ),
        {
          type: "history-graph",
          title: "Demo temperature history",
          entities: [eid("sensor", "cold_storage_temperature")],
          hours_to_show: 12,
        },
      ),
    ),
  ];
  return { bindings, dashboard: { title: "Harborline demonstration", views } };
}

if (runningAsScript(import.meta.url)) {
  writeFileSync(
    resolve(root, "dashboards", "harborline.example.json"),
    prettyJson(makeDemo()),
  );
}
