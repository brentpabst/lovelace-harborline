import assert from "node:assert/strict";
import { test } from "node:test";
import type { HomeAssistant } from "../src/types.js";

type CameraProto = {
  serial: number;
  liveEntity: string | null;
  liveMode: boolean;
  liveCard: { hass?: HomeAssistant } | null;
  livePending: boolean;
  liveRetryTimer?: ReturnType<typeof setTimeout>;
  liveRetryAttempt: number;
  still: HTMLImageElement | undefined;
  feedMount: {
    replaceChildren(...nodes: unknown[]): void;
    append(...nodes: unknown[]): void;
  };
  _hass: HomeAssistant;
  isConnected: boolean;
  setFeed(camera: { entity: string }, allowLive: boolean): void;
  stopFeed(): void;
  snapshot(camera: { entity: string }, image: HTMLImageElement): void;
};

const registry = new Map<string, { prototype: CameraProto }>();
Object.defineProperties(globalThis, {
  HTMLElement: { value: class {} },
  window: { value: {}, configurable: true },
  document: {
    value: {
      hidden: false,
      createElement: (tag: string) => ({
        tagName: tag.toUpperCase(),
        className: "",
        textContent: "",
        alt: "",
        isConnected: true,
        setAttribute() {},
        removeAttribute() {},
        getAttribute: () => null,
      }),
    },
    configurable: true,
  },
  customElements: {
    value: {
      get: (name: string) => registry.get(name),
      define: (name: string, element: { prototype: CameraProto }) =>
        registry.set(name, element),
    },
  },
});

const cameraEntity = "camera.fixture";
const hass = {
  states: {
    [cameraEntity]: {
      state: "idle",
      attributes: {
        entity_picture: "/api/camera_proxy/camera.fixture",
        supported_features: 2,
      },
    },
  },
} as HomeAssistant;

await import(
  new URL("../dist/features/security-cameras.mjs", import.meta.url).href
);
const cardClass = registry.get("harborline-security-cameras");
assert(cardClass);
const Card = cardClass!;

function mount(helpers: {
  failuresBeforeSuccess: number;
  createCalls: number;
}) {
  let attempts = 0;
  const feedChildren: unknown[] = [];
  const proto = Card.prototype;
  const instance = Object.create(proto) as CameraProto;
  instance.serial = 0;
  instance.liveEntity = null;
  instance.liveMode = false;
  instance.liveCard = null;
  instance.livePending = false;
  instance.liveRetryAttempt = 0;
  instance._hass = hass;
  instance.isConnected = true;
  instance.still = {
    isConnected: true,
    setAttribute() {},
    removeAttribute() {},
    getAttribute: () => null,
  } as unknown as HTMLImageElement;
  instance.feedMount = {
    replaceChildren: (...nodes: unknown[]) => {
      feedChildren.splice(0, feedChildren.length, ...nodes);
    },
    append: (...nodes: unknown[]) => {
      feedChildren.push(...nodes);
    },
  };
  Object.assign(globalThis.window, {
    loadCardHelpers: async () => ({
      createCardElement: () => {
        helpers.createCalls++;
        attempts++;
        if (attempts <= helpers.failuresBeforeSuccess)
          throw new Error("transient helper failure");
        const native = { hass: undefined as HomeAssistant | undefined };
        return native;
      },
    }),
  });
  return { instance, feedChildren, proto };
}

test("recovers native live player after transient initialization failure", async () => {
  const helpers = { failuresBeforeSuccess: 1, createCalls: 0 };
  const { instance, feedChildren } = mount(helpers);
  const camera = { entity: cameraEntity };

  instance.setFeed(camera, true);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(helpers.createCalls, 1);
  assert.equal(instance.livePending, false);
  assert.equal(instance.liveCard, null);
  assert.deepEqual(feedChildren, [instance.still]);
  assert.ok(instance.liveRetryTimer);

  instance.setFeed(camera, true);
  assert.equal(helpers.createCalls, 1);
  assert.ok(instance.liveRetryTimer);

  await new Promise((resolve) => setTimeout(resolve, 600));
  assert.equal(helpers.createCalls, 2);
  assert.ok(instance.liveCard);
  assert.deepEqual(feedChildren, [instance.liveCard]);
});

test("routine hass refresh does not remount or duplicate native player", async () => {
  const helpers = { failuresBeforeSuccess: 0, createCalls: 0 };
  const { instance } = mount(helpers);
  const camera = { entity: cameraEntity };

  instance.setFeed(camera, true);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(helpers.createCalls, 1);
  const card = instance.liveCard;
  assert.ok(card);

  instance._hass = { ...hass };
  instance.setFeed(camera, true);
  assert.equal(helpers.createCalls, 1);
  assert.equal(instance.liveCard, card);
  assert.equal(card.hass, instance._hass);
});

test("switching cameras cancels pending retries and stale attach work", async () => {
  const helpers = { failuresBeforeSuccess: 99, createCalls: 0 };
  const pending: Array<() => void> = [];
  Object.assign(globalThis.window, {
    loadCardHelpers: () =>
      new Promise((resolve) => {
        pending.push(() =>
          resolve({
            createCardElement: () => {
              helpers.createCalls++;
              throw new Error("should not run");
            },
          }),
        );
      }),
  });
  const feedChildren: unknown[] = [];
  const instance = Object.create(Card.prototype) as CameraProto;
  Object.assign(instance, {
    serial: 0,
    liveEntity: null,
    liveMode: false,
    liveCard: null,
    livePending: false,
    liveRetryAttempt: 0,
    _hass: hass,
    isConnected: true,
    still: { isConnected: true },
    feedMount: {
      replaceChildren: (...nodes: unknown[]) =>
        feedChildren.splice(0, feedChildren.length, ...nodes),
      append: (...nodes: unknown[]) => feedChildren.push(...nodes),
    },
  });

  instance.setFeed({ entity: "camera.one" }, true);
  assert.equal(instance.livePending, true);
  instance.setFeed({ entity: "camera.two" }, true);
  assert.equal(instance.liveEntity, "camera.two");
  assert.equal(instance.livePending, true);

  pending[0]?.();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(helpers.createCalls, 0);
  assert.equal(instance.liveCard, null);

  instance.stopFeed();
  assert.equal(instance.liveRetryTimer, undefined);
});
