import assert from "node:assert/strict";
import { test } from "node:test";
import type { DeviceRole } from "../src/device-entities.mts";
import type { HomeAssistant } from "../src/types.js";
import {
  featureMaskIncludes,
  featureMaskIncludesAll,
  supportedFeaturesMask,
} from "../src/ha-supported-features.mts";

/** HA Core 2026.12.3 feature bits — test literals only, not runtime imports. */
const HA_CLIMATE_BIT_TARGET_TEMPERATURE = 1;
const HA_COVER_BIT_CLOSE = 2;
const HA_CAMERA_BIT_STREAM = 2;
const HA_ALARM_BIT_ARM_HOME = 1;
const HA_ALARM_BIT_ARM_AWAY = 2;
const HA_VACUUM_MASK_WITH_RETURN_HOME = 29500;

const registered = new Map<string, CustomElementConstructor>();
Object.defineProperties(globalThis, {
  HTMLElement: { configurable: true, value: class {} },
  window: {
    configurable: true,
    value: { loadCardHelpers: undefined as never },
  },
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

test("supportedFeaturesMask accepts pinned integer masks and rejects coercion", () => {
  assert.equal(supportedFeaturesMask(HA_COVER_BIT_CLOSE), 2);
  assert.equal(supportedFeaturesMask(HA_CLIMATE_BIT_TARGET_TEMPERATURE), 1);
  assert.equal(supportedFeaturesMask(undefined), undefined);
  assert.equal(supportedFeaturesMask("2"), undefined);
  assert.equal(supportedFeaturesMask(2.5), undefined);
  assert.equal(supportedFeaturesMask(-1), undefined);
  assert.equal(supportedFeaturesMask(Number.NaN), undefined);
  assert.equal(supportedFeaturesMask(0x80000000), undefined);
});

test("featureMaskIncludes uses pinned literals for required bits", () => {
  assert.equal(featureMaskIncludes(3, HA_COVER_BIT_CLOSE), true);
  assert.equal(featureMaskIncludes(1, HA_COVER_BIT_CLOSE), false);
  assert.equal(featureMaskIncludes(-1, HA_COVER_BIT_CLOSE), false);
  assert.equal(featureMaskIncludes(2.5, HA_COVER_BIT_CLOSE), false);
  assert.equal(
    featureMaskIncludesAll(HA_CAMERA_BIT_STREAM, HA_CAMERA_BIT_STREAM),
    true,
  );
  assert.equal(featureMaskIncludesAll(1, HA_CAMERA_BIT_STREAM), false);
});

test("device discovery rejects fractional required cover-close bit", async () => {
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
    requiredFeatures: HA_COVER_BIT_CLOSE,
  };
  assert.deepEqual(deviceEntityCandidates(hass, "garage", role), []);
  hass.states[entity]!.attributes.supported_features = HA_COVER_BIT_CLOSE;
  assert.deepEqual(deviceEntityCandidates(hass, "garage", role), [entity]);
});

test("vacuum controls ignore string and negative masks without service calls", async () => {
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
  hass.states["vacuum.fixture"]!.attributes.supported_features =
    HA_VACUUM_MASK_WITH_RETURN_HOME;
  assert.ok(
    vacuumControls(config, hass).features.some((feature) =>
      feature.type === "vacuum-commands"
        ? feature.commands?.includes("return_home")
        : false,
    ),
  );
  hass.states["vacuum.fixture"]!.attributes.supported_features = -1;
  assert.deepEqual(vacuumControls(config, hass).features, []);
  assert.equal(calls.length, 0);
});

function installSecuritySummaryCard() {
  class FakeCard {
    cfg?: {
      groups: Record<string, Array<Record<string, string>>>;
      read_only?: boolean;
    };
    dialog = { open: false, addEventListener() {} };
    controlMessage?: string;
    controlTarget?: string;
    controlTicket?: symbol;
    returnAction?: string;
    hass?: HomeAssistant;
    isConnected = true;
    syncDialog() {}
    entity(id: string) {
      return this.hass?.states[id];
    }
    state(id: string) {
      return this.entity(id)?.state;
    }
    open(action: string) {
      this.returnAction = action;
      this.dialog.open = true;
    }
  }
  const securityCards = new Map<
    string,
    new () => FakeCard & {
      canControl(kind: string, id: string): boolean;
      submitControl(kind: string): Promise<void>;
      activate(key: string): void;
    }
  >();
  Object.defineProperty(globalThis, "customElements", {
    configurable: true,
    value: {
      get: (key: string) => securityCards.get(key),
      define: (
        key: string,
        value: new () => FakeCard & {
          canControl(kind: string, id: string): boolean;
          submitControl(kind: string): Promise<void>;
          activate(key: string): void;
        },
      ) => securityCards.set(key, value),
    },
  });
  return { FakeCard, securityCards };
}

test("garage submitControl sends close only while close bit stays valid", async () => {
  const { FakeCard, securityCards } = installSecuritySummaryCard();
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
    const writes: unknown[][] = [];
    const hass: HomeAssistant = {
      states: {
        [garage]: {
          state: "open",
          attributes: {
            device_class: "garage",
            supported_features: HA_COVER_BIT_CLOSE,
          },
        },
        [obstruction]: { state: "off", attributes: {} },
      },
      entities: {
        [garage]: { entity_id: garage, device_id: "garage-a" },
        [obstruction]: { entity_id: obstruction, device_id: "garage-a" },
      },
      devices: { "garage-a": { id: "garage-a" } },
      callService: async (...args) => {
        writes.push(args);
        return undefined as never;
      },
    };
    const card = new Security();
    card.cfg = {
      groups: {
        doors: [{ device: "garage-a", entity: garage, obstruction }],
      },
    };
    card.hass = hass;
    card.activate("security-close:" + garage);
    card.controlMessage = "confirm";
    card.controlTarget = garage;
    await card.submitControl("close");
    assert.deepEqual(writes, [
      ["cover", "close_cover", {}, { entity_id: garage }],
    ]);
    hass.states[garage]!.attributes.supported_features = -1;
    card.dialog.open = true;
    card.returnAction = "security-close-confirm";
    card.controlMessage = "confirm";
    card.controlTarget = garage;
    await card.submitControl("close");
    assert.equal(writes.length, 1, "invalid mask blocks a second close");
    assert.equal(card.controlMessage, "changed");
  } finally {
    restoreRegisteredCustomElements();
  }
});

test("climate command pathway blocks every malformed mask before callService", async () => {
  await import(built("features/climate.mjs"));
  const proto = registered.get("harborline-climate")!.prototype as {
    zone(id: string): { adjustable: boolean; online: boolean };
    command(id: string, kind: string, target: string): Promise<void>;
    resolvedZones(): Array<{ entity: string; controlAllowed: boolean }>;
    disconnectedCallback(): void;
  };
  type ClimateCard = {
    cfg: { zones: Array<{ entity: string }> };
    pending: Map<string, { timer?: ReturnType<typeof setTimeout> }>;
    feedback: Map<string, unknown>;
    entity(id: string): HomeAssistant["states"][string];
    update(): void;
    zone(id: string): { adjustable: boolean; online: boolean };
    command(id: string, kind: string, target: string): Promise<void>;
    resolvedZones(): Array<{ entity: string; controlAllowed: boolean }>;
    disconnectedCallback(): void;
  };
  const id = "climate.fixture";
  const baseAttrs = {
    temperature: 20,
    min_temp: 10,
    max_temp: 30,
    hvac_modes: ["heat", "off"],
  };
  const cases = [
    { mask: 1.5, label: "fractional" },
    { mask: "1", label: "string" },
    { mask: -1, label: "negative" },
    { mask: undefined, label: "missing" },
  ] as const;
  for (const sample of cases) {
    const card = Object.create(proto) as ClimateCard;
    let calls = 0;
    const states: HomeAssistant["states"] = {
      [id]: {
        state: "heat",
        attributes: { ...baseAttrs, supported_features: sample.mask },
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
    assert.equal(card.zone(id).adjustable, false, sample.label);
    await card.command(id, "temperature", "up");
    assert.equal(calls, 0, sample.label);
  }
  const card = Object.create(proto) as ClimateCard;
  let calls = 0;
  const states: HomeAssistant["states"] = {
    [id]: {
      state: "unavailable",
      attributes: { ...baseAttrs, supported_features: 1 },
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
  assert.equal(card.zone(id).online, false);
  await card.command(id, "temperature", "up");
  assert.equal(calls, 0);
  states[id] = {
    state: "heat",
    attributes: {
      ...baseAttrs,
      supported_features: HA_CLIMATE_BIT_TARGET_TEMPERATURE,
    },
  };
  assert.equal(card.zone(id).adjustable, true);
  try {
    await card.command(id, "temperature", "up");
    assert.equal(calls, 1);
    assert.equal(
      card.pending.size,
      1,
      "pending marker set after successful command",
    );
  } finally {
    for (const pending of card.pending.values()) clearTimeout(pending.timer);
    card.pending.clear();
    assert.equal(card.pending.size, 0, "lifecycle clears confirmation timer");
  }
});

test("alarm activate honors PIN while arm-away requires a fresh valid mask", async () => {
  const { registerSecurityAlarmPanel } = (await import(
    built("features/security-entry-base.mjs")
  )) as { registerSecurityAlarmPanel(): void };
  registerSecurityAlarmPanel();
  const alarmProto = registered.get("harborline-security-alarm")!.prototype;
  const securityProto = Object.getPrototypeOf(alarmProto) as {
    activate(key: string): void;
  };
  const dispatched: string[] = [];
  const parentActivate = securityProto.activate;
  securityProto.activate = function (key: string) {
    dispatched.push(key);
    return parentActivate.call(this, key);
  };
  try {
    const alarm = "alarm_control_panel.fixture_mask";
    const states: HomeAssistant["states"] = {
      [alarm]: {
        state: "disarmed",
        attributes: {
          supported_features: -1,
          code_format: "number",
          code_arm_required: true,
        },
      },
    };
    const card = Object.create(alarmProto) as {
      cfg: { alarm: string };
      dialog: { open: boolean; close(): void };
      moreInfo(): void;
      toggleAttribute(): boolean;
      hass: HomeAssistant;
      entity(id: string): HomeAssistant["states"][string];
      state(id: string): string | undefined;
      activate(key: string): void;
    };
    card.cfg = { alarm };
    card.dialog = { open: false, close() {} };
    card.moreInfo = () => undefined;
    card.toggleAttribute = () => true;
    Object.defineProperty(card, "hass", {
      value: {
        states,
        entities: { [alarm]: { entity_id: alarm } },
      },
      writable: true,
    });
    card.entity = (entityId) => states[entityId]!;
    card.state = (entityId) => states[entityId]?.state;
    card.activate("entry-arm-away");
    assert.equal(dispatched.length, 0);
    states[alarm]!.attributes.supported_features = HA_ALARM_BIT_ARM_AWAY;
    card.activate("entry-arm-away");
    assert.deepEqual(dispatched, ["security-alarm"]);
    dispatched.length = 0;
    states[alarm]!.attributes.supported_features = -1;
    card.activate("entry-keypad");
    assert.deepEqual(
      dispatched,
      ["security-alarm"],
      "PIN keypad ignores bad mask",
    );
    assert.equal(
      HA_ALARM_BIT_ARM_HOME & HA_ALARM_BIT_ARM_AWAY,
      0,
      "pinned literals stay independent",
    );
  } finally {
    securityProto.activate = parentActivate;
  }
});

test("camera update() gates setFeed and native player from pinned stream bit", async () => {
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      hidden: false,
      addEventListener() {},
      removeEventListener() {},
      createElement: () => ({
        className: "",
        alt: "",
        textContent: "",
        isConnected: false,
        setAttribute() {},
        removeAttribute() {},
        replaceChildren() {},
        append() {},
        rel: "",
        href: "",
        hidden: false,
        tabIndex: 0,
        focus() {},
        dataset: {},
      }),
    },
  });
  let nativeLoads = 0;
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      loadCardHelpers: async () => {
        nativeLoads++;
        return { createCardElement: () => ({ hass: {} }) };
      },
    },
  });
  await import(built("features/security-cameras.mjs"));
  const Ctor = registered.get("harborline-security-cameras")!;
  const entity = "camera.fixture";
  const maskCases = [
    { mask: HA_CAMERA_BIT_STREAM, live: true },
    { mask: 2.5, live: false },
    { mask: undefined, live: false },
    { mask: -1, live: false },
  ] as const;
  const proto = Ctor.prototype as InstanceType<typeof Ctor> & {
    setFeed: (camera: { entity: string }, allowLive: boolean) => void;
    update: () => void;
  };
  for (const sample of maskCases) {
    const card = Object.create(proto) as InstanceType<typeof Ctor> & {
      setFeed: (camera: { entity: string }, allowLive: boolean) => void;
      update: () => void;
      config: { cameras: Array<{ entity: string }>; auto_select: boolean };
      entries: Array<{ entity: string; motion: string[]; detections: [] }>;
      _hass: HomeAssistant;
      visible: boolean;
      isConnected: boolean;
      active: string;
      views: Map<
        string,
        {
          option: { setAttribute(): void };
          image: { removeAttribute(): void };
          label: { textContent: string | null };
          status: { textContent: string | null };
        }
      >;
      featureName: { textContent: string | null };
      featureStatus: { textContent: string | null };
      resume: { hidden: boolean };
      manual: boolean;
      feedMount: { append(): void; replaceChildren(): void };
      serial: number;
      setFeedCalls: boolean[];
    };
    const setFeedCalls: boolean[] = [];
    const nativeBefore = nativeLoads;
    const stubView = {
      option: { setAttribute() {} },
      image: { removeAttribute() {} },
      label: { textContent: "" },
      status: { textContent: "" },
    };
    Object.defineProperty(card, "shadowRoot", {
      value: { replaceChildren() {} },
      configurable: true,
    });
    card.toggleAttribute = () => true;
    card.config = { cameras: [{ entity }], auto_select: false };
    card.entries = [{ entity, motion: [], detections: [] }];
    card._hass = {
      states: {
        [entity]: {
          state: "idle",
          attributes: { supported_features: sample.mask },
        },
      },
    };
    card.visible = true;
    card.isConnected = true;
    card.active = entity;
    card.manual = true;
    card.views = new Map([[entity, stubView]]);
    card.featureName = { textContent: "" };
    card.featureStatus = { textContent: "" };
    card.resume = { hidden: true };
    card.feedMount = { append() {}, replaceChildren() {} };
    card.serial = 0;
    const originalSetFeed = card.setFeed.bind(card);
    card.setFeed = (_camera, allowLive) => {
      setFeedCalls.push(allowLive);
      return originalSetFeed(_camera, allowLive);
    };
    card.update();
    assert.equal(
      setFeedCalls.at(-1),
      sample.live,
      `update allowLive for mask ${String(sample.mask)}`,
    );
    await new Promise<void>((resolve) => setImmediate(resolve));
    if (sample.live)
      assert.ok(nativeLoads > nativeBefore, "native live player loads");
    else
      assert.equal(
        nativeLoads,
        nativeBefore,
        "no native player without stream bit",
      );
    const offline = "camera.offline";
    card.entries = [{ entity: offline, motion: [], detections: [] }];
    card.active = offline;
    card.views = new Map([[offline, stubView]]);
    card._hass.states[offline] = {
      state: "unavailable",
      attributes: { supported_features: HA_CAMERA_BIT_STREAM },
    };
    card.update();
    assert.equal(
      setFeedCalls.at(-1),
      false,
      "unavailable suppresses live feed",
    );
  }
});
