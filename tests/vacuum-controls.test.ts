import assert from "node:assert/strict";
import { test } from "node:test";
import type { HomeAssistant } from "../src/types.js";
import type { ApplianceConfig } from "../src/features/appliance-types.js";
const { vacuumControls, pressVacuumDock } = (await import(
  new URL("../dist/features/vacuum-controls.mjs", import.meta.url).href
)) as typeof import("../src/features/vacuum-controls.mjs");
const config: ApplianceConfig = {
  kind: "vacuum",
  device: "fixture",
  entity: "vacuum.fixture",
  station_entity: "sensor.fixture_station",
  vacuum_controls: {
    cleaning: true,
    empty_dustbin: "button.fixture_empty",
    wash_mop: "button.fixture_wash",
    dry_mop: "button.fixture_dry",
  },
};
function fixture() {
  const states: HomeAssistant["states"] = {
    "vacuum.fixture": {
      state: "docked",
      attributes: {
        supported_features: 29500,
        fan_speed_list: ["low", "high"],
      },
    },
    "sensor.fixture_station": { state: "idle", attributes: {} },
    "button.fixture_empty": { state: "unknown", attributes: {} },
    "button.fixture_wash": { state: "unknown", attributes: {} },
    "button.fixture_dry": { state: "unknown", attributes: {} },
  };
  const calls: unknown[] = [];
  const hass: HomeAssistant = {
    states,
    devices: { fixture: { id: "fixture" } },
    entities: Object.fromEntries(
      Object.keys(states).map((entity_id) => [
        entity_id,
        { entity_id, device_id: "fixture" },
      ]),
    ),
    callApi: async (_method, path) =>
      states[path.replace("states/", "")] as never,
    callService: async (...args) => {
      calls.push(args);
      return undefined as never;
    },
  };
  for (const [id, key] of Object.entries({
    "sensor.fixture_station": "station_state",
    "button.fixture_empty": "station_action_empty_dustbin",
    "button.fixture_wash": "station_action_wash_mop",
    "button.fixture_dry": "station_action_dry_mop",
  }))
    hass.entities![id]!.translation_key = key;
  return { hass, states, calls };
}
test("default read-only, positive native feature mask and explicit same-device station buttons", () => {
  const { hass, states } = fixture();
  assert.deepEqual(
    vacuumControls({ ...config, vacuum_controls: undefined }, hass),
    { features: [], dock: [] },
  );
  const view = vacuumControls(config, hass);
  assert.deepEqual(view.features, [
    { type: "vacuum-commands", commands: ["start_pause", "return_home"] },
    { type: "vacuum-fan-speed", fan_speeds: ["low", "high"] },
  ]);
  assert.equal(view.dock.length, 3);
  states["vacuum.fixture"]!.attributes.supported_features = 16;
  assert.deepEqual(vacuumControls(config, hass).features, [
    { type: "vacuum-commands", commands: ["return_home"] },
  ]);
  states["vacuum.fixture"]!.state = "unavailable";
  assert.deepEqual(vacuumControls(config, hass), { features: [], dock: [] });
});
test("dock requires explicit available and enabled same-device binding and docked+idle", () => {
  const { hass, states } = fixture();
  for (const state of [
    "cleaning",
    "returning",
    "unknown",
    "unavailable",
    "paused",
  ]) {
    states["vacuum.fixture"]!.state = state;
    assert.equal(vacuumControls(config, hass).dock.length, 0);
  }
  states["vacuum.fixture"]!.state = "docked";
  for (const state of [
    "washing_mop",
    "drying_mop",
    "emptying_dustbin",
    "unknown",
    "unavailable",
  ]) {
    states["sensor.fixture_station"]!.state = state;
    assert.equal(vacuumControls(config, hass).dock.length, 0);
  }
  states["sensor.fixture_station"]!.state = "idle";
  hass.entities!["button.fixture_wash"]!.device_id = "other";
  hass.entities!["button.fixture_dry"]!.disabled_by = "user";
  assert.equal(vacuumControls(config, hass).dock.length, 1);
  states["button.fixture_empty"]!.state = "unavailable";
  assert.equal(vacuumControls(config, hass).dock.length, 0);
});
test("confirmation and fresh REST state recheck fail closed without a service call", async () => {
  const { hass, states, calls } = fixture();
  const action = vacuumControls(config, hass).dock[0];
  assert(action);
  assert.equal(
    await pressVacuumDock(() => ({ config, hass }), action, false),
    false,
  );
  assert.equal(calls.length, 0);
  const stale = { ...states["sensor.fixture_station"]!, state: "washing_mop" };
  hass.callApi = async (_m, path) =>
    (path === "states/sensor.fixture_station"
      ? stale
      : states[path.replace("states/", "")]) as never;
  assert.equal(
    await pressVacuumDock(() => ({ config, hass }), action, true),
    false,
  );
  assert.equal(calls.length, 0);
  hass.callApi = async (_m, path) =>
    states[path.replace("states/", "")] as never;
  assert.equal(
    await pressVacuumDock(() => ({ config, hass }), action, true),
    true,
  );
  assert.deepEqual(calls, [
    ["button", "press", {}, { entity_id: action.entity }],
  ]);
});
