import assert from "node:assert/strict";
import { test } from "node:test";

const { escapeHtml, decorativeMdi } = (await import(
  new URL("../dist/ui/markup.mjs", import.meta.url).href
)) as {
  escapeHtml(value: unknown): string;
  decorativeMdi(name: string): string;
};
const { isEntityId } = (await import(
  new URL("../dist/entity-id.mjs", import.meta.url).href
)) as { isEntityId(value: unknown, domain?: string): value is string };

test("escapes markup and both quotes and preserves null and falsy formatting", () => {
  assert.equal(
    escapeHtml("<b> & \"quotes\" 'here'</b>"),
    "&lt;b&gt; &amp; &quot;quotes&quot; &#39;here&#39;&lt;/b&gt;",
  );
  assert.equal(escapeHtml(null), "");
  assert.equal(escapeHtml(undefined), "");
  assert.equal(escapeHtml(0), "0");
  assert.equal(escapeHtml(false), "false");
  assert.equal(
    decorativeMdi("door-closed"),
    '<ha-icon icon="mdi:door-closed" aria-hidden="true"></ha-icon>',
  );
  assert.equal(
    decorativeMdi('foo" bar="true'),
    '<ha-icon icon="mdi:foo&quot; bar=&quot;true" aria-hidden="true"></ha-icon>',
  );
});

test("checks entity syntax and optionally enforces the feature's exact domain", () => {
  assert(isEntityId("camera.front_2", "camera"));
  assert(isEntityId("binary_sensor.harborline_example_entry"));
  assert(isEntityId("event.harborline_example_unseen"));
  for (const bad of [
    "unknown",
    "unavailable",
    "Camera.front",
    "camera.",
    "camera.one.two",
    "camera.front door",
    " camera.front",
    "camera.front\n",
    null,
    4,
  ]) {
    assert.equal(isEntityId(bad), false, String(bad));
  }
  assert.equal(isEntityId("lock.front", "camera"), false);
  assert.equal(isEntityId("binary_sensor.front", "binary"), false);
  assert.equal(isEntityId("camera.front", "cam.*"), false);
});
