import assert from "node:assert/strict";
import { test } from "node:test";
import type { HomeAssistant } from "../src/types.js";
import type {
  ApplianceConfig,
  ApplianceStates,
} from "../src/features/appliance-types.js";
Object.defineProperties(globalThis, {
  HTMLElement: { value: class {} },
  window: { value: {} },
  customElements: { value: { get: () => undefined, define: () => {} } },
});
const { resolveApplianceConfig, vacuumPresentation, sheetControls } =
  (await import(
    new URL("../dist/features/appliances.mjs", import.meta.url).href
  )) as {
    resolveApplianceConfig: (
      config: ApplianceConfig,
      hass?: HomeAssistant,
    ) => ApplianceConfig;
    vacuumPresentation: (
      config: ApplianceConfig,
      states: ApplianceStates,
      units?: Record<string, string>,
    ) => {
      status: string;
      battery?: number;
      caption: string;
      metrics: { label: string; value: string }[];
      details: { label: string; value: string }[];
      context: { label: string; value: string }[];
    };
    sheetControls: (
      config: ApplianceConfig,
      state: { mode: string },
      states: ApplianceStates,
    ) => object;
  };
function fixture() {
  const hass: HomeAssistant = {
    states: {},
    entities: {},
    devices: { fixture: { id: "fixture" }, other: { id: "other" } },
  };
  const add = (
    id: string,
    state: string,
    attributes: Record<string, unknown>,
    key?: string,
    device = "fixture",
    category?: "config" | "diagnostic",
  ) => {
    hass.states[id] = { state, attributes };
    hass.entities![id] = {
      entity_id: id,
      device_id: device,
      translation_key: key,
      entity_category: category,
    };
  };
  add(
    "vacuum.fixture_unit",
    "cleaning",
    { fan_speed: "normal", battery_level: 90 },
    "vacuum",
  );
  add("sensor.fixture_renamed", "84", {
    device_class: "battery",
    unit_of_measurement: "%",
  });
  add(
    "sensor.fixture_clock",
    "28",
    { unit_of_measurement: "min" },
    "stats_time",
  );
  add(
    "sensor.fixture_coverage",
    "36",
    { unit_of_measurement: "m²" },
    "stats_area",
  );
  add(
    "sensor.fixture_lifetime",
    "1000",
    { unit_of_measurement: "m²" },
    "total_stats_area",
  );
  add("select.fixture_map", "Demo map", {}, "active_map", "fixture", "config");
  add("binary_sensor.fixture_mop", "on", {}, "water_mop_attached");
  add("sensor.fixture_station", "idle", {}, "station_state");
  add(
    "sensor.fixture_filter",
    "72.5",
    { unit_of_measurement: "%" },
    "lifespan_filter",
  );
  add("number.fixture_water", "25", {}, "water_amount", "fixture", "config");
  add(
    "sensor.fixture_other_area",
    "99",
    { unit_of_measurement: "m²" },
    "stats_area",
    "other",
  );
  return { hass, add };
}
test("vacuum discovers unique verified current readings, never totals or other device", () => {
  const { hass, add } = fixture();
  const config = resolveApplianceConfig(
    { kind: "vacuum", device: "fixture" },
    hass,
  );
  assert.equal(config.title, "Vacuum");
  assert.equal(config.entity, "vacuum.fixture_unit");
  assert.equal(config.battery_entity, "sensor.fixture_renamed");
  assert.equal(config.area_entity, "sensor.fixture_coverage");
  assert.equal(config.map_entity, "select.fixture_map");
  assert.equal(config.water_flow_entity, "number.fixture_water");
  const v = vacuumPresentation(config, hass.states, { length: "mi" });
  assert.equal(v.status, "Cleaning");
  assert.equal(v.battery, 84);
  assert.deepEqual(v.metrics, [
    { label: "Cleaning time", value: "28 min" },
    { label: "Area cleaned", value: "388 ft²" },
  ]);
  assert.deepEqual(
    vacuumPresentation(config, hass.states, { length: "km" }).metrics,
    [
      { label: "Cleaning time", value: "28 min" },
      { label: "Area cleaned", value: "36 m²" },
    ],
  );
  assert.deepEqual(vacuumPresentation(config, hass.states).metrics, [
    { label: "Cleaning time", value: "28 min" },
    { label: "Area cleaned", value: "36 m²" },
  ]);
  assert.equal(v.caption, "Demo map · Mop attached");
  assert(v.details.some((x) => x.label === "Filter life" && x.value === "73%"));
  assert(v.details.some((x) => x.label === "Water flow" && x.value === "25"));
  add(
    "sensor.fixture_second_area",
    "unknown",
    { unit_of_measurement: "m²" },
    "stats_area",
  );
  assert.equal(
    resolveApplianceConfig({ kind: "vacuum", device: "fixture" }, hass)
      .area_entity,
    undefined,
  );
  assert.equal(
    resolveApplianceConfig(
      {
        kind: "vacuum",
        device: "fixture",
        area_entity: "sensor.fixture_coverage",
      },
      hass,
    ).area_entity,
    "sensor.fixture_coverage",
  );
});
test("vacuum unavailable/idle reports no current cycle progress, missing readings never zero", () => {
  const { hass } = fixture();
  const config = resolveApplianceConfig(
    {
      kind: "vacuum",
      device: "fixture",
      controls: { start: "button.fixture" },
    },
    hass,
  );
  assert.equal(config.controls, undefined);
  for (const state of [
    "docked",
    "charging",
    "idle",
    "error",
    "unknown",
    "unavailable",
  ]) {
    hass.states["vacuum.fixture_unit"]!.state = state;
    const v = vacuumPresentation(config, hass.states, { length: "km" });
    assert.equal(v.metrics.length, 0);
    assert.deepEqual(sheetControls(config, { mode: "idle" }, hass.states), {});
  }
  hass.states["vacuum.fixture_unit"]!.state = "unavailable";
  assert.equal(
    resolveApplianceConfig({ kind: "vacuum", device: "fixture" }, hass).entity,
    "vacuum.fixture_unit",
  );
  assert.equal(vacuumPresentation(config, hass.states).status, "Unavailable");
  hass.states["vacuum.fixture_unit"]!.state = "cleaning";
  hass.states["sensor.fixture_clock"]!.state = "unknown";
  hass.states["sensor.fixture_coverage"]!.state = "unavailable";
  hass.states["sensor.fixture_renamed"]!.state = "unknown";
  const v = vacuumPresentation(config, hass.states);
  assert.equal(v.battery, undefined);
  assert.equal(v.metrics.length, 0);
});
