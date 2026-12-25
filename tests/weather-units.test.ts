import assert from "node:assert/strict";
import { test } from "node:test";

const {
  verifiedObservationSeries,
  comparableWeatherUnit,
  weatherObservationKey,
  matchingObservationUnits,
} = await import(
  new URL("../dist/features/station-weather.mjs", import.meta.url).href
);

const row = (t: number, state: string, unit?: string) => ({
  entity_id: "sensor.fixture",
  state,
  last_changed: new Date(t).toISOString(),
  ...(unit ? { attributes: { unit_of_measurement: unit } } : {}),
});

test("Recorder series only plot observations carrying the active native unit", () => {
  const rows = [
    row(0, "30", "inHg"),
    row(100, "1015", "hPa"),
    row(200, "29.9", "inHg"),
    row(300, "29.8"),
    row(400, "unavailable"),
    row(500, "29.7", "inHg"),
  ];
  const result = verifiedObservationSeries(rows, "inHg", 0, 500);
  assert.deepEqual(result.raw, [
    [0, 30],
    [100, null],
    [200, 29.9],
    [300, null],
    [400, null],
    [500, 29.7],
  ]);
  assert.equal(result.unverified, true);
  assert.deepEqual(
    verifiedObservationSeries(rows.slice(0, 1), undefined, 0, 500).raw,
    [[0, null]],
  );
  assert.equal(
    verifiedObservationSeries(
      [row(0, "1", "mm"), row(100, "2", "mm")],
      "mm",
      0,
      500,
    ).unverified,
    false,
  );
});

test("comparison does not place metric and imperial readings on one scale", () => {
  assert.equal(comparableWeatherUnit(["°C", "°C"]), "°C");
  assert.equal(comparableWeatherUnit(["mph", "mph"]), "mph");
  assert.equal(comparableWeatherUnit(["mm", "mm"]), "mm");
  for (const units of [
    ["°C", "°F"],
    ["mph", "km/h"],
    ["in", "mm"],
    ["inHg", "hPa"],
    [undefined, "mph"],
    ["", ""],
    [],
  ]) {
    assert.equal(comparableWeatherUnit(units), undefined);
  }
});

test("unit changes invalidate both pending and fetched observation scopes", () => {
  const old = { "sensor.fixture": "°F" };
  const next = { "sensor.fixture": "°C" };
  assert.notEqual(
    weatherObservationKey(24, old),
    weatherObservationKey(24, next),
  );
  assert.notEqual(
    weatherObservationKey(24, old),
    weatherObservationKey(6, old),
  );
  assert.equal(matchingObservationUnits({ units: old }, old), true);
  assert.equal(matchingObservationUnits({ units: old }, next), false);
  assert.equal(matchingObservationUnits({ units: undefined }, old), false);
});
