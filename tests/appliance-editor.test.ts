import assert from "node:assert/strict";
import { test } from "node:test";
import { parse, stringify } from "yaml";

type ApplianceCardClass = {
  getConfigForm(): {
    schema: Array<{ name: string; required?: boolean; selector: object }>;
  };
  prototype: { getGridOptions(): object };
};
const registry = new Map<string, ApplianceCardClass>();
Object.defineProperties(globalThis, {
  HTMLElement: { value: class {} },
  window: { value: {} },
  customElements: {
    value: {
      get: (name: string) => registry.get(name),
      define: (name: string, card: ApplianceCardClass) =>
        registry.set(name, card),
    },
  },
});
await import(new URL("../dist/features/appliances.mjs", import.meta.url).href);
const card = registry.get("harborline-appliance-cycle-card");
assert(card);

test("appliance form requires an explicit type and status entity, without auto-binding commands", () => {
  const { schema } = card.getConfigForm();
  assert.deepEqual(
    schema.map(({ name }) => name),
    ["title", "kind", "entity"],
  );
  assert.deepEqual(
    schema.find(({ name }) => name === "entity"),
    {
      name: "entity",
      required: true,
      selector: { entity: {} },
    },
  );
  assert.deepEqual(
    schema.find(({ name }) => name === "kind"),
    {
      name: "kind",
      required: true,
      selector: {
        select: {
          mode: "list",
          options: [
            { value: "washer", label: "Washer" },
            { value: "dryer", label: "Dryer" },
            { value: "dishwasher", label: "Dishwasher" },
          ],
        },
      },
    },
  );
  assert.deepEqual(card.prototype.getGridOptions(), {
    columns: 12,
    rows: "auto",
  });
});

test("editor fields do not model advanced appliance mappings as mutable UI values", () => {
  const yaml = {
    kind: "washer",
    entity: "sensor.demo_washer",
    phase_entity: "sensor.demo_phase",
    remaining_entity: "sensor.demo_remaining",
    supplies: [{ entity: "sensor.demo_detergent" }],
    controls: { pause: { entity: "button.demo_pause" } },
    grid_options: { columns: 6 },
  };
  const schemaNames = new Set(
    card.getConfigForm().schema.map(({ name }) => name),
  );
  for (const key of [
    "phase_entity",
    "remaining_entity",
    "supplies",
    "controls",
    "grid_options",
  ])
    assert(!schemaNames.has(key));
  const reopened = parse(stringify({ ...yaml, title: "Edited fixture" }));
  assert.deepEqual(reopened, { ...yaml, title: "Edited fixture" });
});
