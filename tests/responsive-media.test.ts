import assert from "node:assert/strict";
import { test } from "node:test";
const api = (await import(
  new URL("../dist/ui/responsive-media.mjs", import.meta.url).href
)) as typeof import("../src/ui/responsive-media.mjs");
test("compact media accepts only documented dimensions", () => {
  assert.deepEqual(
    api.compactMediaOptions(
      { type: "picture-entity" },
      { aspect_ratio: "4:3" },
    ),
    { query: "(max-width: 700px)", override: { aspect_ratio: "4:3" } },
  );
  assert.deepEqual(
    api.compactMediaOptions(
      { type: "custom:weather-radar-card" },
      { max_width: 600, height: "264px" },
    ),
    { query: "(max-width: 600px)", override: { height: "264px" } },
  );
  for (const invalid of [
    { height: "0px" },
    { height: "calc(3px)" },
    { height: "2px; color:red" },
    { height: "264px", max_width: "700" },
  ])
    assert.equal(
      api.compactMediaOptions({ type: "custom:weather-radar-card" }, invalid),
      undefined,
    );
  assert.equal(
    api.compactMediaOptions(
      { type: "picture-entity" },
      { aspect_ratio: "0:3" },
    ),
    undefined,
  );
  assert.equal(
    api.compactMediaOptions({ type: "entities" }, { aspect_ratio: "4:3" }),
    undefined,
  );
});
test("compact media changes only at the viewport boundary; disconnects cleanly", () => {
  const listeners = new Set<() => void>();
  const media = {
    matches: false,
    addEventListener: (_event: string, callback: () => void) =>
      listeners.add(callback),
    removeEventListener: (_event: string, callback: () => void) =>
      listeners.delete(callback),
  };
  let changes = 0;
  const presentation = new api.CompactMediaPresentation(
    () => changes++,
    () => media as unknown as MediaQueryList,
  );
  const base = {
    type: "picture-entity",
    aspect_ratio: "1.1:1",
    entity: "camera.fixture",
    camera_view: "live",
  };
  presentation.configure(base, { aspect_ratio: "4:3", entity: "camera.other" });
  presentation.connect();
  assert.equal(presentation.apply(base), base);
  media.matches = true;
  listeners.forEach((listener) => listener());
  listeners.forEach((listener) => listener());
  assert.equal(changes, 1);
  assert.deepEqual(presentation.apply(base), { ...base, aspect_ratio: "4:3" });
  assert.equal(base.aspect_ratio, "1.1:1");
  presentation.disconnect();
  assert.equal(listeners.size, 0);
  assert.equal(presentation.apply(base), base);
  presentation.connect();
  assert.equal(listeners.size, 1);
  assert.deepEqual(presentation.apply(base), { ...base, aspect_ratio: "4:3" });
  presentation.configure(base, { aspect_ratio: "invalid" });
  assert.equal(listeners.size, 0);
  assert.equal(presentation.apply(base), base);
});
