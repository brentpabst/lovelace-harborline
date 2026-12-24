/** Fictional registry rows for the native editor in the loopback test only.
 * The HA state machine, visual controls and Lovelace persistence stay real.
 * No external integrations, camera feed, device credentials or commands.
 */
import type { State } from "./ha-fixtures.ts";

type FixtureDevice = {
  id: string;
  name: string;
  model: string;
  manufacturer: string;
  config_entries: string[];
  connections: [];
  identifiers: Array<[string, string]>;
  labels: [];
  disabled_by: null;
  name_by_user: null;
  area_id: null;
  entry_type: null;
};

type FixtureEntity = {
  ei: string;
  di: string;
  pl: string;
  tk?: string;
  lb: [];
};

const groupDefinitions = {
  weather: ["station"],
  wind: ["wind station"],
  sky: ["sky station"],
  "weather-status": ["station status"],
  camera: ["camera"],
  alarm: ["alarm"],
  lock: ["lock"],
  contact: ["door contact"],
  window: ["window contact"],
  garage: ["garage"],
  washer: ["washer"],
  dryer: ["dryer"],
  dishwasher: ["dishwasher", "Dishwasher"],
  climate: ["thermostat"],
  vacuum: ["vacuum"],
} as const;

export type DeviceFixtureGroup = keyof typeof groupDefinitions;

const groups = Object.keys(groupDefinitions) as DeviceFixtureGroup[];
export const deviceFixtures = {} as Record<DeviceFixtureGroup, FixtureDevice[]>;
for (const [index, group] of groups.entries())
  deviceFixtures[group] = [0, 1].map((side): FixtureDevice => {
    const [title, model] = groupDefinitions[group];
    const id = (1100 + index * 10 + side).toString(16).padStart(32, "0");
    return {
      id,
      name: "Fixture division " + title + " " + (side + 1),
      model: model ?? "Synthetic",
      manufacturer: "Synthetic fixture",
      config_entries: [],
      connections: [],
      identifiers: [],
      labels: [],
      disabled_by: null,
      name_by_user: null,
      area_id: null,
      entry_type: null,
    };
  });

// Fictional WeatherFlow Forecast's distinct measurement/status devices share
// the integration-specific station identifier and config entry.
for (const side of [0, 1]) {
  const id = String(8100 + side);
  const config = ["fixture-weatherflow-" + id];
  Object.assign(deviceFixtures.weather[side], {
    identifiers: [["weatherflow_forecast", id]],
    config_entries: config,
  });
  Object.assign(deviceFixtures["weather-status"][side], {
    identifiers: [["weatherflow_forecast", id + "_binary"]],
    config_entries: config,
  });
}
export const fixtureDeviceRegistry = Object.values(deviceFixtures).flat();
export const fixtureEntityRegistry: FixtureEntity[] = [];
export const fixtureDeviceStates: Record<string, State> = {};
export const representativeEntity = {} as Record<DeviceFixtureGroup, string[]>;
let index = 1000;

for (const group of groups) {
  representativeEntity[group] = [];
  for (const [side, owner] of deviceFixtures[group].entries()) {
    const add = (
      domain: string,
      reading: string,
      attributes: Record<string, unknown> = {},
      key?: string,
      platform = "harborline_fixture",
    ) => {
      // The neutral IDs encode no role, unit, kind or relationship.
      const id = domain + ".harborline_example_registry_" + ++index;
      fixtureEntityRegistry.push({
        ei: id,
        di: owner.id,
        pl: platform,
        ...(key ? { tk: key } : {}),
        lb: [],
      });
      fixtureDeviceStates[id] = {
        state: reading,
        attributes: {
          ...attributes,
          friendly_name: owner.name + " reading " + index,
        },
      };
      representativeEntity[group][side] ??= id;
    };
    const role = (
      value: number,
      device_class: string,
      unit_of_measurement: string,
      key?: string,
    ) =>
      add(
        "sensor",
        String(value + side),
        { device_class, unit_of_measurement, state_class: "measurement" },
        key,
      );
    if (group === "weather") {
      role(66, "temperature", "°F", "temperature");
      role(60, "humidity", "%");
      role(81, "battery", "%");
      role(3, "distance", "mi", "distance_last_lightning_strike");
      add(
        "sensor",
        new Date().toISOString(),
        { device_class: "timestamp" },
        "time_of_last_lightning_strike",
      );
      role(1, "precipitation", "in", "precipitation_today");
      role(0, "precipitation_intensity", "in/h");
      add("sensor", String(2 + side), {}, "lightning_strikes_last_hour");
    }
    if (group === "weather" || group === "wind") {
      role(11, "wind_speed", "mph", "wind_speed");
      role(16, "wind_speed", "mph", "wind_gust");
    }
    if (group === "weather" || group === "sky") role(90, "illuminance", "lx");
    if (group === "weather-status")
      add(
        "binary_sensor",
        side ? "off" : "on",
        {},
        "is_raining",
        "weatherflow_forecast",
      );
    if (group === "weather" || group === "weather-status") {
      add("binary_sensor", side ? "on" : "off", {}, "is_lightning");
      add("binary_sensor", "on", {}, "data_available");
    }
    if (group === "camera") {
      add("camera", "idle", { supported_features: 0 });
      add("binary_sensor", "off", { device_class: "motion" });
      add("event", "unknown", { event_types: ["person", "vehicle", "animal"] });
    }
    if (group === "alarm")
      add("alarm_control_panel", "disarmed", { supported_features: 0 });
    if (group === "lock") add("lock", side ? "unlocked" : "locked");
    if (group === "contact" || group === "window")
      add("binary_sensor", side ? "on" : "off", {
        device_class: group === "window" ? "window" : "door",
      });
    if (group === "garage")
      add("cover", side ? "open" : "closed", {
        device_class: "garage",
        supported_features: 3,
      });
    if (group === "washer" || group === "dryer")
      add("sensor", "on", {
        run_state: group === "washer" ? "wash" : "drying",
        current_course: "Fixture cycle",
        remain_time: String(29 + side),
        ...(group === "washer"
          ? { water_temp: "Warm" }
          : { dry_level: "Normal" }),
      });
    if (group === "dishwasher") {
      add("sensor", "in_use", { device_class: "enum" }, "status", "miele");
      add(
        "sensor",
        "main_dishwash",
        { device_class: "enum" },
        "program_phase",
        "miele",
      );
      add("sensor", "normal", { device_class: "enum" }, "program_id", "miele");
    }
    if (group === "vacuum") {
      add(
        "vacuum",
        side ? "docked" : "cleaning",
        {
          fan_speed: "normal",
          fan_speed_list: ["quiet", "normal", "high"],
          supported_features: 29500,
        },
        "vacuum",
      );
      role(80, "battery", "%");
      role(17, "duration", "min", "stats_time");
      role(25, "area", "m²", "stats_area");
      add("sensor", "idle", {}, "station_state");
      for (const action of ["empty_dustbin", "wash_mop", "dry_mop"])
        add("button", "unknown", {}, "station_action_" + action);
    }
    if (group === "climate")
      add("climate", "heat", {
        supported_features: 1,
        hvac_modes: ["off", "heat"],
        current_temperature: 66 + side,
        temperature: 70 + side,
        min_temp: 60,
        max_temp: 80,
      });
  }
}
