import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseDocument } from "yaml";

test("native comparison uses only built-in Sections cards and fictional entity IDs", () => {
  const source = readFileSync(
    new URL("../examples/native-layout-comparison.yaml", import.meta.url),
    "utf8",
  );
  const doc = parseDocument(source, { uniqueKeys: true });
  assert.deepEqual(doc.errors, []);
  interface NativeCard {
    type: string;
    entity: string;
    state_content: string | string[];
    features?: Array<{ type: string }>;
    hours_to_show?: number;
    entities: Array<{ entity: string }>;
  }
  const view = doc.toJS() as {
    type: string;
    max_columns: number;
    sections: Array<{ type: string; cards: NativeCard[] }>;
  };
  assert.equal(view.type, "sections");
  assert.equal(view.max_columns, 2);
  assert.equal(view.sections.length, 2);
  for (const section of view.sections) assert.equal(section.type, "grid");
  const [heading, climate, unavailable, coldHeading, readings, history] =
    view.sections.flatMap((section) => section.cards);
  assert.deepEqual(
    view.sections.map((section) => section.cards.length),
    [3, 3],
  );
  assert.deepEqual(
    [heading, climate, unavailable, coldHeading, readings, history].map(
      (card) => card.type,
    ),
    ["heading", "tile", "tile", "heading", "entities", "history-graph"],
  );
  assert.deepEqual(climate.state_content, ["state", "current_temperature"]);
  assert.deepEqual(
    climate.features?.map((feature) => feature.type),
    ["target-temperature", "climate-hvac-modes"],
  );
  assert(!unavailable.features);
  assert.equal(unavailable.state_content, "state");
  assert.equal(history.hours_to_show, 12);
  assert.deepEqual(readings.entities, history.entities);
  for (const id of [
    climate.entity,
    unavailable.entity,
    ...history.entities.map((row) => row.entity),
  ])
    assert.match(id, /^(climate|sensor)\.harborline_example_[a-z0-9_]+$/);
  assert.doesNotMatch(source, /custom:|card_mod|theme:/);
});
