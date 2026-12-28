import assert from "node:assert/strict";
import { test } from "node:test";
const { resolveWaterConditions, waterTone } = (await import(
  new URL("../dist/ui/water-conditions.mjs", import.meta.url).href
)) as typeof import("../src/ui/water-conditions.mjs");
import type { HomeAssistant } from "../src/types.js";

const config = { temperature_entity: "sensor.example_water" };
const hass = (
  state: string,
  attributes: Record<string, unknown> = {},
): HomeAssistant => ({
  states: { [config.temperature_entity]: { state, attributes } },
  locale: { language: "en-US" },
});

test("water tint respects exact Fahrenheit boundaries with equivalent Celsius and Kelvin", () => {
  for (const [value, expected] of [
    [49, "cool"],
    [59.99, "cool"],
    [60, "moderate"],
    [72, "moderate"],
    [89.99, "moderate"],
    [90, "warm"],
  ] as const) {
    assert.equal(waterTone(value, "°F"), expected);
    assert.equal(waterTone((value - 32) / 1.8, "°C"), expected);
    assert.equal(waterTone((value - 32) / 1.8 + 273.15, "K"), expected);
  }
  assert.equal(waterTone(49, "unknown"), "neutral");
  assert.equal(waterTone(49, ""), "neutral");
});

test("reading displays actual units and one decimal, with no guessed unit", () => {
  assert.deepEqual(
    resolveWaterConditions(config, hass("49", { unit_of_measurement: "°F" })),
    {
      temperature: "49.0",
      unit: "°F",
      tone: "cool",
      presentation: "flowing",
      heating: false,
      status: "",
      estimate: "",
    },
  );
  const czech = hass("22.222", {
    unit_of_measurement: "°C",
    circulating: true,
  });
  czech.locale = { language: "cs" };
  assert.equal(resolveWaterConditions(config, czech)?.temperature, "22,2");
  assert.equal(resolveWaterConditions(config, czech)?.unit, "°C");
  const unspecified = {
    ...hass("49"),
    config: { unit_system: { temperature: "°C" } },
  };
  assert.equal(resolveWaterConditions(config, unspecified)?.unit, "");
  assert.equal(resolveWaterConditions(config, unspecified)?.tone, "neutral");
});

test("heat artwork and estimate require confirmed active heat and circulation", () => {
  const model = (circulating: unknown, heating: unknown) =>
    resolveWaterConditions(
      config,
      hass("72", {
        unit_of_measurement: "°F",
        circulating,
        heating,
        estimate: "Heating estimate: ~2h",
      }),
    );
  assert.equal(model(true, true)?.heating, true);
  assert.equal(model(true, true)?.estimate, "Heating estimate: ~2h");
  for (const [flow, heat] of [
    [true, false],
    [true, "unavailable"],
    [false, true],
    ["unavailable", true],
    [null, true],
    [true, "false"],
  ]) {
    assert.equal(model(flow, heat)?.heating, false);
    assert.equal(model(flow, heat)?.estimate, "");
  }
  const off = model(false, true)!;
  assert.equal(off.presentation, "still");
  assert.equal(off.temperature, "");
  assert.equal(off.status, "Water circulation off");
  assert.equal(model("unavailable", true)?.presentation, "unavailable");
  assert.equal(model("unavailable", true)?.temperature, "");
  assert.equal(
    resolveWaterConditions(
      config,
      hass("72", { unit_of_measurement: "°F", heating: true }),
    )?.heating,
    false,
  );
  const unknown = resolveWaterConditions(
    config,
    hass("unknown", {
      circulating: true,
      heating: true,
      unit_of_measurement: "°F",
    }),
  )!;
  assert.equal(unknown.presentation, "unavailable");
  assert.equal(unknown.temperature, "");
  assert.equal(unknown.heating, false);
});

test("explicit overrides supersede attributes and fail closed if unavailable", () => {
  const modelConfig = {
    ...config,
    circulating_entity: "switch.example_circulation",
    heating_entity: "climate.example_heater",
    status_entity: "sensor.example_status",
    estimate_entity: "sensor.example_estimate",
  };
  const fixture = hass("72", {
    unit_of_measurement: "°F",
    circulating: false,
    heating: false,
    status: "Not the selected status",
    estimate: "Not the selected estimate",
  });
  Object.assign(fixture.states, {
    "switch.example_circulation": { state: "on", attributes: {} },
    "climate.example_heater": {
      state: "heat",
      attributes: { hvac_action: "heating" },
    },
    "sensor.example_status": { state: "Ready", attributes: {} },
    "sensor.example_estimate": { state: "About an hour", attributes: {} },
  });
  const model = resolveWaterConditions(modelConfig, fixture)!;
  assert.equal(model.temperature, "72.0");
  assert.equal(model.heating, true);
  assert.equal(model.status, "Ready");
  assert.equal(model.estimate, "About an hour");
  fixture.states["climate.example_heater"]!.attributes = {};
  assert.equal(resolveWaterConditions(modelConfig, fixture)?.heating, false);
  fixture.states["switch.example_circulation"] = {
    state: "unavailable",
    attributes: {},
  };
  assert.equal(
    resolveWaterConditions(modelConfig, fixture)?.presentation,
    "unavailable",
  );
  assert.equal(resolveWaterConditions(modelConfig, fixture)?.temperature, "");
  assert.equal(
    resolveWaterConditions({ temperature_entity: "not-an-entity" }, fixture),
    null,
  );
  assert.equal(resolveWaterConditions(undefined, fixture), null);
});
