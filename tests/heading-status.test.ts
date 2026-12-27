import assert from "node:assert/strict";
import { test } from "node:test";
import type * as Status from "../src/ui/heading-status.mjs";

const { statusItems, headingStatus, headingStatusVisible } = (await import(
  new URL("../dist/ui/heading-status.mjs", import.meta.url).href
)) as typeof Status;

test("inline status and value readouts are explicit, read-only and distinguish unknown from off", () => {
  const [online, battery] = statusItems([
    {
      entity: "binary_sensor.fixture_available",
      presentation: "binary",
      label: "Station",
      on_label: "online",
      off_label: "offline",
    },
    { entity: "sensor.fixture_battery", label: "Battery" },
    { entity: "invalid" },
  ]);
  const hass = {
    states: {
      "binary_sensor.fixture_available": { state: "on", attributes: {} },
      "sensor.fixture_battery": {
        state: "0",
        attributes: { unit_of_measurement: "%" },
      },
    },
  };
  assert.equal(headingStatus(online, hass).text, "Station online");
  assert.equal(headingStatus(battery, hass).text, "Battery 0%");
  assert.equal(headingStatus(online, hass).tone, "on");
  hass.states["binary_sensor.fixture_available"].state = "off";
  assert.equal(headingStatus(online, hass).text, "Station offline");
  assert.equal(headingStatus(online, hass).tone, "off");
  hass.states["binary_sensor.fixture_available"].state = "unknown";
  assert.equal(headingStatus(online, hass).text, "Station unavailable");
  assert.equal(headingStatus(online, hass).tone, "unknown");
  assert.equal(headingStatus(battery).text, "Battery unavailable");
  assert.equal(statusItems([{ entity: "not an entity" }]).length, 0);
});

test("explicit precision and suffix preserve raw default, unit and unavailable values", () => {
  const [raw, compact, decimal, invalid, binary] = statusItems([
    { entity: "sensor.fixture_battery", label: "Battery" },
    { entity: "sensor.fixture_battery", precision: 0, suffix: "battery" },
    { entity: "sensor.fixture_battery", precision: 2, suffix: "remaining" },
    { entity: "sensor.fixture_battery", precision: -1 },
    {
      entity: "binary_sensor.fixture_station",
      presentation: "binary",
      label: "Station",
      color_state: true,
      precision: 0,
      suffix: "ignored",
    },
  ]);
  const hass = {
    states: {
      "sensor.fixture_battery": {
        state: "57.0",
        attributes: { unit_of_measurement: "%" },
      },
      "binary_sensor.fixture_station": { state: "on", attributes: {} },
    },
  };
  assert.equal(headingStatus(raw, hass).text, "Battery 57.0%");
  assert.equal(headingStatus(compact, hass).text, "57% battery");
  assert.equal(headingStatus(decimal, hass).text, "57.00% remaining");
  assert.equal(headingStatus(invalid, hass).text, "57.0%");
  assert.equal(binary.color_state, true);
  assert.equal(headingStatus(binary, hass).text, "Station on");
  hass.states["sensor.fixture_battery"].state = "57.0%";
  assert.equal(
    headingStatus(compact, hass).text,
    "57% battery",
    "Already unit-bearing value does not duplicate unit",
  );
  hass.states["sensor.fixture_battery"].state = "0";
  assert.equal(headingStatus(compact, hass).text, "0% battery");
  hass.states["sensor.fixture_battery"].state = "unknown";
  assert.deepEqual(headingStatus(compact, hass), {
    text: "battery unavailable",
    tone: "unknown",
    binary: false,
  });
  hass.states["sensor.fixture_battery"].state = "not measured";
  assert.equal(
    headingStatus(compact, hass).text,
    "not measured% battery",
    "Precision leaves nonnumeric values untouched",
  );
});

test("Czech heading states, numerics and explicit wording remain independent", () => {
  const hass = {
    locale: { language: "cs-CZ" },
    states: {
      "sensor.fixture_battery": {
        state: "57.25",
        attributes: { unit_of_measurement: "%" },
      },
      "binary_sensor.fixture_available": { state: "on", attributes: {} },
    },
  };
  const [battery, binary, custom] = statusItems([
    { entity: "sensor.fixture_battery", precision: 2, label: "Battery" },
    { entity: "binary_sensor.fixture_available", presentation: "binary" },
    {
      entity: "binary_sensor.fixture_available",
      presentation: "binary",
      on_label: "Online",
    },
  ]);
  assert.equal(headingStatus(battery, hass).text, "Battery 57,25%");
  assert.equal(headingStatus(binary, hass).text, "zapnuto");
  assert.equal(headingStatus(custom, hass).text, "Online");
  hass.states["binary_sensor.fixture_available"].state = "off";
  assert.equal(headingStatus(binary, hass).text, "vypnuto");
  hass.states["binary_sensor.fixture_available"].state = "unavailable";
  assert.equal(headingStatus(binary, hass).text, "nedostupné");
});

test("explicit binary visibility never mistakes unknown for off", () => {
  const [always, on, off, unavailable, invalid, value] = statusItems([
    ...["always", "on", "off", "unavailable", "bogus"].map((show_when) => ({
      entity: "binary_sensor.fixture_station",
      presentation: "binary",
      show_when,
    })),
    {
      entity: "binary_sensor.fixture_station",
      presentation: "value",
      show_when: "off",
    },
  ]);
  for (const [state, expected] of [
    ["on", [true, true, false, false, true, true]],
    ["off", [true, false, true, false, true, true]],
    ["unavailable", [true, false, false, true, true, true]],
    ["unknown", [true, false, false, true, true, true]],
    ["", [true, false, false, true, true, true]],
  ] as const) {
    const hass = {
      states: { "binary_sensor.fixture_station": { state, attributes: {} } },
    };
    assert.deepEqual(
      [always, on, off, unavailable, invalid, value].map((item) =>
        headingStatusVisible(item, headingStatus(item, hass).tone),
      ),
      expected,
    );
  }
});
