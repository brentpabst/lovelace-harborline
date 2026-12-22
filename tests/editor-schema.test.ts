import assert from "node:assert/strict";
import { test } from "node:test";

const api = (await import(
  new URL("../dist/ui/editor-schema.mjs", import.meta.url).href
)) as typeof import("../src/ui/editor-schema.mjs");

test("mixed legacy bindings become native rows without mutating original YAML", () => {
  const original = {
    title: "Example",
    entities: [
      "calendar.fixture",
      { entity: "calendar.other", name: "Other", color: "#123456" },
    ],
    grid_options: { columns: 6 },
    metadata: { future_key: true },
  };
  const adapters = [api.entityRows(["entities"])];
  const schema = [
    api.text("title"),
    api.records(
      "entities",
      {
        entity: api.asObjectField(api.entity("entity", ["calendar"], true)),
        name: api.asObjectField(api.text("name")),
        color: api.asObjectField(api.text("color")),
      },
      "entity",
    ),
  ];
  const projected = api.projectEditorConfig(original, adapters);
  assert.deepEqual(projected.entities, [
    { entity: "calendar.fixture" },
    original.entities[1],
  ]);
  const changed = { ...projected, title: "Renamed" };
  assert.deepEqual(
    api.commitEditorConfig(original, projected, changed, schema, adapters),
    {
      ...original,
      title: "Renamed",
    },
  );
  assert.deepEqual(original.entities[0], "calendar.fixture");
  const richer = {
    ...projected,
    entities: [{ entity: "calendar.fixture", name: "Display" }],
  };
  assert.deepEqual(
    api.commitEditorConfig(original, projected, richer, schema, adapters),
    {
      ...original,
      entities: richer.entities,
    },
  );
});

test("flattened versus nested fields retain untouched settings and support removal", () => {
  const original = {
    title: "Example",
    controls: { pause: "button.fixture_pause", future: "preserve" },
    phase_entity: "sensor.fixture_phase",
    unrelated: true,
  };
  const schema = [
    api.text("title"),
    api.section(
      "cycle",
      "Cycle",
      [api.entity("phase_entity", ["sensor"])],
      true,
    ),
    api.section("controls", "Controls", [api.entity("pause", ["button"])]),
  ];
  const changed = {
    title: "New",
    controls: {},
    phase_entity: "sensor.new_phase",
  };
  assert.deepEqual(
    api.commitEditorConfig(original, original, changed, schema, []),
    {
      title: "New",
      controls: { future: "preserve" },
      phase_entity: "sensor.new_phase",
      unrelated: true,
    },
  );
});

test("nested activity uses the exact same range and entity-role schema as its standalone card", () => {
  const timeline = api.timelineEditorFields();
  const nested = api
    .actionCardFields()
    .filter((field) => timeline.some((node) => node.name === field.name));
  assert.deepEqual(
    nested.map(({ required: _required, ...field }) => field),
    timeline.map(({ required: _required, ...field }) => field),
  );
  assert.deepEqual(api.timelineRangeHours, [6, 12, 24, 48]);
  const original = {
    slots: { actions: { range_hours: 24, sources: [], future: true } },
    title: "Before",
  };
  const schema = [
    api.text("title"),
    api.section("slots", "Slots", [
      api.section("actions", "Actions", api.actionCardFields()),
    ]),
  ];
  const adapters = [
    api.timelineRangeAdapter(["slots", "actions", "range_hours"]),
  ];
  const projected = api.projectEditorConfig(original, adapters);
  assert.deepEqual(projected.slots, {
    actions: { range_hours: "24", sources: [], future: true },
  });
  const edited = {
    ...projected,
    slots: { actions: { range_hours: "6", sources: [], future: true } },
  };
  assert.deepEqual(
    api.commitEditorConfig(original, projected, edited, schema, adapters),
    {
      ...original,
      slots: { actions: { range_hours: 6, sources: [], future: true } },
    },
  );
  assert(
    api.statusCardFields().some((field) => field.name === "icon_tap_action"),
  );
});

test("clock greeting uses the correct default for each presentation", () => {
  assert.equal(
    api.headingClockFields().find((field) => field.name === "greeting")
      ?.default,
    false,
  );
  assert.equal(
    api.headingClockFields(true).find((field) => field.name === "greeting")
      ?.default,
    true,
  );
});
