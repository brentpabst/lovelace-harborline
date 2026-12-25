import assert from "node:assert/strict";
import { test } from "node:test";
const { daylightWindow } = await import(
  new URL("../dist/features/daylight.mjs", import.meta.url).href
);
const zone = "America/New_York";
const sunrise = "2026-12-24T12:21:00Z";
const sunset = "2026-12-24T22:08:00Z";
const tomorrowRise = "2026-12-25T12:22:00Z";
const tomorrowSet = "2026-12-25T22:08:00Z";
const preRise = {
  state: "below_horizon",
  attributes: { next_rising: sunrise, next_setting: sunset },
};
const daytime = {
  state: "above_horizon",
  attributes: { next_rising: tomorrowRise, next_setting: sunset },
};
const afterDark = {
  state: "below_horizon",
  attributes: { next_rising: tomorrowRise, next_setting: tomorrowSet },
};
const history = [
  { ...preRise, last_updated: "2026-12-24T06:00:00Z" },
  { ...daytime, last_updated: "2026-12-24T12:21:00Z" },
];
test("today's daylight uses recorded event attributes instead of treating tomorrow's sunrise as today's", () => {
  const before = daylightWindow(
    Date.parse("2026-12-24T11:00:00Z"),
    zone,
    preRise,
    [],
  );
  assert.equal(before.progress, 0);
  assert.equal(before.phase, "before");
  assert.equal(before.totalMinutes, 587);
  const active = daylightWindow(
    Date.parse("2026-12-24T20:45:00Z"),
    zone,
    daytime,
    history,
  );
  assert.equal(active.rise, Date.parse(sunrise));
  assert.equal(active.set, Date.parse(sunset));
  assert.equal(active.remainingMinutes, 83);
  assert.equal(active.phase, "daylight");
  assert.ok(active.progress > 85 && active.progress < 87);
  const dark = daylightWindow(
    Date.parse("2026-12-24T23:30:00Z"),
    zone,
    afterDark,
    history,
  );
  assert.equal(dark.progress, 100);
  assert.equal(dark.phase, "after");
  assert.equal(dark.remainingMinutes, 0);
});
test("missing history, unknown sun, reversed/polar windows or day boundaries never synthesize events", () => {
  assert.equal(
    daylightWindow(Date.parse("2026-12-24T20:45:00Z"), zone, daytime, []),
    null,
  );
  assert.equal(
    daylightWindow(
      Date.parse("2026-12-24T20:45:00Z"),
      zone,
      { ...daytime, state: "unavailable" },
      history,
    ),
    null,
  );
  assert.equal(
    daylightWindow(Date.parse("2026-12-25T05:01:00Z"), zone, afterDark, history)
      .totalMinutes,
    586,
  );
  assert.equal(
    daylightWindow(
      Date.parse("2026-12-24T20:45:00Z"),
      zone,
      {
        ...daytime,
        attributes: {
          next_rising: "2027-01-01T01:00:00Z",
          next_setting: "2027-01-02T01:00:00Z",
        },
      },
      [],
    ),
    null,
  );
});
test("DST day uses actual event instants and local calendar date", () => {
  const state = {
    state: "below_horizon",
    attributes: {
      next_rising: "2026-03-08T11:30:00Z",
      next_setting: "2026-03-08T23:15:00Z",
    },
  };
  assert.equal(
    daylightWindow(Date.parse("2026-03-08T05:00:00Z"), zone, state, [])
      .totalMinutes,
    705,
  );
});

test("Recorder state transitions recover daylight when native Sun attributes are excluded", () => {
  const nativeHistory = [
    {
      state: "below_horizon",
      last_updated: "2026-12-24T12:14:00Z",
      attributes: { friendly_name: "Sun" },
    },
    {
      state: "above_horizon",
      last_changed: sunrise,
      last_updated: sunrise,
      attributes: { friendly_name: "Sun" },
    },
    {
      state: "above_horizon",
      last_changed: sunrise,
      last_updated: "2026-12-24T22:01:00Z",
      attributes: { friendly_name: "Sun" },
    },
    {
      state: "below_horizon",
      last_changed: sunset,
      last_updated: sunset,
      attributes: { friendly_name: "Sun" },
    },
  ];
  const active = daylightWindow(
    Date.parse("2026-12-24T20:45:00Z"),
    zone,
    daytime,
    nativeHistory.slice(0, 2),
  );
  assert.equal(active?.rise, Date.parse(sunrise));
  assert.equal(active?.remainingMinutes, 83);
  const dark = daylightWindow(
    Date.parse("2026-12-24T23:30:00Z"),
    zone,
    afterDark,
    nativeHistory,
  );
  assert.equal(dark?.totalMinutes, 587);
  assert.equal(dark?.phase, "after");
  assert.equal(dark?.progress, 100);
  // A leading window snapshot or a missing/unavailable previous state may
  // not be mistaken for a witnessed transition.
  assert.equal(
    daylightWindow(
      Date.parse("2026-12-24T23:30:00Z"),
      zone,
      afterDark,
      nativeHistory.slice(1),
    ),
    null,
  );
  assert.equal(
    daylightWindow(Date.parse("2026-12-24T23:30:00Z"), zone, afterDark, [
      nativeHistory[0],
      { state: "unavailable", last_updated: "2026-12-24T12:19:00Z" },
      ...nativeHistory.slice(1),
    ]),
    null,
  );
  // A long gap around a restart cannot establish the moment of sunrise.
  assert.equal(
    daylightWindow(Date.parse("2026-12-24T23:30:00Z"), zone, afterDark, [
      { ...nativeHistory[0], last_updated: "2026-12-24T06:00:00Z" },
      ...nativeHistory.slice(1),
    ]),
    null,
  );
});
