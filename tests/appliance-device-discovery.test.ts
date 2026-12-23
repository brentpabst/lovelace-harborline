import assert from "node:assert/strict";
import { test } from "node:test";
import type { HomeAssistant, EntityState } from "../src/types.js";
import type {
  ApplianceConfig,
  ApplianceStates,
  Mode,
  SheetControls,
} from "../src/features/appliance-types.js";

const cards = new Map<string, CustomElementConstructor>();
Object.defineProperties(globalThis, {
  HTMLElement: { configurable: true, value: class {} },
  window: { configurable: true, value: {} },
  customElements: {
    configurable: true,
    value: {
      get: (name: string) => cards.get(name),
      define: (name: string, card: CustomElementConstructor) =>
        cards.set(name, card),
    },
  },
});

const {
  resolveApplianceConfig,
  describeApplianceConfig,
  applianceEditorCommit,
  sheetControls,
  applianceState,
} = (await import(
  new URL("../dist/features/appliances.mjs", import.meta.url).href
)) as {
  resolveApplianceConfig(
    config: ApplianceConfig,
    hass?: HomeAssistant,
  ): ApplianceConfig;
  describeApplianceConfig(
    config: Record<string, unknown>,
    hass?: HomeAssistant,
  ): string[];
  applianceEditorCommit(context: {
    original: Record<string, unknown>;
    next: Record<string, unknown>;
  }): Record<string, unknown>;
  sheetControls(
    c: ApplianceConfig,
    v: { mode: Mode },
    states: ApplianceStates,
  ): SheetControls;
  applianceState(
    c: ApplianceConfig,
    states: ApplianceStates,
    now?: number,
  ): {
    mode: Mode;
    eta: string;
    phase: string;
    runningDetails: { label: string; value: string }[];
  };
};

type Zone = {
  device?: string;
  entity?: string;
  label?: string;
  controlAllowed?: boolean;
};
const { resolveClimateZones } = (await import(
  new URL("../dist/features/climate.mjs", import.meta.url).href
)) as {
  resolveClimateZones(zones: Zone[], hass?: HomeAssistant): Zone[];
};

function fixture() {
  const hass: HomeAssistant = {
    states: {},
    entities: {},
    devices: {},
  };
  const add = (
    id: string,
    device: string,
    state: string,
    attrs: Record<string, unknown> = {},
    metadata: { platform?: string; translation_key?: string } = {},
  ) => {
    hass.states[id] = { state, attributes: attrs } as EntityState;
    hass.entities![id] = { entity_id: id, device_id: device, ...metadata };
  };
  for (const device of [
    "wash-a",
    "wash-b",
    "dryer-a",
    "dish-a",
    "dish-b",
    "thermo-a",
    "thermo-b",
  ])
    hass.devices![device] = {
      id: device,
      model: device.startsWith("dish") ? "Dishwasher" : "Fictional",
    };
  const washerStatus = {
    run_state: "idle",
    current_course: "normal",
    water_temp: "warm",
    remote_start: "on",
  };
  add("sensor.fictional_renamed", "wash-a", "on", washerStatus);
  add("sensor.fictional_alpha", "wash-b", "on", washerStatus);
  add("sensor.fictional_laundry", "dryer-a", "on", {
    run_state: "drying",
    current_course: "normal",
    dry_level: "normal",
  });
  // Same device, misleading name: unrelated child does not satisfy the aggregate contract.
  add("sensor.fictional_renamed_washer_status", "wash-a", "off", {
    friendly_name: "Washer status",
  });
  add("sensor.fictional_remaining", "wash-a", "35", {
    unit_of_measurement: "min",
  });
  add("button.fictional_same_start", "wash-a", "unknown");
  add("button.fictional_wrong_start", "wash-b", "unknown");
  add("sensor.fictional_explicit_phase", "wash-b", "idle");
  const m = (
    id: string,
    device: string,
    role: string,
    state: string,
    attrs: Record<string, unknown> = {},
  ) =>
    add(id, device, state, attrs, { platform: "miele", translation_key: role });
  m("sensor.fictional_x", "dish-a", "status", "in_use");
  m("sensor.fictional_y", "dish-a", "program_phase", "main_dishwash");
  m("sensor.fictional_z", "dish-a", "program_id", "normal");
  m("sensor.fictional_timer", "dish-a", "remaining_time", "1.5", {
    device_class: "duration",
    unit_of_measurement: "h",
  });
  m("sensor.fictional_delayed_duration", "dish-a", "start_time", "10", {
    device_class: "duration",
    unit_of_measurement: "min",
  });
  m("sensor.fictional_timestamp", "dish-a", "start", "2026-01-01T12:00:00Z", {
    device_class: "timestamp",
  });
  m("sensor.fictional_water", "dish-a", "water_consumption", "2", {
    device_class: "water",
    unit_of_measurement: "L",
  });
  m("sensor.fictional_rinse", "dish-a", "rinse_aid_level", "60", {
    unit_of_measurement: "%",
  });
  m("sensor.fictional_disk", "dish-a", "power_disk_level", "32", {
    unit_of_measurement: "%",
  });
  m("sensor.fictional_other", "dish-b", "status", "off");
  const climateAttrs = {
    current_temperature: 68,
    temperature: 70,
    min_temp: 50,
    max_temp: 80,
    hvac_modes: ["off", "heat"],
    supported_features: 1,
  };
  add("climate.fictional_blue", "thermo-a", "heat", climateAttrs);
  add("climate.fictional_green", "thermo-b", "heat", climateAttrs);
  return { hass, add };
}

test("washer and dryer bind renamed status by capability, not guessed names, without authoring command targets", () => {
  const { hass } = fixture();
  const original: ApplianceConfig = { kind: "washer", device: "wash-a" };
  const first = resolveApplianceConfig(original, hass);
  assert.equal(first.entity, "sensor.fictional_renamed");
  assert.equal(first.title, "Washer");
  assert.equal(first.controls, undefined);
  assert.equal(first.phase_entity, undefined);
  assert.deepEqual(original, { kind: "washer", device: "wash-a" });
  const switched = resolveApplianceConfig(
    { ...original, device: "wash-b" },
    hass,
  );
  assert.equal(switched.entity, "sensor.fictional_alpha");
  assert.equal(
    resolveApplianceConfig({ kind: "dryer", device: "dryer-a" }, hass).entity,
    "sensor.fictional_laundry",
  );
  assert.equal(
    resolveApplianceConfig({ kind: "dryer", device: "wash-a" }, hass).entity,
    undefined,
  );
});

test("dishwasher read-only device roles follow exact platform key and units, never confuse delay duration with timestamp", () => {
  const { hass } = fixture();
  const authored: ApplianceConfig = { kind: "dishwasher", device: "dish-a" };
  const current = resolveApplianceConfig(authored, hass);
  for (const [key, value] of Object.entries({
    entity: "sensor.fictional_x",
    phase_entity: "sensor.fictional_y",
    program_entity: "sensor.fictional_z",
    remaining_entity: "sensor.fictional_timer",
    start_entity: "sensor.fictional_timestamp",
    water_entity: "sensor.fictional_water",
  }))
    assert.equal(current[key as keyof ApplianceConfig], value);
  assert.deepEqual(current.supplies, {
    rinse_aid: "sensor.fictional_rinse",
    powerdisk: "sensor.fictional_disk",
  });
  assert.equal(current.controls, undefined);
  hass.states["sensor.fictional_timer"]!.last_changed = "2026-01-01T12:00:00Z";
  const card = applianceState(
    current,
    hass.states,
    Date.parse("2026-01-01T12:30:00Z"),
  );
  assert.equal(card.mode, "running");
  assert.equal(card.eta, "1h 00m"); // 1.5 hours reported 30 minutes ago
  assert.equal(card.phase, "Cleaning");
  assert(
    card.runningDetails.some(
      (detail) => detail.label === "Used" && detail.value === "2 L",
    ),
  );
  const switched = resolveApplianceConfig(
    { ...authored, device: "dish-b" },
    hass,
  );
  assert.equal(switched.entity, "sensor.fictional_other");
  assert.equal(switched.phase_entity, undefined);
  assert.equal(switched.supplies, undefined);
  assert.equal(switched.remaining_entity, undefined);
});

test("ambiguous, unavailable, absent or unregistered status does not fall back to another device", () => {
  const { hass, add } = fixture();
  const config: ApplianceConfig = { kind: "washer", device: "wash-a" };
  add("sensor.fictional_duplicate", "wash-a", "unavailable", {
    run_state: "idle",
    current_course: "normal",
    water_temp: "warm",
  });
  assert.equal(resolveApplianceConfig(config, hass).entity, undefined);
  delete hass.entities!["sensor.fictional_duplicate"];
  hass.states["sensor.fictional_renamed"]!.state = "unavailable";
  assert.equal(resolveApplianceConfig(config, hass).entity, undefined);
  assert.equal(
    resolveApplianceConfig(config, { states: hass.states }).entity,
    undefined,
  );
  assert.equal(
    resolveApplianceConfig(
      { ...config, entity: "sensor.fictional_alpha" },
      hass,
    ).entity,
    "sensor.fictional_alpha",
  );
  const legacy = {
    kind: "washer",
    entity: "sensor.fictional_renamed",
  } as const;
  assert.deepEqual(
    resolveApplianceConfig(legacy, { states: hass.states }),
    legacy,
  );
});

test("device-first appliance control bindings remain explicit and require same-device evidence", () => {
  const { hass } = fixture();
  const base: ApplianceConfig = {
    kind: "washer",
    device: "wash-a",
    controls: { start: "button.fictional_same_start" },
  };
  const configured = resolveApplianceConfig(base, hass);
  assert.equal(
    sheetControls(configured, { mode: "idle" }, hass.states).target,
    "button.fictional_same_start",
  );
  for (const changed of [
    { ...base, device: "wash-b" },
    { ...base, controls: { start: "button.fictional_wrong_start" } },
    { ...base, phase_entity: "sensor.fictional_explicit_phase" },
    { ...base, entity: "sensor.fictional_alpha" },
  ]) {
    const current = resolveApplianceConfig(changed, hass);
    assert.equal(current.controls, undefined);
    assert.deepEqual(sheetControls(current, { mode: "idle" }, hass.states), {});
  }
  assert.equal(
    resolveApplianceConfig(base, { states: hass.states }).controls,
    undefined,
  );
  // Read overrides stay authored; moving device/kind alone never keeps command bindings.
  const next = {
    ...base,
    device: "wash-b",
    phase_entity: "sensor.fictional_explicit_phase",
    arbitrary_setting: "retained",
  };
  const authoredChanged = applianceEditorCommit({
    original: { ...base },
    next,
  });
  assert.equal(authoredChanged.controls, undefined);
  assert.equal(authoredChanged.phase_entity, next.phase_entity);
  assert.equal(authoredChanged.arbitrary_setting, "retained");
  assert.deepEqual(
    applianceEditorCommit({
      original: { ...base },
      next: { ...base, title: "Changed" },
    }).controls,
    base.controls,
  );
});

test("climate zone resolution is independent per device and explicit override, and stale control IDs fail closed", async () => {
  const { hass, add } = fixture();
  const zones: Zone[] = [
    { device: "thermo-a" },
    { device: "thermo-b" },
    { entity: "climate.fictional_blue" },
  ];
  assert.deepEqual(
    resolveClimateZones(zones, hass).map((z) => [z.entity, z.controlAllowed]),
    [
      ["climate.fictional_blue", true],
      ["climate.fictional_green", true],
      ["climate.fictional_blue", true],
    ],
  );
  const stale = resolveClimateZones(
    [{ device: "thermo-b", entity: "climate.fictional_blue" }],
    hass,
  )[0];
  assert.equal(stale.entity, "climate.fictional_blue");
  assert.equal(stale.controlAllowed, false);
  add("climate.fictional_duplicate", "thermo-a", "unavailable");
  assert.equal(
    resolveClimateZones([{ device: "thermo-a" }], hass)[0].entity,
    undefined,
  );
  assert.equal(
    resolveClimateZones(
      [{ device: "thermo-a", entity: "climate.fictional_blue" }],
      hass,
    )[0].controlAllowed,
    true,
  );
  assert.equal(
    resolveClimateZones(
      [{ device: "thermo-a", entity: "climate.fictional_blue" }],
      { states: hass.states },
    )[0].controlAllowed,
    false,
  );

  // Click command entry point with a stale target. Its fresh registry check must return before touching service.
  const proto = cards.get("harborline-ui-home-desktop-climate")!.prototype as {
    command(
      this: object,
      id: string,
      kind: string,
      target: string,
    ): Promise<void>;
  };
  let calls = 0;
  const runtime = {
    pending: new Map(),
    resolvedZones: () => [stale],
    zone: () => {
      throw Error("stale entity reached zone");
    },
    hass: {
      callService: async () => {
        calls++;
      },
    },
  };
  await proto.command.call(
    runtime,
    "climate.fictional_blue",
    "temperature",
    "up",
  );
  assert.equal(calls, 0);
});

test("legacy dishwasher discovers only consumables without modifying authored bindings", () => {
  const { hass, add } = fixture();
  const legacy: ApplianceConfig = {
    kind: "dishwasher",
    entity: "sensor.fictional_x",
    controls: { start: "button.fictional_same_start" },
    phase_entity: "sensor.fictional_explicit_phase",
  };
  const resolved = resolveApplianceConfig(legacy, hass);
  assert.deepEqual(resolved, {
    ...legacy,
    supplies: {
      rinse_aid: "sensor.fictional_rinse",
      powerdisk: "sensor.fictional_disk",
    },
  });
  assert.equal(legacy.supplies, undefined);
  assert.equal(resolved.device, undefined);
  assert.deepEqual(
    applianceEditorCommit({ original: { ...legacy }, next: { ...legacy } }),
    legacy,
  );
  assert(
    describeApplianceConfig({ ...legacy }, hass).includes(
      "Rinse aid: sensor.fictional_rinse (from device)",
    ),
  );
  const explicit = {
    ...legacy,
    supplies: { rinse_aid: "sensor.fictional_other" },
  };
  assert.equal(
    resolveApplianceConfig(explicit, hass).supplies?.rinse_aid,
    explicit.supplies.rinse_aid,
  );
  hass.states["sensor.fictional_disk"]!.state = "unavailable";
  add(
    "sensor.fictional_duplicate_rinse",
    "dish-a",
    "unavailable",
    { unit_of_measurement: "%" },
    { platform: "miele", translation_key: "rinse_aid_level" },
  );
  assert.deepEqual(resolveApplianceConfig(legacy, hass), legacy);
  assert.deepEqual(resolveApplianceConfig(explicit, hass), explicit);
  delete hass.entities!["sensor.fictional_duplicate_rinse"];
  delete hass.devices!["dish-a"];
  assert.deepEqual(resolveApplianceConfig(legacy, hass), legacy);
  assert.deepEqual(
    resolveApplianceConfig(legacy, { states: hass.states }),
    legacy,
  );
  assert.deepEqual(
    resolveApplianceConfig({ ...legacy, entity: "sensor.fictional_y" }, hass),
    { ...legacy, entity: "sensor.fictional_y" },
  );
});
