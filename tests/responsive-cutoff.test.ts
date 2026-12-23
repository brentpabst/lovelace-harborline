import assert from "node:assert/strict";
import { test } from "node:test";

const api = (await import(
  new URL("../dist/ui/responsive-presentation.mjs", import.meta.url).href
)) as typeof import("../src/ui/responsive-presentation.mjs");

test("adaptive compact cutoff keeps a narrow desktop rail full and phone pairs compact", () => {
  assert.equal(api.isCompactWidth(175, {}), true);
  assert.equal(api.isCompactWidth(280, {}), true);
  assert.equal(api.isCompactWidth(281, {}), false);
  assert.equal(api.isCompactWidth(344, {}), false);
  assert.equal(api.isCompactWidth(525, {}), false);
  assert.equal(api.isCompactWidth(0, {}), false);
});

test("explicit cutoff is bounded and invalid values use the safe default", () => {
  assert.equal(api.isCompactWidth(344, { compact_max_width: 380 }), true);
  assert.equal(api.isCompactWidth(381, { compact_max_width: 380 }), false);
  assert.equal(api.isCompactWidth(175, { compact_max_width: 160 }), false);
  for (const invalid of [0, 100, 601, "380", NaN, Infinity, null]) {
    assert.equal(
      api.isCompactWidth(344, { compact_max_width: invalid }),
      false,
    );
  }
  assert.deepEqual(api.compactWidthField().selector, {
    number: { min: 120, max: 600, step: 1, mode: "box" },
  });
});
