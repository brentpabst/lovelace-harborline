import assert from "node:assert/strict";
import { test } from "node:test";
import type { DeviceRole } from "../src/device-entities.mts";
import type { HomeAssistant } from "../src/types.js";

const {
  describeDeviceRoles,
  deviceEntityCandidates,
  deviceForEntity,
  discoverDeviceRoles,
  resolveDeviceRoles,
} = (await import(
  new URL("../dist/device-entities.mjs", import.meta.url).href
)) as typeof import("../src/device-entities.mts");

const id = (number: number) => "sensor.harborline_example_revision_" + number;
const [anchor, a, b, duplicate, unrelated] = [1, 2, 3, 4, 5].map(id);
const roles = {
  average: {
    domains: ["sensor"],
    deviceClasses: ["wind_speed"],
    units: ["mph"],
    match: ({ entry }) => entry?.translation_key === "wind_avg",
  },
} satisfies Record<string, DeviceRole>;
const wind = (name: string, state = "10") => ({
  state,
  attributes: {
    device_class: "wind_speed",
    unit_of_measurement: "mph",
    friendly_name: name,
  },
});
const registry = (
  entity_id: string,
  device_id: string,
  translation_key?: string,
) => ({
  entity_id,
  device_id,
  translation_key,
});
const fixture = (): HomeAssistant => ({
  states: {
    [anchor]: {
      state: "0",
      attributes: { device_class: "precipitation_intensity" },
    },
    [a]: wind("Renamed studio wind"),
    [b]: wind("Renamed garden wind"),
    [unrelated]: wind("Other owner"),
  },
  entities: {
    [anchor]: registry(anchor, "a"),
    [a]: registry(a, "a", "wind_avg"),
    [b]: registry(b, "b", "wind_avg"),
    [unrelated]: registry(unrelated, "elsewhere", "wind_avg"),
  },
  devices: { a: { id: "a" }, b: { id: "b" } },
  callWS: async () => {
    throw Error("Never request an admin registry or service");
  },
});

test("device IDs and integration metadata identify readings after renaming and switching", () => {
  const hass = fixture();
  assert.equal(deviceForEntity(hass, anchor), "a");
  assert.deepEqual(resolveDeviceRoles(hass, { device: "a", roles }), {
    average: a,
  });
  assert.deepEqual(resolveDeviceRoles(hass, { device: "b", roles }), {
    average: b,
  });
  assert.deepEqual(resolveDeviceRoles(hass, { legacyAnchor: anchor, roles }), {
    average: a,
  });
  assert.deepEqual(resolveDeviceRoles(hass, { roles }), {});
  assert.deepEqual(describeDeviceRoles(hass, { device: "a", roles }), [
    "average: Renamed studio wind (from device)",
  ]);
});

test("ambiguity includes qualified offline sensors, and hidden/missing readings do not qualify", () => {
  const hass = fixture();
  hass.states[duplicate] = wind("Same measurement", "unavailable");
  hass.entities![duplicate] = registry(duplicate, "a", "wind_avg");
  assert.deepEqual(deviceEntityCandidates(hass, "a", roles.average), [
    a,
    duplicate,
  ]);
  assert.equal(
    discoverDeviceRoles(hass, { device: "a", roles }).average.status,
    "ambiguous",
  );
  delete hass.entities![duplicate];
  hass.states[a] = wind("Renamed studio wind", "unavailable");
  assert.equal(
    discoverDeviceRoles(hass, { device: "a", roles }).average.status,
    "unavailable",
  );
  delete hass.states[a];
  assert.equal(
    discoverDeviceRoles(hass, { device: "a", roles }).average.status,
    "missing",
  );
  hass.entities![b] = { ...hass.entities![b]!, hidden: true };
  assert.deepEqual(resolveDeviceRoles(hass, { device: "b", roles }), {});
});

test("manual mappings remain authored and invalid overrides cannot silently choose other targets", () => {
  const hass = fixture();
  const overrides = Object.freeze({ average: a });
  delete hass.states[a];
  assert.deepEqual(
    resolveDeviceRoles(hass, { device: "b", roles, overrides }),
    { average: a },
  );
  assert.deepEqual(
    resolveDeviceRoles(hass, {
      device: "b",
      roles,
      overrides: { average: "" },
    }),
    { average: b },
  );
  assert.equal(
    discoverDeviceRoles(hass, {
      device: "b",
      roles,
      overrides: { average: "button.harborline_example_unsafe" },
    }).average.status,
    "invalid-override",
  );
  assert.deepEqual(overrides, { average: a });
});

test("registry unavailable preserves an exact compatible legacy anchor but never guesses its siblings", () => {
  const hass = fixture();
  delete hass.entities;
  const withRain = {
    ...roles,
    rain: { domains: ["sensor"], deviceClasses: ["precipitation_intensity"] },
  };
  assert.deepEqual(
    resolveDeviceRoles(hass, { legacyAnchor: anchor, roles: withRain }),
    { rain: anchor },
  );
  assert.equal(
    discoverDeviceRoles(hass, {
      device: "a",
      legacyAnchor: anchor,
      roles: withRain,
    }).rain.status,
    "registry-unavailable",
  );
  const disabled = fixture();
  disabled.devices!.a!.disabled_by = "user";
  assert.deepEqual(
    resolveDeviceRoles(disabled, { device: "a", roles: withRain }),
    {},
  );
});
