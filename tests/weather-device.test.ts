import assert from "node:assert/strict";
import { test } from "node:test";
import type { HomeAssistant } from "../src/types.js";

const built = (file: string) =>
  new URL("../dist/" + file, import.meta.url).href;
const { stationBindings } = await import(
  built("features/weather-device-roles.mjs")
);
const first = "fixture-weather-a";
const second = "fixture-weather-b";
const statusDevice = "fixture-weather-status";
const forecast = "weather.harborline_example_forecast";
const id = (key: string, domain = "sensor") =>
  domain + ".harborline_example_" + key;

function fixture() {
  const hass: HomeAssistant = {
    devices: {
      [first]: { id: first, name: "Example station" },
      [second]: { id: second, name: "Second station" },
      [statusDevice]: { id: statusDevice, name: "Example status" },
    },
    entities: {},
    states: {
      [forecast]: {
        state: "sunny",
        attributes: { temperature: 88, temperature_unit: "°F" },
      },
    },
  };
  const add = (
    entity: string,
    device: string,
    state: string,
    deviceClass?: string,
    translationKey?: string,
    friendlyName?: string,
    platform = "weatherflow_forecast",
  ) => {
    hass.entities![entity] = {
      entity_id: entity,
      device_id: device,
      platform,
      ...(translationKey ? { translation_key: translationKey } : {}),
    };
    hass.states[entity] = {
      state,
      attributes: {
        ...(deviceClass ? { device_class: deviceClass } : {}),
        ...(friendlyName ? { friendly_name: friendlyName } : {}),
      },
    };
  };
  add(id("alpha"), first, "64", "temperature", "temperature");
  add(id("beta"), first, "52", "temperature", "dew_point");
  add(id("gamma"), first, "62", "temperature", "feels_like");
  add(
    id("delta"),
    first,
    "11",
    "wind_speed",
    undefined,
    "Example station Wind Speed",
  );
  add(id("epsilon"), first, "18", "wind_speed", "wind_gust");
  add(id("zeta"), first, "2", "wind_speed", "wind_lull");
  add(id("eta"), first, "0", "precipitation_intensity");
  add(
    id("theta"),
    first,
    "3.2",
    "precipitation",
    undefined,
    "Example station Precipitation today",
  );
  add(
    id("iota"),
    first,
    "8",
    "precipitation",
    undefined,
    "Example station Precipitation yesterday",
  );
  add(
    id("kappa"),
    first,
    "18",
    "precipitation",
    undefined,
    "Example station Precipitation today Checked",
  );
  add(id("lambda"), first, "26000", "illuminance");
  add(id("mu"), second, "77", "temperature", "temperature");
  add(id("nu"), second, "0", "wind_speed", "wind_speed");
  add(id("xi"), second, "6000", "illuminance");
  add(
    id("omicron", "binary_sensor"),
    statusDevice,
    "on",
    undefined,
    "data_available",
  );
  add(
    id("untrusted"),
    first,
    "9",
    "wind_speed",
    undefined,
    "Example station Wind Speed",
    "mqtt",
  );
  add(id("camera_first", "camera"), first, "idle");
  add(id("camera_second", "camera"), second, "idle");
  return { hass, add };
}

test("Device-scoped weather roles distinguish renamed readings, periods and wind types", () => {
  const { hass } = fixture();
  const config = Object.freeze({ station_device: first });
  const fake = stationBindings(hass, config);
  for (const [role, key] of [
    ["temperature", "alpha"],
    ["dew_point", "beta"],
    ["apparent_temperature", "gamma"],
    ["wind_speed", "delta"],
    ["wind_gust", "epsilon"],
    ["wind_lull", "zeta"],
    ["precipitation_rate", "eta"],
    ["precipitation_today", "theta"],
    ["precipitation_yesterday", "iota"],
    ["illuminance", "lambda"],
  ])
    assert.equal(fake.sensors[role], id(key));
  const switched = stationBindings(hass, { station_device: second });
  assert.equal(switched.sensors.temperature, id("mu"));
  assert.equal(switched.sensors.wind_speed, id("nu"));
  assert.equal(switched.sensors.illuminance, id("xi"));
  assert.equal(switched.sensors.wind_gust, undefined);
  assert.deepEqual(config, { station_device: first });
});

test("Legacy station anchors follow the registry and explicit overrides win without any inferred IDs", () => {
  const { hass } = fixture();
  const anchor = id("eta");
  assert.equal(
    stationBindings(hass, { station_entity: anchor }).sensors.temperature,
    id("alpha"),
  );
  const noRegistry = { states: hass.states };
  const legacy = stationBindings(noRegistry, { station_entity: anchor });
  assert.equal(legacy.sensors.precipitation_rate, anchor);
  assert.equal(legacy.sensors.wind_speed, undefined);
  const explicit = stationBindings(
    noRegistry,
    {
      station_device: first,
      wind: id("delta"),
      entities: { wind_speed: id("nu") },
    },
    true,
  );
  assert.equal(explicit.sensors.wind_speed, id("delta"));
  assert.equal(explicit.sensors.temperature, undefined);
  const switched = stationBindings(hass, {
    station_device: second,
    station_entity: anchor,
    entities: { dew_point: id("beta") },
  });
  assert.equal(switched.sensors.temperature, id("mu"));
  assert.equal(switched.sensors.dew_point, id("beta"));
  assert.equal(switched.sensors.wind_gust, undefined);
  const separate = stationBindings(hass, {
    station_device: first,
    station_status_device: statusDevice,
  });
  assert.equal(separate.status.data_available, id("omicron", "binary_sensor"));
});

test("Ambiguous and unavailable readings remain absent rather than choosing another sensor", () => {
  const { hass, add } = fixture();
  add(id("another_wind"), first, "7", "wind_speed", "wind_speed");
  assert.equal(
    stationBindings(hass, { station_device: first }).sensors.wind_speed,
    undefined,
  );
  hass.states[id("alpha")] = {
    state: "unavailable",
    attributes: { device_class: "temperature" },
  };
  hass.states[id("omicron", "binary_sensor")] = {
    state: "unavailable",
    attributes: {},
  };
  const selected = stationBindings(hass, {
    station_device: first,
    station_status_device: statusDevice,
  });
  assert.equal(selected.sensors.temperature, undefined);
  assert.equal(selected.dataAvailability.status, "unavailable");
  assert.equal(selected.sensors.wind_gust, id("epsilon"));
});

test("Verified station companion roles are shared by runtime and editor; no inference from measured rainfall", () => {
  const { hass, add } = fixture();
  const link = (
    station: string,
    binary: string,
    ident: string,
    entry: string,
  ) => {
    Object.assign(hass.devices![station]!, {
      identifiers: [["weatherflow_forecast", ident]],
      config_entries: [entry],
    });
    Object.assign(hass.devices![binary]!, {
      identifiers: [["weatherflow_forecast", ident + "_binary"]],
      config_entries: [entry],
    });
  };
  const otherStatus = "fixture-other-status";
  hass.devices![otherStatus] = { id: otherStatus };
  link(first, statusDevice, "101", "entry-a");
  link(second, otherStatus, "202", "entry-b");
  const rain = id("fixture_rain", "binary_sensor");
  const otherRain = id("fixture_other_rain", "binary_sensor");
  add(rain, statusDevice, "on", undefined, "is_raining");
  add(otherRain, otherStatus, "off", undefined, "is_raining");
  assert.equal(
    stationBindings(hass, { station_device: first }).status.is_raining,
    rain,
  );
  assert.equal(
    stationBindings(hass, { station_entity: id("eta") }).status.is_raining,
    rain,
  );
  assert.equal(
    stationBindings(hass, { station_device: second }).status.is_raining,
    otherRain,
  );
  assert.equal(
    stationBindings(hass, { station_device: first }).dataAvailability.entity,
    id("omicron", "binary_sensor"),
  );
  assert.equal(
    stationBindings(hass, {
      station_device: first,
      station_status_device: otherStatus,
    }).status.is_raining,
    otherRain,
  );
  assert.equal(
    stationBindings(hass, {
      station_device: first,
      binary_entities: { is_raining: otherRain },
    }).status.is_raining,
    otherRain,
  );

  const direct = id("fixture_direct", "binary_sensor");
  add(direct, first, "off", undefined, "is_raining");
  assert.equal(
    stationBindings(hass, { station_device: first }).status.is_raining,
    direct,
  );
  hass.states[direct]!.state = "unavailable";
  assert.equal(
    stationBindings(hass, { station_device: first }).status.is_raining,
    undefined,
  );
  delete hass.entities![direct];
  add(
    id("fixture_untrusted", "binary_sensor"),
    statusDevice,
    "off",
    undefined,
    "is_raining",
    undefined,
    "mqtt",
  );
  assert.equal(
    stationBindings(hass, { station_device: first }).status.is_raining,
    rain,
  );
  add(
    id("fixture_duplicate", "binary_sensor"),
    statusDevice,
    "unavailable",
    undefined,
    "is_raining",
  );
  assert.equal(
    stationBindings(hass, { station_device: first }).status.is_raining,
    undefined,
  );
  delete hass.entities![id("fixture_duplicate", "binary_sensor")];
  hass.devices!["ambiguous_status"] = {
    ...hass.devices![statusDevice]!,
    id: "ambiguous_status",
  };
  assert.equal(
    stationBindings(hass, { station_device: first }).status.is_raining,
    undefined,
  );
  delete hass.devices!["ambiguous_status"];
  hass.devices![statusDevice]!.config_entries = ["wrong-entry"];
  assert.equal(
    stationBindings(hass, { station_device: first }).status.is_raining,
    undefined,
  );
  delete hass.devices![statusDevice]!.identifiers;
  assert.equal(
    stationBindings(hass, { station_device: first }).status.is_raining,
    undefined,
  );
});

const registry = new Map<string, CustomElementConstructor>();
Object.defineProperties(globalThis, {
  HTMLElement: { configurable: true, value: class {} },
  customElements: {
    configurable: true,
    value: {
      get: (tag: string) => registry.get(tag),
      define: (tag: string, ctor: CustomElementConstructor) =>
        registry.set(tag, ctor),
    },
  },
  window: { configurable: true, value: {} },
});
const { createCurrentWeather } = await import(
  built("features/current-weather.mjs")
);
const { registerStationCards } = await import(
  built("features/station-weather.mjs")
);
class Base {
  declare hass: HomeAssistant;
  declare cfg: Record<string, unknown>;
  entity(id: string) {
    return this.hass.states[id];
  }
  state(id: string) {
    return this.entity(id)?.state;
  }
}
const deps = {
  html: String,
  localDate: (x: Date) => x.toISOString(),
  entityId: (value: unknown, domain?: string) =>
    typeof value === "string" && (!domain || value.startsWith(domain + ".")),
  syncSectionStyles: () => {},
  clearSectionStyles: () => {},
};
const Weather = createCurrentWeather(Base, deps);
registerStationCards({ Base, Weather, ...deps });
const card = (tag: string) =>
  registry.get(tag) as unknown as {
    getConfigForm(config?: object): {
      schema: {
        name: string;
        selector?: Record<string, unknown>;
        schema?: { name: string; schema?: { name: string }[] }[];
      }[];
    };
  };

test("Weather Details type precedes device and changes exposed readings", () => {
  const trend = card("harborline-weather-details");
  for (const [presentation, included, excluded] of [
    ["wind", "wind_lull", "illuminance"],
    ["sky", "illuminance", "wind_gust"],
  ]) {
    const { schema } = trend.getConfigForm({ presentation });
    assert.equal(schema[0].name, "presentation");
    assert.equal(schema[1].name, "station_device");
    assert.ok(schema[1].selector?.device);
    const fields = schema
      .find((field) => field.name === "station_advanced")
      ?.schema?.find((field) => field.name === "entities")
      ?.schema?.map((field) => field.name);
    assert.ok(fields?.includes(included));
    assert.ok(!fields?.includes(excluded));
  }
  assert(!registry.has("harborline-ui-station-camera"));
});

test("Current Weather's chosen station does not silently fall back to unrelated weather entity readings", () => {
  const { hass } = fixture();
  const target = Object.create(Weather.prototype);
  target._hass = hass;
  // The lightweight test base does not have HarborlineCard's hass accessor.
  Object.defineProperty(target, "hass", { value: hass });
  target.cfg = { station_device: first, entity: forecast };
  assert.equal(Weather.prototype.reading.call(target, "temperature").value, 64);
  target.cfg = { station_device: "missing-device", entity: forecast };
  assert.equal(
    Weather.prototype.reading.call(target, "temperature").value,
    null,
  );
  target.cfg = { entity: forecast };
  assert.equal(Weather.prototype.reading.call(target, "temperature").value, 88);
});

test("Current Weather exposes one logical mapping for each legacy role", async () => {
  const { weatherEditorForm } = await import(
    built("features/current-weather.mjs")
  );
  const paths = (
    schema: Array<{ name: string; flatten?: boolean; schema?: typeof schema }>,
    prefix = "",
  ): string[] =>
    schema.flatMap((f) =>
      f.schema
        ? paths(f.schema, f.flatten ? prefix : prefix + f.name + ".")
        : [prefix + f.name],
    );
  const schema = weatherEditorForm().schema;
  assert.equal(schema[0].name, "entity");
  const fields = paths(schema);
  assert.ok(fields.includes("entities.temperature"));
  for (const alias of [
    "temperature",
    "rain",
    "wind",
    "lightning_time",
    "is_raining",
  ])
    assert.ok(!fields.includes(alias), alias);
  assert.ok(fields.includes("binary_entities.is_raining"));
});

test("Station editor projects effective legacy bindings without rewriting unrelated saves", async () => {
  const { stationEditorOptions } = await import(
    built("features/weather-device-roles.mjs")
  );
  const original = {
    temperature: "sensor.fixture_legacy",
    entities: {
      temperature: "sensor.fixture_shadowed",
      feels_like: "sensor.fixture_apparent",
      custom: "keep",
    },
    binary_entities: { lightning: "binary_sensor.fixture_lightning" },
    title: "Original",
  };
  const options = stationEditorOptions(
    ["temperature", "apparent_temperature"],
    ["is_lightning"],
    true,
  );
  const projected = options.project!(structuredClone(original));
  assert.equal(
    (projected.entities as Record<string, unknown>).temperature,
    original.temperature,
  );
  assert.equal(
    (projected.entities as Record<string, unknown>).apparent_temperature,
    original.entities.feels_like,
  );
  assert.equal(
    (projected.binary_entities as Record<string, unknown>).is_lightning,
    original.binary_entities.lightning,
  );
  assert.deepEqual(
    options.commit!({
      original,
      next: { ...original, title: "New" },
      projected,
      changed: { ...projected, title: "New" },
    }),
    { ...original, title: "New" },
  );
  const changed = structuredClone(projected);
  delete (changed.entities as Record<string, unknown>).temperature;
  const next = structuredClone(original);
  delete (next.entities as Record<string, unknown>).temperature;
  const committed = options.commit!({ original, next, projected, changed });
  assert.equal(committed.temperature, undefined);
  assert.equal(
    (committed.entities as Record<string, unknown>).temperature,
    undefined,
  );
  assert.equal((committed.entities as Record<string, unknown>).custom, "keep");
  assert.equal(
    (committed.entities as Record<string, unknown>).feels_like,
    original.entities.feels_like,
  );
});

test("Presentation options collapse and persist legacy compact settings only when edited", async () => {
  const { currentWeatherEditorOptions, weatherEditorForm } = await import(
    built("features/current-weather.mjs")
  );
  const options = currentWeatherEditorOptions();
  const original = {
    responsive: true,
    compact: false,
    hide_forecast: true,
    details_path: "/fixture",
  };
  const projected = options.project(original);
  assert.equal(projected.editor_presentation, "standard");
  assert.equal(projected.editor_show_forecast, false);
  const next = options.commit({
    original,
    next: { ...original, title: "Renamed" },
    projected,
    changed: { ...projected, title: "Renamed" },
  });
  assert.deepEqual(next, { ...original, title: "Renamed" });
  const changed = {
    ...projected,
    editor_presentation: "automatic",
    editor_show_forecast: true,
  };
  assert.deepEqual(
    options.commit({
      original,
      next: {
        ...original,
        editor_presentation: "automatic",
        editor_show_forecast: true,
      },
      projected,
      changed,
    }),
    { responsive: true, hide_forecast: false, details_path: "/fixture" },
  );
  const display = (config: Record<string, unknown>) =>
    weatherEditorForm([], config)
      .schema.find((field: { name: string }) => field.name === "display")
      .schema.map((field: { name: string }) => field.name);
  assert.ok(!display(original).includes("compact_max_width"));
  assert.ok(display({ responsive: true }).includes("compact_max_width"));
  assert.ok(!display({ show_details: false }).includes("details_path"));
  assert.ok(display({ show_details: false }).includes("alerts_drawer_id"));
});
