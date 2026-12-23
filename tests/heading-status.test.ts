import assert from "node:assert/strict";
import { test } from "node:test";
import type * as Status from "../src/ui/heading-status.mjs";

const { statusItems, headingStatus } = (await import(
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
