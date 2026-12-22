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
  place(card("harborline-page-heading", { title }));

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
    observations: card("harborline-weather-feature", {
      presentation: "local",
      ...weatherConfig,
    }),
    wind: card("harborline-weather-trend", {
      presentation: "wind",
      ...station,
    }),
    washer: card("harborline-appliance-cycle-card", {
      kind: "washer",
      title: "Demo washer",
      icon: "mdi:washing-machine",
      entity: eid("sensor", "washer"),
      phase_entity: eid("sensor", "washer_phase"),
      program_entity: eid("sensor", "washer_program"),
    }),
  };
  const paired = (binding: keyof typeof bindings) => [
    mobile({ $binding: binding }),
    wide({ $binding: binding }),
  ];
  const views = [
    page(
      "Home",
      section(
        place(
          card("harborline-page-heading", {
            title: "Home",
            clock: { greeting: true, sun_entity: eid("sun", "daylight") },
          }),
        ),
        mobile(
          card("harborline-ui-home-weather-alert-banner", { nws, ...station }),
        ),
        mobile(
          card("harborline-ui-home-security", {
            title: "Security",
            compact: true,
            read_only: true,
            alarm,
            groups,
          }),
          6,
        ),
        mobile(
          card("harborline-weather-feature", {
            title: "Weather",
            presentation: "glimpse",
            compact: true,
            details_path: "/lovelace-harborline/weather",
            ...weatherConfig,
          }),
          6,
        ),
        mobile(
          card("harborline-hockey-feature", {
            presentation: "pill",
            entity: eid("sensor", "scoreboard"),
          }),
          6,
        ),
        mobile(
          card("harborline-ui-home-assist", {
            pipeline_id: "preferred",
            start_listening: false,
          }),
          6,
        ),
        place(
          card("harborline-ui-home-calendar", {
            title: "Demo calendar",
            days_to_show: 2,
            entities: [eid("calendar", "events")],
            whole_card_action: true,
          }),
        ),
        wide(
          card("harborline-ui-home-desktop-climate", {
            title: "Demo climate",
            zones: [{ entity: eid("climate", "studio"), label: "Demo zone" }],
          }),
        ),
        wide(
          card("harborline-hockey-feature", {
            presentation: "card",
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
          card("harborline-page-heading", {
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
          card("harborline-ui-security-alarm-panel", {
            alarm,
            groups,
            read_only: true,
          }),
        ),
        place(
          card("harborline-ui-security-entry-points", {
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
          card("harborline-page-heading", {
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
        ...paired("observations"),
        ...paired("wind"),
        place(
          card("harborline-ui-station-forecast", {
            entity: weather,
            period: "hourly",
          }),
        ),
        place(
          card("harborline-ui-station-forecast", {
            entity: weather,
            period: "daily",
          }),
        ),
        place(card("harborline-ui-station-rain", station)),
        place(
          card("harborline-weather-trend", { presentation: "sky", ...station }),
        ),
        place(card("harborline-ui-station-history", station)),
        place(
          card("harborline-ui-station-camera", {
            title: "Optional demo station camera",
            entity: eid("camera", "optional"),
          }),
        ),
      ),
    ),
    page(
      "Appliances",
      section(
        titleOnlyHeading("Appliances"),
        ...paired("washer"),
        place(
          card("harborline-appliance-cycle-card", {
            kind: "dryer",
            title: "Demo dryer",
            icon: "mdi:tumble-dryer",
            entity: eid("sensor", "dryer"),
            phase_entity: eid("sensor", "dryer_phase"),
          }),
        ),
        place(
          card("harborline-appliance-cycle-card", {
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
