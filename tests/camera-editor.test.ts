import assert from "node:assert/strict";
import { test } from "node:test";
import { parse, stringify } from "yaml";
import type { EditorAdapter, EditorNode } from "../src/ui/editor-schema.mjs";

type CameraCardClass = {
  prototype: { getGridOptions(): unknown };
  getStubConfig(
    hass: object,
    entities?: string[],
    fallback?: string[],
  ): unknown;
  getEditorAdapters(): EditorAdapter[];
  getConfigForm(): {
    schema: EditorNode[];
  };
};

const registry = new Map<string, CameraCardClass>();
Object.defineProperties(globalThis, {
  HTMLElement: { value: class {} },
  window: { value: {} },
  customElements: {
    value: {
      get: (name: string) => registry.get(name),
      define: (name: string, element: CameraCardClass) =>
        registry.set(name, element),
    },
  },
});
await import(
  new URL("../dist/features/security-cameras.mjs", import.meta.url).href
);
const card = registry.get("harborline-security-cameras");
assert(card);

test("camera picker uses native camera selection and content-height Sections sizing", () => {
  const form = card.getConfigForm();
  const cameras = form.schema.find(({ name }) => name === "cameras");
  assert(cameras && "selector" in cameras);
  const object = cameras.selector.object as {
    multiple: boolean;
    fields: Record<string, { selector: object }>;
  };
  assert(object.multiple);
  assert.deepEqual(object.fields.entity.selector, {
    entity: { filter: [{ domain: "camera" }] },
  });
  assert.deepEqual(Object.keys(object.fields).slice(0, 2), [
    "device",
    "entity",
  ]);
  assert("device" in object.fields.device.selector);
  assert(object.fields.detections);
  assert(form.schema.some((field) => field.name === "auto_select"));
  assert.deepEqual(
    card.getStubConfig(
      {},
      ["sensor.demo", "camera.demo_driveway"],
      ["camera.demo_patio"],
    ),
    { cameras: ["camera.demo_driveway"] },
  );
  assert.deepEqual(card.getStubConfig({}, [], ["camera.demo_patio"]), {
    cameras: ["camera.demo_patio"],
  });
  assert.deepEqual(card.getStubConfig({}, ["sensor.demo"]), { cameras: [] });
  assert.deepEqual(card.prototype.getGridOptions(), {
    columns: 12,
    min_columns: 6,
    rows: "auto",
  });
});

const editor = (await import(
  new URL("../dist/ui/editor-schema.mjs", import.meta.url).href
)) as typeof import("../src/ui/editor-schema.mjs");

test("camera editor preserves legacy string rows on unrelated edits", () => {
  const original = Object.freeze({
    type: "custom:harborline-security-cameras",
    cameras: Object.freeze(["camera.demo_patio"]),
    auto_select: false,
    grid_options: Object.freeze({ columns: 6 }),
    example_metadata: Object.freeze({ keep: true }),
  });
  const adapters = card.getEditorAdapters();
  const projected = editor.projectEditorConfig(original, adapters);
  assert.deepEqual(projected.cameras, [{ entity: "camera.demo_patio" }]);
  const saved = editor.commitEditorConfig(
    original,
    projected,
    { ...projected, title: "Patio" },
    card.getConfigForm().schema,
    adapters,
  );
  assert.deepEqual(saved, { ...original, title: "Patio" });
  assert.deepEqual(parse(stringify(saved)), saved);
});

test("rich camera detections and label mapping round-trip through native object selectors", () => {
  const original = {
    cameras: [
      "camera.demo_patio",
      {
        entity: "camera.demo_door",
        name: "Demo door",
        motion: "binary_sensor.demo_motion",
        detections: [
          {
            entity: "event.demo_doorbell",
            priority: "ring",
            labels: { ring: "Visitor" },
          },
        ],
      },
    ],
  };
  const adapters = card.getEditorAdapters();
  const projected = editor.projectEditorConfig(original, adapters);
  const cameras = projected.cameras as Array<{
    entity: string;
    name?: string;
    motion?: string[];
    detections?: Array<{ labels?: Array<{ event: string; label: string }> }>;
  }>;
  assert.deepEqual(cameras[1].motion, ["binary_sensor.demo_motion"]);
  assert.deepEqual(cameras[1].detections?.[0].labels, [
    { event: "ring", label: "Visitor" },
  ]);
  cameras[1].name = "New door";
  const previous = editor.projectEditorConfig(original, adapters);
  const saved = editor.commitEditorConfig(
    original,
    previous,
    projected,
    card.getConfigForm().schema,
    adapters,
  );
  assert.deepEqual(saved.cameras, [
    { entity: "camera.demo_patio" },
    {
      entity: "camera.demo_door",
      name: "New door",
      motion: ["binary_sensor.demo_motion"],
      detections: [
        {
          entity: "event.demo_doorbell",
          priority: "ring",
          labels: { ring: "Visitor" },
        },
      ],
    },
  ]);
  assert.equal(typeof original.cameras[0], "string");
});
