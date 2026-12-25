import assert from "node:assert/strict";
import { test } from "node:test";

const cards = new Map<string, CustomElementConstructor>();
Object.defineProperties(globalThis, {
  HTMLElement: { value: class {} },
  window: { value: {} },
  customElements: {
    value: {
      get: (name: string) => cards.get(name),
      define: (name: string, card: CustomElementConstructor) =>
        cards.set(name, card),
    },
  },
});
const { applianceState, vacuumPresentation, applianceCopy, sheetControls } =
  await import(
    new URL("../dist/features/appliances.mjs", import.meta.url).href
  );

test("Czech appliance display keeps integration state, device names and control values unchanged", () => {
  const states = {
    "vacuum.fixture": {
      state: "cleaning",
      attributes: { battery_level: 92, fan_speed: "Max" },
    },
    "sensor.fixture_area": {
      state: "1234",
      attributes: { unit_of_measurement: "ft²" },
    },
    "sensor.fixture_duration": {
      state: "1.5",
      attributes: { unit_of_measurement: "h" },
    },
    "select.fixture_map": { state: "Downstairs custom map" },
    "binary_sensor.fixture_mop": { state: "on" },
  };
  const v = vacuumPresentation(
    {
      kind: "vacuum",
      entity: "vacuum.fixture",
      area_entity: "sensor.fixture_area",
      cleaning_duration_entity: "sensor.fixture_duration",
      map_entity: "select.fixture_map",
      mop_entity: "binary_sensor.fixture_mop",
    },
    states,
    { area: "m²" },
    "cs-CZ",
  );
  assert.equal(v.raw, "cleaning");
  assert.equal(v.status, "Čištění");
  assert.equal(v.caption, "Downstairs custom map · Mop připojen");
  assert.deepEqual(v.metrics, [
    { label: "Cleaning time", value: "90 min" },
    { label: "Area cleaned", value: "115 m²" },
  ]);
  assert.equal(
    applianceCopy("cs-CZ", "Close appliance details"),
    "Zavřít podrobnosti spotřebiče",
  );
  assert.equal(applianceCopy("cs-CZ", "A custom title"), "A custom title");
  assert.deepEqual(
    sheetControls(
      {
        kind: "washer",
        entity: "sensor.fixture",
        controls: { start: "button.fixture" },
      },
      { mode: "idle" },
      {
        "sensor.fixture": {
          state: "on",
          attributes: { remote_start: "on", run_state: "idle" },
        },
        "button.fixture": { state: "unknown" },
      },
    ),
    { action: "Start cycle", target: "button.fixture" },
  );
  assert.equal(applianceCopy("cs-CZ", "Start cycle"), "Spustit cyklus");
});

test("HA locale clock and native units are used without assuming unitless durations", () => {
  const now = Date.parse("2026-01-01T17:30:00Z");
  const config = {
    kind: "dishwasher",
    entity: "sensor.fixture",
    remaining_entity: "sensor.duration",
    water_entity: "sensor.water",
    energy_entity: "sensor.energy",
    time_zone: "UTC",
  };
  const states = {
    "sensor.fixture": { state: "in_use", attributes: {} },
    "sensor.duration": {
      state: "1.5",
      last_changed: new Date(now).toISOString(),
      attributes: { unit_of_measurement: "h" },
    },
    "sensor.water": { state: "2.5", attributes: { unit_of_measurement: "L" } },
    "sensor.energy": {
      state: "0.75",
      attributes: { unit_of_measurement: "kWh" },
    },
  };
  const v = applianceState(config, states, now, "", NaN, {
    locale: { language: "cs-CZ", time_format: "24" },
  });
  assert.equal(v.mode, "running");
  assert.equal(v.eta, "1 h 30 min");
  assert.equal(v.finish, "19:00");
  assert.equal(
    v.runningDetails.find((f: { label: string }) => f.label === "Used").value,
    "2,5 L · 0,75 kWh",
  );
  const unitless = {
    ...states,
    "sensor.duration": { ...states["sensor.duration"], attributes: {} },
  };
  assert.equal(applianceState(config, unitless, now).eta, "");
});
