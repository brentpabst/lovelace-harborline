import assert from "node:assert/strict";
import { test } from "node:test";
import { moonReading, moonSilhouette } from "../src/features/moon-reading.mts";

test("lunar illumination approximates known new, quarter and full phases", () => {
  for (const [date, name, min, max] of [
    ["2024-04-08T18:21:00Z", "New moon", 0, 2],
    ["2024-04-15T19:13:00Z", "First quarter", 45, 55],
    ["2024-04-23T23:49:00Z", "Full moon", 98, 100],
    ["2024-05-01T11:27:00Z", "Last quarter", 45, 55],
  ] as const) {
    const value = moonReading(new Date(date));
    assert(value);
    assert.equal(value.name, name);
    assert(value.percent >= min && value.percent <= max);
  }
});
test("invalid dates fail closed and waxing/waning hemisphere silhouettes mirror", () => {
  assert.equal(moonReading(new Date(NaN)), undefined);
  const moon = moonReading(new Date("2024-04-12T00:00:00Z"))!;
  assert.equal(moon.name, "Waxing crescent");
  assert.notEqual(moonSilhouette(moon, 45), moonSilhouette(moon, -45));
  assert.equal(moonSilhouette(moon, undefined), moonSilhouette(moon, 45));
});
