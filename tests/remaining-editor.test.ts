import assert from "node:assert/strict";
import { test } from "node:test";
import type { EditorAdapter, EditorNode } from "../src/ui/editor-schema.mjs";
type CardClass = {
  getConfigForm(config?: Record<string, unknown>): {
    schema: EditorNode[];
    computeHelper(field: { name: string }): string | undefined;
  };
  getEditorAdapters?(): EditorAdapter[];
};
const registry = new Map<string, CardClass>();
Object.defineProperties(globalThis, {
  HTMLElement: { value: class {} },
  window: { value: {} },
  customElements: {
    value: {
      get: (name: string) => registry.get(name),
      define: (name: string, element: CardClass) => registry.set(name, element),
    },
  },
});
for (const name of ["climate", "hockey", "moon"])
  await import(
    new URL("../dist/features/" + name + ".mjs", import.meta.url).href
  );
const editor = (await import(
  new URL("../dist/ui/editor-schema.mjs", import.meta.url).href
)) as typeof import("../src/ui/editor-schema.mjs");
const leaves = (schema: EditorNode[]): string[] =>
  schema.flatMap((node) =>
    "schema" in node ? leaves(node.schema) : [node.name],
  );

test("only a Team Tracker sensor is required, with conditional presentation controls", () => {
  const card = registry.get("harborline-team-scoreboard")!;
  const base = card.getConfigForm();
  assert.equal(base.schema[0].name, "entity");
  assert.match(base.computeHelper({ name: "entity" })!, /team_abbr/);
  assert.deepEqual(
    base.schema
      .filter((node) => "required" in node && node.required)
      .map((node) => node.name),
    ["entity"],
  );
  for (const presentation of ["card", "pill", "auto", "details"]) {
    const { schema } = card.getConfigForm({ presentation });
    const fields = leaves(schema);
    assert.equal(fields.includes("show_details"), presentation !== "details");
    assert.equal(fields.includes("compact_max_width"), presentation === "auto");
    assert(!schema.some((node) => node.name === "team_colors"));
    assert(fields.includes("color_overrides"));
    assert.equal(fields.includes("start_row"), presentation !== "details");
  }
});

test("presentation changes never discard explicit hidden scoreboard settings or map rows", () => {
  const card = registry.get("harborline-team-scoreboard")!;
  const original = {
    entity: "sensor.demo",
    presentation: "details",
    show_details: false,
    compact_max_width: 330,
    start_row: true,
    color_overrides: { ABC: "#123456" },
  };
  const adapters = card.getEditorAdapters!();
  const projected = editor.projectEditorConfig(original, adapters);
  const next = editor.commitEditorConfig(
    original,
    projected,
    { ...projected, presentation: "auto" },
    card.getConfigForm(original).schema,
    adapters,
  );
  assert.deepEqual(next, { ...original, presentation: "auto" });
  const autoProjected = editor.projectEditorConfig(next, adapters);
  const saved = editor.commitEditorConfig(
    next,
    autoProjected,
    { ...autoProjected, title: "Demo game" },
    card.getConfigForm(next).schema,
    adapters,
  );
  assert.deepEqual(saved, { ...next, title: "Demo game" });
});

test("climate zone accepts a device or explicit entity and explains defaults and safety", () => {
  const card = registry.get("harborline-climate")!;
  const { schema, computeHelper } = card.getConfigForm();
  assert.equal(schema[0].name, "zones");
  assert.match(computeHelper({ name: "zones" })!, /device or.*entity/i);
  assert.match(computeHelper({ name: "zones" })!, /friendly name/i);
  const zones = schema[0];
  assert("selector" in zones);
  const fields = (
    zones.selector.object as { fields: Record<string, { required?: boolean }> }
  ).fields;
  assert(
    !fields.device.required &&
      !fields.entity.required &&
      !fields.label.required,
  );
  const minimal = { zones: [{ entity: "climate.demo" }] };
  assert.deepEqual(
    editor.commitEditorConfig(
      minimal,
      minimal,
      { ...minimal, title: "Zones" },
      schema,
      [],
    ),
    { ...minimal, title: "Zones" },
  );
});
test("Moon needs no source and describes location-based estimates", () => {
  const card = registry.get("harborline-moon")!;
  const { schema, computeHelper } = card.getConfigForm();
  assert.deepEqual(leaves(schema), ["title"]);
  assert.match(computeHelper({ name: "title" })!, /no (entity|sensor)/i);
  assert.match(computeHelper({ name: "title" })!, /location/i);
  assert.match(computeHelper({ name: "title" })!, /approximate/i);
  assert.deepEqual(
    editor.commitEditorConfig({}, {}, { title: "Moon phases" }, schema, []),
    { title: "Moon phases" },
  );
});
