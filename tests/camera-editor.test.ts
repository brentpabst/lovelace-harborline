import assert from "node:assert/strict";
import { test } from "node:test";
import { parse, stringify } from "yaml";

type CameraCardClass = {
  prototype: { getGridOptions(): unknown };
  getStubConfig(
    hass: object,
    entities?: string[],
    fallback?: string[],
  ): unknown;
  getConfigForm(): {
    schema: Array<{ name: string; required?: boolean; selector: object }>;
    assertConfig(config: object): void;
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
  assert.deepEqual(
    form.schema.find(({ name }) => name === "cameras"),
    {
      name: "cameras",
      required: true,
      selector: { entity: { filter: [{ domain: "camera" }], multiple: true } },
    },
  );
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

test("camera editor accepts simple configs without changing other fields", () => {
  const original = Object.freeze({
    type: "custom:harborline-security-cameras",
    cameras: Object.freeze(["camera.demo_patio"]),
    auto_select: false,
    grid_options: Object.freeze({ columns: 6 }),
    example_metadata: Object.freeze({ keep: true }),
  });
  const form = card.getConfigForm();
  form.assertConfig(original);
  const saved = { ...original, title: "Patio" };
  const reopened = parse(stringify(saved));
  form.assertConfig(reopened);
  assert.deepEqual(reopened, saved);
  assert.throws(
    () => form.assertConfig({ cameras: ["sensor.demo"] }),
    /YAML editor/,
  );
});

test("legacy object bindings stay in YAML rather than being lossy in a flat picker", () => {
  const legacy = {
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
  const serialized = stringify(legacy);
  assert.throws(() => card.getConfigForm().assertConfig(legacy), /YAML editor/);
  assert.equal(stringify(legacy), serialized);
  assert.deepEqual(parse(serialized), legacy);
});
