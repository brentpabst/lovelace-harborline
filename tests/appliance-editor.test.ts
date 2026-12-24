import assert from "node:assert/strict";
import { test } from "node:test";

type ApplianceCardClass = {
  getConfigForm(config?: Record<string, unknown>): {
    schema: Array<{
      name: string;
      required?: boolean;
      selector?: object;
      schema?: Array<{ name: string; selector: object }>;
    }>;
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
const card = registry.get("harborline-appliances");
assert(card);

test("appliance editor starts with kind and device and retains the explicit legacy status selector", () => {
  const { schema } = card.getConfigForm();
  assert.deepEqual(
    schema.map(({ name }) => name),
    [
      "kind",
      "device",
      "entity",
      "title",
      "icon",
      "cycle_mapping",
      "supplies",
      "controls",
    ],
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
            { value: "vacuum", label: "Vacuum" },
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

test("appliance editor exposes every supported optional mapping and keeps command domains explicit", () => {
  const form = card.getConfigForm();
  const field = (name: string) =>
    form.schema.find((item) => item.name === name);
  assert.deepEqual(
    field("cycle_mapping")?.schema?.map((item) => item.name),
    [
      "phase_entity",
      "program_entity",
      "completed_entity",
      "start_entity",
      "remaining_entity",
      "end_entity",
      "elapsed_entity",
      "water_entity",
      "energy_entity",
      "time_zone",
    ],
  );
  assert.deepEqual(
    field("supplies")?.schema?.map((item) => item.name),
    ["rinse_aid", "powerdisk"],
  );
  assert.deepEqual(
    field("controls")?.schema?.map((item) => [item.name, item.selector]),
    [
      ["course", { entity: { filter: [{ domain: "select" }] } }],
      ["start", { entity: { filter: [{ domain: "button" }] } }],
      ["pause", { entity: { filter: [{ domain: "button" }] } }],
    ],
  );
  assert(
    !form.schema.some((item) => item.name === "grid_options"),
    "Leave native layout in HA",
  );
});

test("device-first schema filters dishwasher devices and shows only type-relevant advanced fields", () => {
  const dishwasher = card.getConfigForm({
    kind: "dishwasher",
    device: "fictional",
  }).schema;
  assert.deepEqual(
    dishwasher.find(({ name }) => name === "device"),
    {
      name: "device",
      selector: {
        device: { entity: [{ domain: "sensor", integration: "miele" }] },
      },
    },
  );
  assert.equal(
    dishwasher.find(({ name }) => name === "entity")?.required,
    undefined,
  );
  assert(dishwasher.some(({ name }) => name === "supplies"));
  assert(!dishwasher.some(({ name }) => name === "controls"));
  assert(
    !dishwasher
      .find(({ name }) => name === "cycle_mapping")
      ?.schema?.some(({ name }) => name === "completed_entity"),
  );
  const washer = card.getConfigForm({
    kind: "washer",
    device: "fictional",
  }).schema;
  assert(!washer.some(({ name }) => name === "supplies"));
  assert(washer.some(({ name }) => name === "controls"));
  assert(
    !washer
      .find(({ name }) => name === "cycle_mapping")
      ?.schema?.some(({ name }) => name === "water_entity"),
  );
});

test("vacuum editor selects vacuum devices and telemetry, not laundry commands", () => {
  const form = card.getConfigForm({ kind: "vacuum", device: "fictional" });
  assert.deepEqual(
    form.schema.find(({ name }) => name === "device")?.selector,
    { device: { entity: [{ domain: "vacuum" }] } },
  );
  assert.deepEqual(
    form.schema.find(({ name }) => name === "entity")?.selector,
    { entity: { filter: [{ domain: "vacuum" }] } },
  );
  assert(form.schema.some(({ name }) => name === "vacuum_telemetry"));
  assert.deepEqual(
    form.schema
      .find(({ name }) => name === "vacuum_controls")
      ?.schema?.map(({ name, selector }) => [name, selector]),
    [
      ["cleaning", { boolean: {} }],
      ...["empty_dustbin", "wash_mop", "dry_mop"].map((name) => [
        name,
        { entity: { filter: [{ domain: "button" }] } },
      ]),
    ],
  );
  assert(
    !form.schema.some(({ name }) =>
      ["controls", "cycle_mapping", "supplies"].includes(name),
    ),
  );
});
