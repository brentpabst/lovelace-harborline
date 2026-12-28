import assert from "node:assert/strict";
import { test } from "node:test";
const { compassBearing } = await import(
  new URL("../dist/localization/weather-labels.mjs", import.meta.url).href
);
import {
  moonReading,
  moonSilhouette,
  moonLocal,
} from "../src/features/moon-reading.mts";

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
test("after USNO Dec 24 2026 full phase the moon is waning gibbous, not full", () => {
  assert.equal(
    moonReading(new Date("2026-12-25T06:57:00Z"))?.name,
    "Waning gibbous",
  );
});

test("next phase instants agree with USNO public Dec/Jan ephemeris within 10 minutes", () => {
  const moon = moonReading(new Date("2026-12-25T06:57:00Z"))!;
  assert(Math.abs(moon.nextNew - Date.parse("2027-01-07T20:24:00Z")) < 600000);
  assert(Math.abs(moon.nextFull - Date.parse("2027-01-22T12:17:00Z")) < 600000);
  assert.equal(
    moonReading(new Date("2026-12-24T01:28:00Z"))?.name,
    "Full moon",
  );
  assert.equal(
    moonReading(new Date("2026-12-23T01:00:00Z"))?.name,
    "Waxing gibbous",
  );
});
test("local altitude and rise/set are finite and ordered; missing coordinates and polar non-events are unavailable", () => {
  const date = new Date("2026-12-25T06:57:00Z");
  for (const [lat, lon] of [
    [undefined, 0],
    [0, undefined],
    [91, 0],
    [0, 181],
    [NaN, 0],
    [0, "0"],
  ]) {
    assert.equal(moonLocal(date, lat, lon), undefined);
  }
  const local = moonLocal(date, 45, 0)!;
  assert(local.above && local.altitude > 0);
  assert(
    local.rise &&
      local.set &&
      local.set > date.getTime() &&
      local.rise > local.set,
  );
  const polar = moonLocal(date, 89, 0)!;
  assert(polar.above);
  assert.equal(polar.rise, undefined);
  assert.equal(polar.set, undefined);
});

test("approximate horizon events agree with USNO Berlin public fixture within 15 minutes", () => {
  // USNO 2026-12-24 (UTC+1): moonset 09:08, moonrise 16:03.
  const local = moonLocal(new Date("2026-12-24T00:00:00Z"), 52.52, 13.405)!;
  assert(local.set && local.rise);
  assert(Math.abs(local.set - Date.parse("2026-12-24T08:08:00Z")) < 15 * 60000);
  assert(
    Math.abs(local.rise - Date.parse("2026-12-24T15:03:00Z")) < 15 * 60000,
  );
});

test("moon progress uses the contiguous above-horizon interval, including overnight", () => {
  const start = new Date("2026-12-24T00:00:00Z");
  const active = moonLocal(start, 52.52, 13.405)!;
  assert(active.window);
  assert(active.window.rise < start.getTime());
  assert(active.window.set > start.getTime());
  assert.equal(active.window.set, active.set);
  assert(active.window.progress > 0 && active.window.progress < 100);
  assert.equal(active.window.phase, "active");
  const before = moonLocal(new Date("2026-12-24T12:00:00Z"), 52.52, 13.405)!;
  assert(before.window);
  assert.equal(before.window.rise, before.rise);
  assert.equal(before.window.set, before.set);
  assert.equal(before.window.phase, "before");
  assert.equal(before.window.progress, 0);
  assert(before.window.set > before.window.rise);
  assert(before.window.totalMinutes > 0);
  assert.equal(moonLocal(start, 89, 0)?.window, undefined);
  assert.equal(moonLocal(start, -89, 0)?.window, undefined);
});

test("lunar azimuth is clockwise from north; rise and set have east and west bearings", () => {
  const date = new Date("2026-12-24T00:00:00Z");
  const local = moonLocal(date, 52.52, 13.405)!;
  assert(local.rise && local.set);
  const rising = moonLocal(new Date(local.rise), 52.52, 13.405)!;
  const setting = moonLocal(new Date(local.set), 52.52, 13.405)!;
  assert(
    rising.azimuth !== undefined && rising.azimuth > 0 && rising.azimuth < 90,
  );
  assert(
    setting.azimuth !== undefined &&
      setting.azimuth > 270 &&
      setting.azimuth < 360,
  );
  for (const [lat, lon] of [
    [0, 0],
    [45, 0],
    [-45, 0],
    [0, 180],
    [89, 0],
  ]) {
    const reading = moonLocal(date, lat, lon)!;
    assert(
      reading.azimuth !== undefined &&
        reading.azimuth >= 0 &&
        reading.azimuth < 360,
    );
  }
  const later = moonLocal(new Date(date.valueOf() + 30_000), 52.52, 13.405)!;
  assert.notEqual(later.azimuth, local.azimuth);
  assert.notEqual(later.altitude, local.altitude);
});

test("clockwise compass labels normalize north wraparound and translate", () => {
  for (const [degrees, expected] of [
    [0, "N"],
    [90, "E"],
    [180, "S"],
    [270, "W"],
    [359.99, "N"],
    [360, "N"],
    [-90, "W"],
  ] as const) {
    assert.equal(compassBearing("en", degrees), expected);
  }
  assert.equal(compassBearing("cs", 90), "V");
  assert.equal(compassBearing("cs", 270), "Z");
  assert.equal(compassBearing("en", NaN), "");
});
