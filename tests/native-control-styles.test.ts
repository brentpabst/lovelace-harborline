import assert from "node:assert/strict";
import test from "node:test";

// The shared adapter reads only the native tile's presentation metadata. The
// child's existing HA actions, entity config and conditionals remain intact.
const { nativeControlPresentation, cardTone } = (await import(
  new URL("../dist/ui/native-control-styles.mjs", import.meta.url).href
)) as typeof import("../src/ui/native-control-styles.mjs");

const readOnly = {
  tap_action: { action: "none" },
  icon_tap_action: { action: "none" },
  hold_action: { action: "none" },
};

test("native control styling is explicit and never changes action semantics", () => {
  const confirmation = { action: "toggle", confirmation: { text: "Confirm?" } };
  const input = Object.freeze({
    harborline_presentation: "features-only",
    tap_action: confirmation,
    icon_tap_action: confirmation,
    features: [{ type: "select-options" }],
  });
  assert.equal(nativeControlPresentation(input), "tinted");
  assert.deepEqual(input.tap_action, confirmation);
  assert.equal(nativeControlPresentation({ ...readOnly }), "tinted");
  assert.equal(
    nativeControlPresentation({
      ...readOnly,
      harborline_presentation: "read-only",
    }),
    "read-only",
  );
  assert.equal(
    nativeControlPresentation({
      ...readOnly,
      harborline_presentation: "read-only",
      features: [{ type: "select-options" }],
    }),
    "tinted",
  );
  assert.equal(
    nativeControlPresentation({
      ...readOnly,
      harborline_presentation: "features-only",
      features: [{ type: "select-options" }],
    }),
    "features-only",
  );
  assert.equal(
    nativeControlPresentation({
      ...readOnly,
      harborline_presentation: "inline",
      features_position: "inline",
      features: [{ type: "target-temperature" }],
    }),
    "inline",
  );
  assert.equal(
    nativeControlPresentation({
      ...readOnly,
      harborline_presentation: "inline",
      features: [{ type: "target-temperature" }],
    }),
    "tinted",
  );
  assert.equal(
    nativeControlPresentation({
      ...readOnly,
      double_tap_action: { action: "more-info" },
      harborline_presentation: "features-only",
      features: [{ type: "select-options" }],
    }),
    "tinted",
  );
  assert.equal(nativeControlPresentation(undefined), "tinted");
});

test("surface tone accepts semantic roles only", () => {
  for (const tone of ["info", "success", "warning", "danger", "neutral"])
    assert.equal(cardTone(tone), tone);
  for (const unknown of ["red", "background: url(bad)", 0, undefined])
    assert.equal(cardTone(unknown), "neutral");
});
