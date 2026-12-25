import assert from "node:assert/strict";
import test from "node:test";

const { recorderHistoryPath, recorderHistoryGroups } = await import(
  new URL("../dist/recorder-history.mjs", import.meta.url).href
);
const start = Date.parse("2025-01-01T18:30:00-05:00");
const end = Date.parse("2025-01-02T00:00:00Z");

test("Station Weather Recorder path preserves grouped filters, UTC and bare flags", () => {
  const path = recorderHistoryPath(start, ["sensor.wind", "sensor.gust"], {
    end,
    minimalResponse: "",
    noAttributes: "",
    encodeStart: true,
  });
  assert.match(path, /^history\/period\/2025-01-01T23%3A30%3A00.000Z\?/);
  const fields = new URLSearchParams(path.split("?")[1]);
  assert.deepEqual(Object.fromEntries(fields), {
    filter_entity_id: "sensor.wind,sensor.gust",
    end_time: "2025-01-02T00:00:00.000Z",
    minimal_response: "",
    no_attributes: "",
  });
});

test("Sun Recorder opts out of the REST significant-only default", () => {
  const path = recorderHistoryPath(start, ["sun.sun"], {
    end,
    encodeStart: true,
    significantChangesOnly: "0",
  });
  assert.deepEqual(
    Object.fromEntries(new URLSearchParams(path.split("?")[1])),
    {
      filter_entity_id: "sun.sun",
      end_time: "2025-01-02T00:00:00.000Z",
      significant_changes_only: "0",
    },
  );
});

test("Appliance Recorder paths preserve distinct phase, finish, and water queries", () => {
  const phase = recorderHistoryPath(start, ["sensor.phase"], {
    minimalResponse: "1",
    noAttributes: "1",
    includeStartTimeState: "0",
  });
  const finish = recorderHistoryPath(start, ["sensor.dishwasher"], {
    minimalResponse: "1",
    noAttributes: "1",
    end,
  });
  const water = recorderHistoryPath(start, ["sensor.washer"], { end });
  assert.match(phase, /^history\/period\/2025-01-01T23:30:00.000Z\?/);
  const fields = (path: string) =>
    Object.fromEntries(new URLSearchParams(path.split("?")[1]));
  assert.deepEqual(fields(phase), {
    filter_entity_id: "sensor.phase",
    minimal_response: "1",
    no_attributes: "1",
    include_start_time_state: "0",
  });
  assert.deepEqual(fields(finish), {
    filter_entity_id: "sensor.dishwasher",
    end_time: "2025-01-02T00:00:00.000Z",
    minimal_response: "1",
    no_attributes: "1",
  });
  assert.deepEqual(fields(water), {
    filter_entity_id: "sensor.washer",
    end_time: "2025-01-02T00:00:00.000Z",
  });
});

test("Recorder decoding preserves blank windows, state gaps, and raw timestamps", () => {
  assert.deepEqual(recorderHistoryGroups(undefined), []);
  assert.deepEqual(recorderHistoryGroups({}), []);
  assert.deepEqual(recorderHistoryGroups([]), []);
  const group = Object.freeze([
    Object.freeze({
      entity_id: "sensor.wind",
      state: "2.5",
      last_changed: "2025-01-01T23:30:00+00:00",
    }),
    Object.freeze({
      state: "unavailable",
      last_updated: "2025-01-01T23:34:00Z",
    }),
    Object.freeze({ state: "unknown" }),
  ]);
  assert.deepEqual(recorderHistoryGroups([null, [], [...group, null, {}]]), [
    [],
    [],
    group,
  ]);
});
