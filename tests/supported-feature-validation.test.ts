import assert from "node:assert/strict";
import { test } from "node:test";
import type { DeviceRole } from "../src/device-entities.mts";
import type { HomeAssistant } from "../src/types.js";
import {
  AlarmControlPanelEntityFeature,
  CameraEntityFeature,
  ClimateEntityFeature,
  CoverEntityFeature,
  featureMaskIncludes,
  featureMaskIncludesAll,
  supportedFeaturesMask,
} from "../src/ha-supported-features.mts";

const registered = new Map<string, CustomElementConstructor>();
Object.defineProperties(globalThis, {
  HTMLElement: { configurable: true, value: class {} },
  window: { configurable: true, value: {} },
  customElements: {
    configurable: true,
    value: {
      get: (tag: string) => registered.get(tag),
      define: (tag: string, ctor: CustomElementConstructor) =>
        registered.set(tag, ctor),
    },
  },
});

const built = (file: string) =>
  new URL("../dist/" + file, import.meta.url).href;

function restoreRegisteredCustomElements() {
  Object.defineProperty(globalThis, "customElements", {
    configurable: true,
    value: {
      get: (tag: string) => registered.get(tag),
      define: (tag: string, ctor: CustomElementConstructor) =>
        registered.set(tag, ctor),
    },
  });
}

test("supportedFeaturesMask accepts HA integer masks and rejects coercion targets", () => {
  assert.equal(supportedFeaturesMask(CoverEntityFeature.CLOSE), 2);
  assert.equal(
    supportedFeaturesMask(ClimateEntityFeature.TARGET_TEMPERATURE),
    1,
  );
  assert.equal(supportedFeaturesMask(undefined), undefined);
  assert.equal(supportedFeaturesMask("2"), undefined);
  assert.equal(supportedFeaturesMask(2.5), undefined);
  assert.equal(supportedFeaturesMask(-1), undefined);
  assert.equal(supportedFeaturesMask(Number.NaN), undefined);
  assert.equal(supportedFeaturesMask(0x80000000), undefined);
});

test("featureMaskIncludes uses authoritative bit literals, not imported runtime masks alone", () => {
  assert.equal(featureMaskIncludes(3, CoverEntityFeature.CLOSE), true);
  assert.equal(featureMaskIncludes(1, CoverEntityFeature.CLOSE), false);
  assert.equal(featureMaskIncludes(-1, CoverEntityFeature.CLOSE), false);
  assert.equal(featureMaskIncludes(2.5, CoverEntityFeature.CLOSE), false);
  assert.equal(
    featureMaskIncludesAll(
      CameraEntityFeature.STREAM,
      CameraEntityFeature.STREAM,
    ),
    true,
  );
  assert.equal(featureMaskIncludesAll(1, CameraEntityFeature.STREAM), false);
});

test("device discovery ignores fractional required feature masks instead of truncating", async () => {
  const { deviceEntityCandidates } = (await import(
    built("device-entities.mjs")
  )) as typeof import("../src/device-entities.mts");
  const entity = "cover.fixture_garage";
  const hass: HomeAssistant = {
    states: {
      [entity]: {
        state: "open",
        attributes: { device_class: "garage", supported_features: 2.5 },
      },
    },
    entities: { [entity]: { entity_id: entity, device_id: "garage" } },
    devices: { garage: { id: "garage" } },
  };
  const role: DeviceRole = {
    domains: ["cover"],
    requiredFeatures: CoverEntityFeature.CLOSE,
  };
  assert.deepEqual(deviceEntityCandidates(hass, "garage", role), []);
});

test("vacuum controls treat invalid masks as unsupported without service calls", async () => {
  const { vacuumControls } = (await import(
    built("features/vacuum-controls.mjs")
  )) as typeof import("../src/features/vacuum-controls.mjs");
  const config = {
    kind: "vacuum" as const,
    device: "fixture",
    entity: "vacuum.fixture",
    station_entity: "sensor.fixture_station",
    vacuum_controls: { cleaning: true },
  };
  const calls: unknown[] = [];
  const hass: HomeAssistant = {
    states: {
      "vacuum.fixture": {
        state: "docked",
        attributes: { supported_features: "29500" },
      },
      "sensor.fixture_station": { state: "idle", attributes: {} },
    },
    devices: { fixture: { id: "fixture" } },
    entities: {
      "vacuum.fixture": { entity_id: "vacuum.fixture", device_id: "fixture" },
      "sensor.fixture_station": {
        entity_id: "sensor.fixture_station",
        device_id: "fixture",
      },
    },
    callService: async (...args) => {
      calls.push(args);
      return undefined as never;
    },
  };
  assert.deepEqual(vacuumControls(config, hass), { features: [], dock: [] });
  hass.states["vacuum.fixture"]!.attributes.supported_features = 29500;
  assert.ok(vacuumControls(config, hass).features.length > 0);
  hass.states["vacuum.fixture"]!.attributes.supported_features = -1;
  assert.deepEqual(vacuumControls(config, hass).features, []);
  assert.equal(calls.length, 0);
});

test("garage close guards reject invalid cover feature masks at event time", async () => {
  class FakeCard {
    cfg?: { groups: Record<string, Array<Record<string, string>>> };
    dialog = { open: false, addEventListener() {} };
    hass?: HomeAssistant;
    entity(id: string) {
      return this.hass?.states[id];
    }
    state(id: string) {
      return this.entity(id)?.state;
    }
  }
  const securityCards = new Map<
    string,
    new () => FakeCard & { canControl(kind: string, id: string): boolean }
  >();
  Object.defineProperty(globalThis, "customElements", {
    configurable: true,
    value: {
      get: (key: string) => securityCards.get(key),
      define: (
        key: string,
        value: new () => FakeCard & {
          canControl(kind: string, id: string): boolean;
        },
      ) => securityCards.set(key, value),
    },
  });
  try {
    const { registerSecurityCard } = (await import(
      built("features/home-security.mjs")
    )) as { registerSecurityCard(deps: object): void };
    registerSecurityCard({
      Base: FakeCard,
      html: String,
      entityId: (id: unknown, domain: string) =>
        typeof id === "string" && id.startsWith(domain + "."),
    });
    const Security = securityCards.get("harborline-security-summary");
    assert(Security);
    const garage = "cover.fixture_garage";
    const obstruction = "binary_sensor.fixture_obstruction";
    const hass: HomeAssistant = {
      states: {
        [garage]: {
          state: "open",
          attributes: { device_class: "garage", supported_features: -1 },
        },
        [obstruction]: { state: "off", attributes: {} },
      },
      entities: {
        [garage]: { entity_id: garage, device_id: "garage-a" },
        [obstruction]: { entity_id: obstruction, device_id: "garage-a" },
      },
      devices: { "garage-a": { id: "garage-a" } },
      callService: async () => undefined as never,
    };
    const card = new Security();
    card.cfg = {
      groups: {
        doors: [{ device: "garage-a", entity: garage, obstruction }],
      },
    };
    card.hass = hass;
    assert.equal(card.canControl("close", garage), false);
    hass.states[garage]!.attributes.supported_features =
      CoverEntityFeature.CLOSE;
    assert.equal(card.canControl("close", garage), true);
  } finally {
    restoreRegisteredCustomElements();
  }
});

test("climate temperature commands stay blocked when the mask is fractional", async () => {
  await import(built("features/climate.mjs"));
  const proto = registered.get("harborline-climate")!.prototype as {
    zone(id: string): { adjustable: boolean };
    command(id: string, kind: string, target: string): Promise<void>;
    resolvedZones(): Array<{ entity: string; controlAllowed: boolean }>;
  };
  type ClimateCard = {
    cfg: { zones: Array<{ entity: string }> };
    hass: HomeAssistant;
    pending: Map<string, unknown>;
    feedback: Map<string, unknown>;
    entity(id: string): HomeAssistant["states"][string];
    update(): void;
    zone(id: string): { adjustable: boolean };
    command(id: string, kind: string, target: string): Promise<void>;
    resolvedZones(): Array<{ entity: string; controlAllowed: boolean }>;
  };
  const card = Object.create(proto) as ClimateCard;
  const id = "climate.fixture";
  let calls = 0;
  const states: HomeAssistant["states"] = {
    [id]: {
      state: "heat",
      attributes: {
        supported_features: 1.5,
        temperature: 20,
        min_temp: 10,
        max_temp: 30,
        hvac_modes: ["heat", "off"],
      },
    },
  };
  card.cfg = { zones: [{ entity: id }] };
  card.pending = new Map();
  card.feedback = new Map();
  card.entity = (entityId) => states[entityId]!;
  card.resolvedZones = () => [{ entity: id, controlAllowed: true }];
  Object.defineProperty(card, "hass", {
    value: {
      states,
      callService: async () => {
        calls++;
        return undefined as never;
      },
    },
    writable: true,
  });
  card.update = () => undefined;
  assert.equal(card.zone(id).adjustable, false);
  await card.command(id, "temperature", "up");
  assert.equal(calls, 0);
  states[id]!.attributes.supported_features =
    ClimateEntityFeature.TARGET_TEMPERATURE;
  assert.equal(card.zone(id).adjustable, true);
});

test("alarm modes ignore invalid supported_features masks", async () => {
  const { registerSecurityAlarmPanel } = (await import(
    built("features/security-entry-base.mjs")
  )) as { registerSecurityAlarmPanel(): void };
  registerSecurityAlarmPanel();
  const proto = registered.get("harborline-security-alarm")!.prototype as {
    modes: number;
  };
  const alarm = "alarm_control_panel.fixture";
  const states: HomeAssistant["states"] = {
    [alarm]: {
      state: "disarmed",
      attributes: { supported_features: -1 },
    },
  };
  const card = Object.create(proto) as {
    cfg: { alarm: string };
    entity(id: string): HomeAssistant["states"][string];
    modes: number;
  };
  card.cfg = { alarm };
  card.entity = (entityId) => states[entityId]!;
  assert.equal(card.modes, 0);
  states[alarm]!.attributes.supported_features =
    AlarmControlPanelEntityFeature.ARM_AWAY;
  assert.equal(
    card.modes & AlarmControlPanelEntityFeature.ARM_AWAY,
    AlarmControlPanelEntityFeature.ARM_AWAY,
  );
});

test("camera live feed does not arm when stream capability mask is invalid", async () => {
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      hidden: false,
      createElement: () => ({
        className: "",
        alt: "",
        textContent: "",
        isConnected: false,
        setAttribute() {},
        removeAttribute() {},
      }),
    },
  });
  await import(built("features/security-cameras.mjs"));
  const proto = registered.get("harborline-security-cameras")!.prototype as {
    setFeed(camera: { entity: string }, allowLive: boolean): void;
    stopFeed(): void;
    snapshot(
      camera: { entity: string },
      image: { removeAttribute(): void },
    ): void;
    label(camera: { entity: string }): string;
    liveEntity?: string;
    liveMode?: boolean;
    still?: { isConnected: boolean };
    liveCard?: { hass: HomeAssistant };
    _hass: HomeAssistant;
    serial: number;
    isConnected: boolean;
    feedMount: { append(node: unknown): void; replaceChildren(): void };
  };
  type CameraCard = typeof proto & {
    state(id: string): { attributes: Record<string, unknown> } | undefined;
  };
  const card = Object.create(proto) as CameraCard;
  const entity = "camera.fixture";
  const states: HomeAssistant["states"] = {
    [entity]: {
      state: "idle",
      attributes: { supported_features: 2.5 },
    },
  };
  card.isConnected = true;
  card.serial = 0;
  card.feedMount = { append() {}, replaceChildren() {} };
  card._hass = { states };
  card.stopFeed = () => undefined;
  card.snapshot = () => undefined;
  card.label = () => "Fixture";
  card.state = (id) => states[id];
  card.setFeed(
    { entity },
    featureMaskIncludes(
      card.state(entity)?.attributes.supported_features,
      CameraEntityFeature.STREAM,
    ),
  );
  assert.equal(card.liveMode, false);
  states[entity]!.attributes.supported_features = CameraEntityFeature.STREAM;
  card.setFeed(
    { entity },
    featureMaskIncludes(
      card.state(entity)?.attributes.supported_features,
      CameraEntityFeature.STREAM,
    ),
  );
  assert.equal(card.liveMode, true);
});
