import assert from "node:assert/strict";
import { test } from "node:test";
import { makeDemo } from "../scripts/make-demo.ts";
import {
  isObject,
  resolveExample,
  type JsonObject,
} from "../scripts/release-model.ts";
import { compositionViews } from "./composition-fixtures.ts";
import { fixtures } from "./ha-fixtures.ts";

test("native composition fixtures preserve one logical card per arrangement", () => {
  const input = resolveExample(makeDemo());
  const before = JSON.stringify(input);
  const views = compositionViews(input);
  assert.equal(JSON.stringify(input), before, "Fixture assembly is immutable");
  assert.deepEqual(
    views.map((view) => view.path),
    [
      "fixture-home-rail",
      "fixture-home-paired",
      "fixture-weather-grid",
      "fixture-station-history-scroll",
      "fixture-home-generic",
      "fixture-home-generic-wide",
      "fixture-home-generic-no-game",
      "fixture-appliances-grid",
    ],
  );
  const placements = (view: JsonObject) => {
    assert(Array.isArray(view.sections));
    return view.sections.flatMap((section) => {
      assert(isObject(section) && Array.isArray(section.cards));
      return section.cards.filter(isObject);
    });
  };
  for (const view of views) {
    assert.equal(view.type, "sections");
    const items = placements(view);
    const bindings = items.map((item) =>
      JSON.stringify([
        item.type,
        item.title ?? item.presentation ?? item.period ?? item.kind ?? "",
      ]),
    );
    assert.equal(new Set(bindings).size, bindings.length, String(view.path));
    assert(
      items.every((item) => !item.visibility),
      "No duplicate breakpoint copy",
    );
    assert(!JSON.stringify(items).includes("$binding"));
  }
  const columns = (view: JsonObject) =>
    placements(view).map((item) => {
      assert(isObject(item.grid_options));
      return item.grid_options.columns;
    });
  assert.deepEqual(columns(views[0]), [
    "full",
    "full",
    "full",
    "full",
    "full",
    "full",
  ]);
  assert.deepEqual(columns(views[1]), ["full", 6, 6, 6, 6, "full", "full"]);
  assert.deepEqual(columns(views[2]), [
    "full",
    10,
    13,
    13,
    16,
    20,
    12,
    12,
    12,
    "full",
  ]);
  const camera = placements(views[2]).find(
    (item) =>
      item.type === "custom:harborline-card" &&
      item.content_inset === "full-bleed",
  );
  assert(
    camera && isObject(camera.card) && typeof camera.card.entity === "string",
  );
  assert(
    Object.hasOwn(fixtures(), camera.card.entity),
    "Native picture-entity needs a seeded synthetic camera, even when unavailable",
  );
  assert.deepEqual(columns(views[3]), ["full", "full", "full"]);
  assert.deepEqual(columns(views[4]), ["full", 6, 6, 6, 6]);
  assert.deepEqual(columns(views[5]), ["full", "full", "full", "full"]);
  assert.deepEqual(columns(views[6]), ["full", 6]);
  assert.deepEqual(columns(views[7]), ["full", 12, 12, 12, "full"]);
});
