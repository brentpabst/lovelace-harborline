import assert from "node:assert/strict";
import { test } from "node:test";
const { forecastPlot } = await import(
  new URL("../dist/features/weather-forecast-plot.mjs", import.meta.url).href
);

test("hourly and daily use one finite common domain, with gaps preserved", () => {
  const plot = forecastPlot(
    [
      { temperature: 40, templow: 20 },
      { temperature: null, templow: 20 },
      { temperature: 60, templow: 30 },
    ],
    true,
  );
  assert.equal(plot[0].high, 50);
  assert.equal(plot[0].low, 75);
  assert.equal(plot[2].high, 25);
  assert.equal(plot[1].high, null);
  assert.equal(plot[0].highPath, "");
  assert.equal(plot[2].highPath, "");
  assert.equal(plot[0].bandPath, "");
  assert.equal(plot[2].bandPath, "");
  assert.match(plot[0].lowPath, /^M50 /);
});

test("hourly flat and absent values never invent temperature or rain chance", () => {
  const plot = forecastPlot(
    [
      { temperature: 0, precipitation_probability: 0 },
      { temperature: 0, precipitation_probability: 101 },
      { temperature: undefined, precipitation_probability: null },
      { temperature: 0, precipitation_probability: 75 },
    ],
    false,
  );
  assert.equal(plot[0].high, 50);
  assert.equal(plot[0].pop, 0);
  assert.equal(plot[1].pop, null);
  assert.equal(plot[2].high, null);
  assert.equal(plot[2].pop, null);
  assert.equal(plot[3].highPath, "");
  assert.equal(plot[3].pop, 75);
  assert.equal(plot[0].bandPath, "");
});

test("forecast timestamp gaps do not bridge series or daily band", () => {
  const plot = forecastPlot(
    [
      { temperature: 60, templow: 30 },
      { temperature: 62, templow: 35, gapBefore: true },
    ],
    true,
  );
  for (const point of plot) {
    assert.equal(point.highPath, "");
    assert.equal(point.lowPath, "");
    assert.equal(point.bandPath, "");
  }
});

test("compact hourly plot leaves room above extreme labels", () => {
  const plot = forecastPlot(
    [{ temperature: 35 }, { temperature: 54 }, { temperature: 73 }],
    false,
  );
  assert.deepEqual([plot[0].high, plot[1].high, plot[2].high], [78, 55, 32]);
});
