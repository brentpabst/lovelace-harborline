import assert from "node:assert/strict";
import { test } from "node:test";
import type { EditorNode } from "../src/ui/editor-schema.mjs";

const elements = new Map<string, unknown>();
Object.defineProperties(globalThis, {
  HTMLElement: { configurable: true, value: class {} },
  window: { configurable: true, value: { customCards: [] } },
  document: { configurable: true, value: { getElementById: () => true } },
  customElements: {
    configurable: true,
    value: {
      get: (name: string) => elements.get(name),
      define: (name: string, value: unknown) => elements.set(name, value),
    },
  },
});
await import(new URL("../dist/harborline.js", import.meta.url).href);
const Generic = elements.get("harborline-card") as {
  getConfigForm(config?: Record<string, unknown>): { schema: EditorNode[] };
};
const Header = elements.get("harborline-header") as {
  getConfigForm(config?: Record<string, unknown>): { schema: EditorNode[] };
};
const api = (await import(
  new URL("../dist/ui/editor-schema.mjs", import.meta.url).href
)) as typeof import("../src/ui/editor-schema.mjs");
const nested = (schema: EditorNode[], name: string) => {
  const node = schema.find((item) => item.name === name);
  assert(node && "schema" in node, name);
  return node.schema;
};
const names = (schema: EditorNode[]) => schema.map(({ name }) => name);

test("generic action exposes only relevant native selectors and keeps previous action settings", () => {
  const original = {
    title: "Example",
    tap_action: {
      action: "assist",
      pipeline_id: "preferred",
      entity: "sensor.example",
      navigation_path: "/example",
      start_listening: false,
    },
    card: { type: "custom:example", arbitrary: true },
  };
  for (const [action, expected] of [
    ["none", ["action"]],
    ["more-info", ["action", "entity"]],
    ["navigate", ["action", "navigation_path"]],
    ["assist", ["action", "pipeline_id", "start_listening"]],
  ] as const) {
    const config = {
      ...original,
      tap_action: { ...original.tap_action, action },
    };
    const schema = Generic.getConfigForm(config).schema;
    assert.deepEqual(names(nested(schema, "tap_action")), expected);
    const changed = {
      ...config,
      title: "Renamed",
      tap_action: Object.fromEntries(
        Object.entries(config.tap_action).filter(([key]) =>
          expected.includes(key as never),
        ),
      ),
    };
    assert.deepEqual(
      api.commitEditorConfig(config, config, changed, schema, []),
      { ...config, title: "Renamed" },
    );
  }
});

test("header discloses fallbacks only for configured nested children", () => {
  const blank = Header.getConfigForm().schema;
  assert(!names(blank).includes("fallbacks"));
  const status = Header.getConfigForm({
    slots: { status: { type: "tile", entity: "sensor.example" } },
  }).schema;
  assert.deepEqual(names(nested(status, "fallbacks")), ["status"]);
});

test("clock starts with no entity and can be switched off without losing its existing settings", () => {
  const blank = Header.getConfigForm().schema;
  assert.deepEqual(names(nested(blank, "clock")), ["enabled"]);
  const old = {
    clock: {
      greeting: true,
      quote_entity: "sensor.example",
      quote_attribute: "custom",
      future: true,
    },
  };
  const schema = Header.getConfigForm(old).schema;
  assert(names(nested(schema, "clock")).includes("quote_attribute"));
  const disabled = { clock: { ...old.clock, enabled: false } };
  assert.deepEqual(
    api.commitEditorConfig(old, old, disabled, schema, []),
    disabled,
  );
  const hidden = Header.getConfigForm(disabled).schema;
  assert.deepEqual(names(nested(hidden, "clock")), ["enabled"]);
  assert.deepEqual(
    api.commitEditorConfig(
      disabled,
      disabled,
      { clock: { enabled: true } },
      hidden,
      [],
    ),
    { clock: { ...old.clock, enabled: true } },
  );
});
