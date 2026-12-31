import assert from "node:assert/strict";
import { test } from "node:test";

const registered = new Map<string, CustomElementConstructor>();
Object.defineProperties(globalThis, {
  HTMLElement: { configurable: true, value: class {} },
  customElements: {
    configurable: true,
    value: {
      get: (tag: string) => registered.get(tag),
      define: (tag: string, ctor: CustomElementConstructor) =>
        registered.set(tag, ctor),
    },
  },
  window: { configurable: true, value: {} },
});
await import(new URL("../dist/features/tv.mjs", import.meta.url).href);

type TvCard = {
  cfg: Record<string, unknown>;
  _hass: {
    states: Record<string, { state: string; attributes?: object }>;
    entities: Record<string, { entity_id: string; device_id: string }>;
    callService?: (...args: unknown[]) => Promise<void>;
  };
  pending: boolean;
  update(): void;
  begin(): Promise<boolean>;
  powerOn(): Promise<void>;
  powerOff(): Promise<void>;
};

test("supplemental power fails closed when device binding changes during pending", async () => {
  const entity = "media_player.fixture";
  const button = "button.fixture_power";
  const card = Object.create(
    registered.get("harborline-tv")!.prototype,
  ) as TvCard;
  const writes: unknown[][] = [];
  card.cfg = {
    entity,
    device: "device_a",
    power_on_entity: button,
    supplemental: { power_on_entity: button },
  };
  card._hass = {
    states: {
      [entity]: {
        state: "off",
        attributes: { supported_features: 0 },
      },
      [button]: { state: "unknown" },
    },
    entities: {
      [entity]: { entity_id: entity, device_id: "device_a" },
      [button]: { entity_id: button, device_id: "device_a" },
    },
    callService: async (...args) => {
      writes.push(args);
    },
  };
  card.pending = false;
  card.update = () => {};
  card.begin = async () => {
    card.pending = true;
    card.cfg.device = "device_b";
    return true;
  };
  await card.powerOn();
  assert.equal(writes.length, 0);
});

test("supplemental power succeeds when device id has harmless padding", async () => {
  const entity = "media_player.fixture";
  const button = "button.fixture_power";
  const card = Object.create(
    registered.get("harborline-tv")!.prototype,
  ) as TvCard & { begin(): Promise<boolean>; update(): void };
  const writes: unknown[][] = [];
  card.cfg = {
    entity,
    device: "  device_a  ",
    power_on_entity: button,
    supplemental: { power_on_entity: button },
  };
  card._hass = {
    states: {
      [entity]: {
        state: "off",
        attributes: { supported_features: 0 },
      },
      [button]: { state: "unknown" },
    },
    entities: {
      [entity]: { entity_id: entity, device_id: "device_a" },
      [button]: { entity_id: button, device_id: "device_a" },
    },
    callService: async (...args) => {
      writes.push(args);
    },
  };
  card.pending = false;
  card.update = () => {};
  await card.powerOn();
  assert.equal(writes.length, 1);
});

test("supplemental power fails closed when configured on entity changes during pending", async () => {
  const entity = "media_player.fixture";
  const buttonA = "button.fixture_power_a";
  const buttonB = "button.fixture_power_b";
  const card = Object.create(
    registered.get("harborline-tv")!.prototype,
  ) as TvCard;
  const writes: unknown[][] = [];
  const states = {
    [entity]: { state: "off", attributes: { supported_features: 0 } },
    [buttonA]: { state: "unknown" },
    [buttonB]: { state: "unknown" },
  };
  const entities = {
    [entity]: { entity_id: entity, device_id: "device_a" },
    [buttonA]: { entity_id: buttonA, device_id: "device_a" },
    [buttonB]: { entity_id: buttonB, device_id: "device_a" },
  };
  card.cfg = {
    entity,
    device: "device_a",
    power_on_entity: buttonA,
    supplemental: { power_on_entity: buttonA },
  };
  card._hass = {
    states,
    entities,
    callService: async (...args) => {
      writes.push(args);
    },
  };
  card.pending = false;
  card.update = () => {};
  card.begin = async () => {
    card.pending = true;
    card.cfg.power_on_entity = buttonB;
    card.cfg.supplemental = { power_on_entity: buttonB };
    return true;
  };
  await card.powerOn();
  assert.equal(writes.length, 0);
});

test("supplemental off button dispatches only configured off target", async () => {
  const entity = "media_player.fixture";
  const buttonOn = "button.fixture_power_on";
  const buttonOff = "button.fixture_power_off";
  const card = Object.create(
    registered.get("harborline-tv")!.prototype,
  ) as TvCard;
  const writes: unknown[][] = [];
  card.cfg = {
    entity,
    device: "device_a",
    power_on_entity: buttonOn,
    power_off_entity: buttonOff,
    supplemental: {
      power_on_entity: buttonOn,
      power_off_entity: buttonOff,
    },
  };
  card._hass = {
    states: {
      [entity]: { state: "on", attributes: { supported_features: 0 } },
      [buttonOn]: { state: "unknown" },
      [buttonOff]: { state: "unknown" },
    },
    entities: {
      [entity]: { entity_id: entity, device_id: "device_a" },
      [buttonOn]: { entity_id: buttonOn, device_id: "device_a" },
      [buttonOff]: { entity_id: buttonOff, device_id: "device_a" },
    },
    callService: async (...args) => {
      writes.push(args);
    },
  };
  card.pending = false;
  card.update = () => {};
  await card.powerOff();
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0], [
    "button",
    "press",
    {},
    { entity_id: buttonOff },
  ]);
});

test("supplemental switch off uses turn_off on configured entity", async () => {
  const entity = "media_player.fixture";
  const sw = "switch.fixture_power";
  const card = Object.create(
    registered.get("harborline-tv")!.prototype,
  ) as TvCard;
  const writes: unknown[][] = [];
  card.cfg = {
    entity,
    device: "device_a",
    power_off_entity: sw,
    supplemental: { power_off_entity: sw },
  };
  card._hass = {
    states: {
      [entity]: { state: "on", attributes: { supported_features: 0 } },
      [sw]: { state: "on" },
    },
    entities: {
      [entity]: { entity_id: entity, device_id: "device_a" },
      [sw]: { entity_id: sw, device_id: "device_a" },
    },
    callService: async (...args) => {
      writes.push(args);
    },
  };
  card.pending = false;
  card.update = () => {};
  await card.powerOff();
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0], ["switch", "turn_off", {}, { entity_id: sw }]);
});
