import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { expectedPickerNames } from "./picker-contract.ts";
import { standaloneArtifacts } from "../scripts/package-card.ts";

type Editable = {
  getConfigForm?: () => {
    schema: Array<{ name: string; schema?: unknown[]; selector?: object }>;
  };
  getConfigElement?: () => HTMLElement;
};
test("every registered Harborline card and compatibility presentation has a visual editor", async () => {
  const elements = new Map<string, Editable>();
  const cards: { type: string; name: string; description?: string }[] = [];
  Object.defineProperties(globalThis, {
    HTMLElement: { configurable: true, value: class {} },
    window: { configurable: true, value: { customCards: cards } },
    customCards: { configurable: true, value: cards },
    document: { configurable: true, value: { getElementById: () => true } },
    customElements: {
      configurable: true,
      value: {
        get: (name: string) => elements.get(name),
        define: (name: string, value: Editable) => elements.set(name, value),
        whenDefined: (name: string) => Promise.resolve(elements.get(name)),
      },
    },
  });
  await import(new URL("../dist/harborline.js", import.meta.url).href);
  const expected = new Set(standaloneArtifacts.map((artifact) => artifact.tag));
  assert.equal(expected.size, 18);
  assert.deepEqual(
    [...new Set(cards.map((entry) => entry.type))].sort(),
    [...expected].sort(),
  );
  assert.equal(cards.length, expected.size);
  assert.deepEqual(
    Object.fromEntries(cards.map((card) => [card.type, card.name])),
    expectedPickerNames,
  );
  assert.equal(new Set(cards.map((card) => card.name)).size, 18);
  assert.deepEqual(
    [...elements.keys()]
      .filter(
        (tag) =>
          tag.startsWith("harborline-") &&
          tag !== "harborline-normalized-editor",
      )
      .sort(),
    [...expected].sort(),
  );
  const assignmentInventory = await readFile(
    new URL("../docs/device-assignment.md", import.meta.url),
    "utf8",
  );
  const shellInventory = await readFile(
    new URL("../docs/card-shell-contract.md", import.meta.url),
    "utf8",
  );
  for (const tag of expected) {
    assert(
      shellInventory.includes("`" + tag + "`"),
      "CardShell role is not documented: " + tag,
    );
    assert(
      assignmentInventory.includes("`" + tag + "`"),
      "Device assignment model is not documented: " + tag,
    );
    const picker = cards.find((card) => card.type === tag);
    assert(
      picker?.name.trim() && picker.description?.trim(),
      "Missing picker name or description: " + tag,
    );
    const type = elements.get(tag);
    assert(type, "Missing registered card: " + tag);
    assert(
      typeof type.getConfigForm === "function" ||
        typeof type.getConfigElement === "function",
      "YAML-only card: " + tag,
    );
    if (tag === "harborline-card")
      assert.equal(
        typeof type.getConfigForm,
        "function",
        "The generic editor is discoverable by the same schema tooling",
      );
    if (type.getConfigForm)
      assert(type.getConfigForm().schema.length > 0, "Empty editor: " + tag);
    if (tag === "harborline-air-quality") {
      assert.equal(type.getConfigForm!().schema[0].name, "aqi_entity");
      assert.deepEqual(
        type.getConfigForm!().schema.map((node) => node.name),
        ["aqi_entity", "advanced"],
      );
      const { airQualityEditorCommit } = await import(
        new URL("../dist/features/air-quality-card.mjs", import.meta.url).href
      );
      assert.deepEqual(
        airQualityEditorCommit({
          original: {},
          next: { aqi_entity: "sensor.fixture_aqi" },
        }),
        { aqi_entity: "sensor.fixture_aqi", aqi_standard: "us" },
      );
      assert.deepEqual(
        airQualityEditorCommit({
          original: { aqi_entity: "sensor.fixture_aqi" },
          next: { aqi_entity: "sensor.fixture_aqi", show_source: false },
        }),
        { aqi_entity: "sensor.fixture_aqi", show_source: false },
      );
    }
    if (tag === "harborline-header") {
      const schema = type.getConfigForm!().schema.flatMap(
        (node) => node.schema ?? [node],
      ) as ReturnType<NonNullable<Editable["getConfigForm"]>>["schema"];
      const alignment = schema.find(({ name }) => name === "status_alignment")!;
      const alignmentChoices = (
        alignment.selector as { select: { options: { value: string }[] } }
      ).select.options.map(({ value }) => value);
      assert.deepEqual(alignmentChoices, ["center", "baseline"]);
      assert.equal(
        (alignment as { default?: unknown }).default,
        undefined,
        "Center remains runtime default",
      );

      const status = schema.find(({ name }) => name === "status_items")!;
      const fields = (
        status.selector as {
          object: {
            fields: Record<string, { selector: object; default?: unknown }>;
          };
        }
      ).object.fields;
      assert.deepEqual(fields.precision.selector, {
        number: { min: 0, max: 6, step: 1, mode: "box" },
      });
      assert.equal(
        fields.precision.default,
        undefined,
        "Raw values remain default",
      );
      assert.deepEqual(fields.suffix.selector, { text: {} });
      assert.deepEqual(fields.color_state.selector, { boolean: {} });
      assert.equal(
        fields.color_state.default,
        undefined,
        "Binary color remains opt-in",
      );
    }
  }
});
