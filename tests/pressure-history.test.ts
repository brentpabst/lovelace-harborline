import assert from "node:assert/strict";
import { test } from "node:test";
const { pressureHistoryChange } = await import(
  new URL("../dist/features/station-weather.mjs", import.meta.url).href
);
test("pressure delta is measured across distinct recorded observations", () => {
  assert.deepEqual(
    pressureHistoryChange([
      [100, 29.98],
      [200, 30.02],
    ]),
    { direction: "Rising", delta: 0.04 },
  );
  assert.deepEqual(
    pressureHistoryChange([
      [100, 30.01],
      [200, 29.98],
    ]),
    { direction: "Falling", delta: -0.03 },
  );
  assert.deepEqual(
    pressureHistoryChange([
      [100, 30.01],
      [200, 30.012],
    ]),
    { direction: "Steady", delta: 0 },
  );
});
test("pressure trend is not inferred from missing, single, duplicate or last unavailable points", () => {
  for (const points of [
    undefined,
    [],
    [[100, 29.98]],
    [
      [100, 29.98],
      [100, 30.02],
    ],
    [
      [100, 29.98],
      [200, null],
    ],
    [
      [100, 0],
      [200, 30.01],
    ],
    [
      [100, 29.98],
      [200, Infinity],
    ],
  ]) {
    assert.equal(pressureHistoryChange(points), null);
  }
});
