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
