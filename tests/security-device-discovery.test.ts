import assert from "node:assert/strict";
import { test } from "node:test";
import type { HomeAssistant } from "../src/types.js";

Object.defineProperties(globalThis, {
  HTMLElement: { value: class {} },
  window: { value: {} },
  customElements: {
    value: {
      get: () => undefined,
      define: () => undefined,
    },
  },
});

const { discoverCameraEntries } = (await import(
  new URL("../dist/features/security-cameras.mjs", import.meta.url).href
)) as {
  discoverCameraEntries(
    config: { cameras: Array<{ device?: string; entity?: string }> },
    hass?: HomeAssistant,
  ): {
    unresolved: number;
    entries: Array<{
      entity: string;
      motion: string[];
      detections: Array<{ entity: string; priority: number }>;
    }>;
  };
};
const { discoverActivitySources } = (await import(
  new URL("../dist/features/activity.mjs", import.meta.url).href
)) as {
  discoverActivitySources(
    items: unknown,
    hass?: HomeAssistant,
  ): { unresolved: number; sources: Array<{ entity: string; label: string }> };
};
const {
  resolveSecurityConfig,
  explicitSecurityTarget,
  createHomeSecurityCard,
} = (await import(
  new URL("../dist/features/home-security.mjs", import.meta.url).href
)) as {
  resolveSecurityConfig(
    config: object,
    hass?: HomeAssistant,
  ): { alarm: string; groups: Record<string, Array<{ entity: string }>> };
  explicitSecurityTarget(
    entity: string | undefined,
    row: string | object | undefined,
    hass?: HomeAssistant,
  ): boolean;
  createHomeSecurityCard(deps: object): new () => {
    setConfig(config: object): void;
    hass: HomeAssistant;
    canControl(kind: string, id: string): boolean;
  };
};

const fixture = (): HomeAssistant => {
  const entityRows = [
    ["camera.harborline_example_renamed_a", "camera-a", "idle", {}],
    ["camera.harborline_example_renamed_b", "camera-b", "idle", {}],
    [
      "binary_sensor.harborline_example_movement",
      "camera-a",
      "off",
      { device_class: "motion" },
    ],
    [
      "event.harborline_example_visitor",
      "camera-a",
      "2026-01-01T00:00:00Z",
      { event_types: ["ring"], device_class: "doorbell" },
    ],
    [
      "event.harborline_example_detection",
      "camera-b",
      "2026-01-01T00:00:00Z",
      { event_types: ["person", "vehicle"] },
    ],
    ["alarm_control_panel.harborline_example_panel", "alarm-a", "disarmed", {}],
    ["lock.harborline_example_renamed_lock", "device-lock", "unlocked", {}],
    [
      "binary_sensor.harborline_example_renamed_contact",
      "door-a",
      "off",
      { device_class: "door" },
    ],
    [
      "binary_sensor.harborline_example_wrong_class",
      "door-a",
      "off",
      { device_class: "motion" },
    ],
    [
      "cover.harborline_example_window_shade",
      "door-a",
      "open",
      { device_class: "shade" },
    ],
    [
      "binary_sensor.harborline_example_renamed_window",
      "window-a",
      "off",
      { device_class: "window" },
    ],
  ] as const;
  return {
    entities: Object.fromEntries(
      entityRows.map(([entity_id, device_id]) => [
        entity_id,
        { entity_id, device_id },
      ]),
    ),
    states: Object.fromEntries(
      entityRows.map(([id, , state, attributes]) => [
        id,
        { state, attributes },
      ]),
    ),
  };
};

test("camera device reassignment discovers renamed stream and only qualified own motion/detections", () => {
  const hass = fixture();
  const original = Object.freeze({
    cameras: [Object.freeze({ device: "camera-a" })],
  });
  const a = discoverCameraEntries(original, hass);
  assert.equal(a.unresolved, 0);
  assert.equal(a.entries[0].entity, "camera.harborline_example_renamed_a");
  assert.deepEqual(a.entries[0].motion, [
    "binary_sensor.harborline_example_movement",
  ]);
  assert.equal(
    a.entries[0].detections[0].entity,
    "event.harborline_example_visitor",
  );
  assert.equal(a.entries[0].detections[0].priority, 3);
  const b = discoverCameraEntries({ cameras: [{ device: "camera-b" }] }, hass);
  assert.equal(b.entries[0].entity, "camera.harborline_example_renamed_b");
  assert.deepEqual(b.entries[0].motion, []);
  assert.equal(
    b.entries[0].detections[0].entity,
    "event.harborline_example_detection",
  );
  assert.equal(b.entries[0].detections[0].priority, 2);
  assert.deepEqual(original.cameras, [{ device: "camera-a" }]);
});

test("camera ambiguity, registry absence, and cross-device explicit overrides do not infer unrelated detectors", () => {
  const hass = fixture();
  hass.entities!["camera.harborline_example_stream_two"] = {
    entity_id: "camera.harborline_example_stream_two",
    device_id: "camera-a",
  };
  hass.states["camera.harborline_example_stream_two"] = {
    state: "unavailable",
    attributes: {},
  };
  assert.deepEqual(
    discoverCameraEntries({ cameras: [{ device: "camera-a" }] }, hass),
    { entries: [], unresolved: 1 },
  );
  assert.deepEqual(
    discoverCameraEntries(
      { cameras: [{ device: "camera-a" }] },
      { states: hass.states },
    ),
    { entries: [], unresolved: 1 },
  );
  const manual = discoverCameraEntries(
    {
      cameras: [
        { device: "camera-a", entity: "camera.harborline_example_renamed_b" },
      ],
    },
    hass,
  );
  assert.equal(manual.entries[0].entity, "camera.harborline_example_renamed_b");
  assert.deepEqual(manual.entries[0].motion, []);
  assert.deepEqual(manual.entries[0].detections, []);
});

test("alarm/group discovery excludes unrelated roles and preserves explicit overrides without granting commands", () => {
  const hass = fixture();
  const original = {
    alarm_device: "alarm-a",
    groups: {
      locks: [{ device: "device-lock" }],
      doors: [{ device: "door-a" }],
      windows: [{ device: "window-a" }],
    },
  };
  const resolved = resolveSecurityConfig(original, hass);
  assert.equal(resolved.alarm, "alarm_control_panel.harborline_example_panel");
  assert.equal(
    resolved.groups.doors[0].entity,
    "binary_sensor.harborline_example_renamed_contact",
  );
  assert.equal(
    resolved.groups.windows[0].entity,
    "binary_sensor.harborline_example_renamed_window",
  );
  assert.equal(
    resolved.groups.locks[0].entity,
    "lock.harborline_example_renamed_lock",
  );
  assert.equal(
    explicitSecurityTarget(
      resolved.groups.locks[0].entity,
      original.groups.locks[0],
      hass,
    ),
    false,
  );
  assert.equal(
    explicitSecurityTarget(
      resolved.groups.locks[0].entity,
      { device: "device-lock", entity: resolved.groups.locks[0].entity },
      hass,
    ),
    true,
  );
  assert.equal(
    explicitSecurityTarget(
      resolved.groups.locks[0].entity,
      { device: "door-a", entity: resolved.groups.locks[0].entity },
      hass,
    ),
    false,
  );
  assert.equal(
    explicitSecurityTarget(
      resolved.groups.locks[0].entity,
      resolved.groups.locks[0].entity,
      hass,
    ),
    true,
  );
});

test("timeline chooses only role-qualified unique entity with fallback label and reports ambiguity", () => {
  const hass = fixture();
  const config = [
    { role: "doorbell", device: "camera-a" },
    { role: "smart", device: "camera-b" },
  ];
  const result = discoverActivitySources(config, hass);
  assert.deepEqual(
    result.sources.map((row) => row.entity),
    ["event.harborline_example_visitor", "event.harborline_example_detection"],
  );
  assert.equal(result.unresolved, 0);
  assert.equal(
    discoverActivitySources([{ role: "doorbell", device: "camera-b" }], hass)
      .unresolved,
    1,
  );
  assert.equal(
    discoverActivitySources([{ role: "doorbell", device: "camera-a" }], {
      states: hass.states,
    }).unresolved,
    1,
  );
  const extra = [
    [
      "cover.harborline_example_garage",
      "garage-a",
      "open",
      { device_class: "garage" },
    ],
    [
      "event.harborline_example_package",
      "package-a",
      "2026-01-01T00:00:00Z",
      { event_types: ["package"] },
    ],
  ] as const;
  for (const [entity_id, device_id, state, attributes] of extra) {
    hass.entities![entity_id] = { entity_id, device_id };
    hass.states[entity_id] = { state, attributes };
  }
  const otherRoles = discoverActivitySources(
    [
      { role: "alarm", device: "alarm-a" },
      { role: "lock", device: "device-lock" },
      { role: "door", device: "door-a" },
      { role: "window", device: "window-a" },
      { role: "garage", device: "garage-a" },
      { role: "package", device: "package-a" },
      { role: "motion", device: "camera-a" },
    ],
    hass,
  );
  assert.equal(otherRoles.unresolved, 0);
  assert.deepEqual(
    otherRoles.sources.map((row) => row.entity),
    [
      "alarm_control_panel.harborline_example_panel",
      "lock.harborline_example_renamed_lock",
      "binary_sensor.harborline_example_renamed_contact",
      "binary_sensor.harborline_example_renamed_window",
      "cover.harborline_example_garage",
      "event.harborline_example_package",
      "binary_sensor.harborline_example_movement",
    ],
  );
  const legacy = discoverActivitySources([
    {
      entity: "lock.harborline_example_renamed_lock",
      role: "lock",
      label: "Demo",
    },
  ]);
  assert.equal(legacy.sources[0].label, "Demo");
});

test("device-only and stale safety targets cannot enable lock or garage commands", () => {
  const hass = fixture();
  hass.callService = async <T>() => {
    throw new Error("No hardware calls allowed") as T;
  };
  class Base {
    cfg: Record<string, unknown> = {};
    current?: HomeAssistant;
    dialog = { addEventListener() {} };
    setConfig(cfg: Record<string, unknown>) {
      this.cfg = cfg;
    }
    set hass(value: HomeAssistant | undefined) {
      this.current = value;
    }
    get hass() {
      return this.current;
    }
    entity(id: string) {
      return this.current?.states[id];
    }
    state(id: string) {
      return this.entity(id)?.state;
    }
  }
  const Security = createHomeSecurityCard({
    Base,
    html: String,
    entityId: (id: unknown, domain: string) =>
      typeof id === "string" && id.startsWith(domain + "."),
  });
  const card = new Security();
  card.hass = hass;
  const lock = "lock.harborline_example_renamed_lock";
  const door = "binary_sensor.harborline_example_renamed_contact";
  card.setConfig({ groups: { locks: [{ device: "device-lock" }] } });
  assert.equal(card.canControl("lock", lock), false);
  card.setConfig({ groups: { locks: [{ device: "door-a", entity: lock }] } });
  assert.equal(card.canControl("lock", lock), false);
  card.setConfig({
    groups: {
      locks: [{ device: "device-lock", entity: lock }],
      doors: [{ device: "wrong-door", entity: door, lock }],
    },
  });
  assert.equal(
    card.canControl("lock", lock),
    false,
    "Stale contact pair remains a safety guard",
  );
  card.setConfig({
    groups: {
      locks: [{ device: "device-lock", entity: lock }],
      doors: [{ device: "door-a", entity: door, lock }],
    },
  });
  assert.equal(card.canControl("lock", lock), true);
  hass.states[door]!.state = "on";
  assert.equal(card.canControl("lock", lock), false);
  const garage = "cover.harborline_example_renamed_garage";
  const obstacle = "binary_sensor.harborline_example_obstruction";
  hass.entities![garage] = { entity_id: garage, device_id: "garage-a" };
  hass.entities![obstacle] = { entity_id: obstacle, device_id: "unrelated" };
  hass.states[garage] = {
    state: "open",
    attributes: { device_class: "garage", supported_features: 2 },
  };
  hass.states[obstacle] = { state: "off", attributes: {} };
  card.setConfig({
    groups: {
      doors: [{ device: "garage-a", entity: garage, obstruction: obstacle }],
    },
  });
  assert.equal(
    card.canControl("close", garage),
    false,
    "An unrelated obstruction cannot release a garage",
  );
  hass.entities![obstacle]!.device_id = "garage-a";
  assert.equal(card.canControl("close", garage), true);
  hass.states[obstacle]!.state = "unknown";
  assert.equal(card.canControl("close", garage), false);
});

test("timeline infers only a unique compatible source role, requiring no saved override or label", () => {
  const hass = fixture();
  const inferred = discoverActivitySources([{ device: "device-lock" }], hass);
  assert.equal(inferred.unresolved, 0);
  assert.equal(
    inferred.sources[0].entity,
    "lock.harborline_example_renamed_lock",
  );
  const explicit = discoverActivitySources(
    [{ entity: "lock.harborline_example_renamed_lock" }],
    hass,
  );
  assert.equal(explicit.unresolved, 0);
  assert.equal(
    explicit.sources[0].label,
    "lock.harborline_example_renamed_lock",
  );
  assert.equal(
    discoverActivitySources([{ device: "camera-a" }], hass).unresolved,
    1,
  );
  assert.equal(
    discoverActivitySources([{ device: "door-a" }], { states: hass.states })
      .unresolved,
    1,
  );
  assert.equal(
    discoverActivitySources(
      [{ entity: "binary_sensor.harborline_example_renamed_contact" }],
      hass,
    ).unresolved,
    0,
  );
  assert.equal(
    discoverActivitySources(
      [{ entity: "binary_sensor.harborline_example_renamed_contact" }],
      { states: hass.states },
    ).unresolved,
    1,
  );
  assert.equal(
    discoverActivitySources(
      [{ role: "lock", entity: "lock.harborline_example_renamed_lock" }],
      hass,
    ).sources[0].label,
    "lock.harborline_example_renamed_lock",
  );
});
