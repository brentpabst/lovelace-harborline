import assert from "node:assert/strict";
import { test } from "node:test";
import type {
  EditorAdapter,
  EditorNode,
  EditorSection,
} from "../src/ui/editor-schema.mjs";

type CardEditor = {
  getConfigForm(config?: Record<string, unknown>): { schema: EditorNode[] };
  getEditorAdapters(): EditorAdapter[];
};
const registry = new Map<string, CardEditor>();
Object.defineProperties(globalThis, {
  HTMLElement: { value: class {} },
  window: { value: {} },
  customElements: {
    value: {
      get: (name: string) => registry.get(name),
      define: (name: string, value: CardEditor) => registry.set(name, value),
    },
  },
});
const { securityEditorForm } = await import(
  new URL("../dist/features/home-security.mjs", import.meta.url).href
);
await import(
  new URL("../dist/features/security-cameras.mjs", import.meta.url).href
);
await import(new URL("../dist/features/activity.mjs", import.meta.url).href);
const editor = await import(
  new URL("../dist/ui/editor-schema.mjs", import.meta.url).href
);
const find = (schema: EditorNode[], name: string) =>
  schema.find((row) => row.name === name);
const group = (schema: EditorNode[], name: string): EditorSection => {
  const node = find(schema, name);
  assert(node && "schema" in node);
  return node;
};
type RecordField = {
  selector: { device?: { entity: unknown } };
};
const fieldsOf = (schema: EditorNode[], name: string) => {
  const node = find(schema, name);
  assert(node && "selector" in node);
  return (node.selector.object as { fields: Record<string, RecordField> })
    .fields;
};

test("security forms start with compatible monitoring devices and group optional controls", () => {
  const summary = securityEditorForm("summary");
  assert.equal(summary.schema[0].name, "alarm_device");
  assert.equal(find(summary.schema, "alarm"), undefined);
  const commands = group(summary.schema, "commands");
  assert(commands.flatten);
  assert(find(commands.schema, "alarm"));
  const groups = group(summary.schema, "groups");
  const doors = fieldsOf(groups.schema, "doors");
  const windows = fieldsOf(groups.schema, "windows");
  assert.deepEqual(Object.keys(doors).slice(0, 2), ["device", "name"]);
  assert.deepEqual(doors.device.selector.device?.entity, [
    {
      domain: "binary_sensor",
      device_class: ["door", "opening", "garage_door"],
    },
    { domain: "cover", device_class: "garage" },
  ]);
  assert.deepEqual(windows.device.selector.device?.entity, [
    { domain: "binary_sensor", device_class: "window" },
  ]);
  assert.equal(windows.obstruction, undefined);
  assert.equal(
    find(securityEditorForm("entries").schema, "alarm_device"),
    undefined,
  );
  assert.match(
    group(securityEditorForm("alarm").schema, "groups").title,
    /Optional/,
  );
});

test("camera hold interval applies only to automatic selection and override roundtrip is lossless", () => {
  const card = registry.get("harborline-security-cameras");
  assert(card);
  const disabled = card.getConfigForm({ auto_select: false });
  const disabledAdvanced = group(disabled.schema, "advanced");
  assert.equal(find(disabledAdvanced.schema, "event_hold_seconds"), undefined);
  const enabled = card.getConfigForm();
  assert(find(group(enabled.schema, "advanced").schema, "event_hold_seconds"));
  const fields = fieldsOf(enabled.schema, "cameras");
  assert.deepEqual(Object.keys(fields).slice(0, 2), ["device", "name"]);
  const original = {
    cameras: [
      {
        device: "fictional",
        entity: "camera.demo",
        detections: [{ entity: "event.demo", labels: { ring: "Visitor" } }],
      },
    ],
    auto_select: false,
    event_hold_seconds: 33,
  };
  const adapters = card.getEditorAdapters();
  const projected = editor.projectEditorConfig(original, adapters);
  const saved = editor.commitEditorConfig(
    original,
    projected,
    { ...projected, title: "Cameras" },
    disabled.schema,
    adapters,
  );
  assert.deepEqual(saved, { ...original, title: "Cameras" });
});

test("standalone timeline keeps one genuine sources list and optional lookback controls", () => {
  const card = registry.get("harborline-security-timeline");
  assert(card);
  const schema = card.getConfigForm().schema;
  assert.equal(schema[0].name, "sources");
  assert(find(group(schema, "advanced").schema, "range_hours"));
  const original = {
    sources: [{ device: "fictional", role: "lock" }],
    range_hours: 24,
    page_size: 12,
  };
  const adapters = card.getEditorAdapters();
  const projected = editor.projectEditorConfig(original, adapters);
  assert.deepEqual(
    editor.commitEditorConfig(
      original,
      projected,
      { ...projected, range_hours: "6" },
      schema,
      adapters,
    ),
    { ...original, range_hours: 6 },
  );
});
