import assert from "node:assert/strict";
import { test } from "node:test";
const { readOutdoorAqi } = await import(
  new URL("../dist/features/outdoor-air-quality.mjs", import.meta.url).href
);
const now = Date.parse("2026-12-24T20:00:00Z");
const observed = "2026-12-24T19:00:00Z";
const config = {
  aqi_entity: "sensor.demo_outdoor_aqi",
  aqi_standard: "us",
  pm25_entity: "sensor.demo_pm",
};
const state = (
  value: string,
  attributes: object = {},
  platform = "airnow",
) => ({
  state: value,
  attributes: {
    device_class: "aqi",
    time: observed,
    attribution: "Data provided by AirNow",
    ...attributes,
  },
  platform,
});
const read = (
  sensor: ReturnType<typeof state> | undefined,
  extra = {},
  cfg: typeof config & { reporting_station_entity?: string } = config,
) =>
  readOutdoorAqi(
    cfg,
    {
      states: {
        [config.aqi_entity]: sensor,
        [config.pm25_entity]: state("7.5", {
          device_class: "pm25",
          unit_of_measurement: "µg/m³",
        }),
        ...extra,
      },
      entities: { [config.aqi_entity]: { platform: sensor?.platform } },
    },
    now,
  );
test("US AQI boundaries, genuine zero, valid observation and explicit pollutant units", () => {
  for (const [value, label, level] of [
    [0, "Good", 0],
    [50, "Good", 0],
    [51, "Moderate", 1],
    [100, "Moderate", 1],
    [101, "Unhealthy for Sensitive Groups", 2],
    [151, "Unhealthy", 3],
    [201, "Very Unhealthy", 4],
    [301, "Hazardous", 5],
    [500, "Hazardous", 5],
  ]) {
    const reading = read(state(String(value)));
    assert.equal(reading.value, value);
    assert.equal(reading.category, label);
    assert.equal(reading.level, level);
  }
  const reading = read(state("42"));
  assert.equal(reading.observedAt, Date.parse(observed));
  assert.equal(reading.pollutants[0].value, 7.5);
  assert.equal(reading.pollutants[0].unit, "µg/m³");
});
test("invalid, stale, future, missing, unverified or indoor values never imply Good or zero", () => {
  for (const sensor of [
    undefined,
    state("unavailable"),
    state("unknown"),
    state(""),
    state("-1"),
    state("501"),
    state("12.5"),
    state("20", { time: "2026-12-24T16:00:00Z" }),
    state("20", { time: "2026-12-25T00:00:00Z" }),
    state("20", { time: undefined }),
    state("20", {}, "ecobee"),
    state("20", { device_class: "pm25" }),
  ]) {
    const reading = read(sensor);
    assert.equal(reading.value, null);
    assert.equal(reading.category, null);
  }
  assert.equal(
    read(state("20"), {}, { ...config, aqi_standard: "unknown" }).value,
    null,
  );
  assert.equal(
    read(state("20"), {
      [config.pm25_entity]: state("8", {
        device_class: "pm25",
        unit_of_measurement: "%",
      }),
    }).pollutants.length,
    0,
  );
});

test("optional reporting-station entity supplies regional metadata without replacing observation time", () => {
  const station = "sensor.demo_reporting_station";
  const reading = read(
    state("26"),
    {
      [station]: state("Example County"),
    },
    { ...config, reporting_station_entity: station },
  );
  assert.equal(reading.reportingStation, "Example County");
  assert.equal(reading.observedAt, Date.parse(observed));
  assert.equal(
    read(
      state("26"),
      {
        [station]: state("unavailable"),
      },
      { ...config, reporting_station_entity: station },
    ).reportingStation,
    null,
  );
});
