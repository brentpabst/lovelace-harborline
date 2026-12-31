import assert from "node:assert/strict";
import { mock, test } from "node:test";
import type { HomeAssistant } from "../src/types.js";

const LIVE_RETRY_DELAYS_MS = [500, 1_000, 2_000, 4_000, 8_000] as const;

type CameraProto = {
  serial: number;
  liveEntity: string | null;
  liveMode: boolean;
  liveCard: { hass?: HomeAssistant; marker?: string } | null;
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
  attachLivePlayer(
    camera: { entity: string },
    allowLive: boolean,
    serial: number,
  ): void;
  disconnectedCallback?(): void;
};

type DeferredHelpers = {
  helperAttempts: number;
  createCalls: number;
  gates: Array<{
    resolve: (value: { createCardElement: () => { marker?: string } }) => void;
    reject: (reason?: Error) => void;
  }>;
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
      addEventListener() {},
      removeEventListener() {},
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
    "camera.one": {
      state: "idle",
      attributes: {
        entity_picture: "/api/camera_proxy/camera.one",
        supported_features: 2,
      },
    },
    "camera.two": {
      state: "idle",
      attributes: {
        entity_picture: "/api/camera_proxy/camera.two",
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

function createInstance() {
  const instance = Object.create(Card.prototype) as CameraProto;
  instance.serial = 0;
  instance.liveEntity = null;
  instance.liveMode = false;
  instance.liveCard = null;
  instance.livePending = false;
  instance.liveRetryAttempt = 0;
  instance._hass = hass;
  instance.isConnected = true;
  return instance;
}

function mountFeed(instance: CameraProto) {
  const feedChildren: unknown[] = [];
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
  return feedChildren;
}

function installDeferredHelpers(): DeferredHelpers {
  const state: DeferredHelpers = {
    helperAttempts: 0,
    createCalls: 0,
    gates: [],
  };
  Object.assign(globalThis.window, {
    loadCardHelpers: () => {
      state.helperAttempts++;
      return new Promise((resolve, reject) => {
        state.gates.push({ resolve, reject });
      });
    },
  });
  return state;
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function mount(helpers: {
  failuresBeforeSuccess: number;
  createCalls: number;
}) {
  let attempts = 0;
  const instance = createInstance();
  const feedChildren = mountFeed(instance);
  Object.assign(globalThis.window, {
    loadCardHelpers: async () => ({
      createCardElement: () => {
        helpers.createCalls++;
        attempts++;
        if (attempts <= helpers.failuresBeforeSuccess)
          throw new Error("transient helper failure");
        const native = {
          hass: undefined as HomeAssistant | undefined,
          marker: "live-" + helpers.createCalls,
        };
        return native;
      },
    }),
  });
  return { instance, feedChildren };
}

test("rejected loadCardHelpers on stale attach cannot clear in-flight attach B", async () => {
  const deferred = installDeferredHelpers();
  const instance = createInstance();
  const feedChildren = mountFeed(instance);

  instance.setFeed({ entity: "camera.one" }, true);
  assert.equal(deferred.helperAttempts, 1);
  assert.equal(instance.livePending, true);

  instance.setFeed({ entity: "camera.two" }, true);
  assert.equal(deferred.helperAttempts, 2);
  assert.equal(instance.livePending, true);

  instance.setFeed({ entity: "camera.two" }, true);
  assert.equal(deferred.helperAttempts, 2);

  deferred.gates[0].reject(new Error("stale helper load"));
  await tick();
  assert.equal(deferred.createCalls, 0);
  assert.equal(instance.livePending, true);
  assert.equal(instance.liveCard, null);

  const native = { marker: "camera-two-live" };
  deferred.gates[1].resolve({
    createCardElement: () => {
      deferred.createCalls++;
      return native;
    },
  });
  await tick();
  assert.equal(deferred.helperAttempts, 2);
  assert.equal(deferred.createCalls, 1);
  assert.equal(instance.livePending, false);
  assert.equal(instance.liveCard, native);
  assert.deepEqual(feedChildren, [native]);
});

test("recovers native live player after transient initialization failure", async () => {
  const helpers = { failuresBeforeSuccess: 1, createCalls: 0 };
  const { instance, feedChildren } = mount(helpers);
  const camera = { entity: cameraEntity };

  instance.setFeed(camera, true);
  await tick();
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
  await tick();
  assert.equal(helpers.createCalls, 1);
  const card = instance.liveCard;
  assert.ok(card);

  instance._hass = { ...hass };
  instance.setFeed(camera, true);
  assert.equal(helpers.createCalls, 1);
  assert.equal(instance.liveCard, card);
  assert.equal(card.hass, instance._hass);
});

test("failed attach keeps snapshot mounted until a successful live player replaces it", async () => {
  const helpers = { failuresBeforeSuccess: 1, createCalls: 0 };
  const { instance, feedChildren } = mount(helpers);
  const camera = { entity: cameraEntity };
  instance.setFeed(camera, true);
  await tick();
  assert.deepEqual(feedChildren, [instance.still]);
  await new Promise((resolve) => setTimeout(resolve, 600));
  assert.deepEqual(feedChildren, [instance.liveCard]);
});

test("persistent initialization failure stops after bounded retry schedule", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const helpers = {
      failuresBeforeSuccess: Number.POSITIVE_INFINITY,
      createCalls: 0,
    };
    const { instance } = mount(helpers);
    instance.setFeed({ entity: cameraEntity }, true);
    await Promise.resolve();
    assert.equal(helpers.createCalls, 1);
    assert.equal(instance.liveRetryAttempt, 0);
    assert.ok(instance.liveRetryTimer);

    for (const delay of LIVE_RETRY_DELAYS_MS) {
      mock.timers.tick(delay);
      await Promise.resolve();
      await Promise.resolve();
    }
    assert.equal(helpers.createCalls, 1 + LIVE_RETRY_DELAYS_MS.length);
    assert.equal(instance.liveRetryTimer, undefined);
    assert.equal(instance.liveCard, null);

    instance.setFeed({ entity: cameraEntity }, true);
    await Promise.resolve();
    assert.equal(helpers.createCalls, 1 + LIVE_RETRY_DELAYS_MS.length);
    assert.equal(instance.liveRetryTimer, undefined);
  } finally {
    mock.timers.reset();
  }
});

async function scheduleRetryAfterFailure() {
  const helpers = {
    failuresBeforeSuccess: Number.POSITIVE_INFINITY,
    createCalls: 0,
    helperAttempts: 0,
  };
  Object.assign(globalThis.window, {
    loadCardHelpers: async () => {
      helpers.helperAttempts++;
      return {
        createCardElement: () => {
          helpers.createCalls++;
          throw new Error("attach failed");
        },
      };
    },
  });
  const instance = createInstance();
  mountFeed(instance);
  instance.setFeed({ entity: cameraEntity }, true);
  await Promise.resolve();
  assert.ok(instance.liveRetryTimer);
  return { instance, helpers, camera: { entity: cameraEntity } };
}

test("hide after failed attach cancels scheduled retries until live is requested again", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const { instance, helpers, camera } = await scheduleRetryAfterFailure();
    instance.setFeed(camera, false);
    assert.equal(instance.liveRetryTimer, undefined);
    mock.timers.tick(LIVE_RETRY_DELAYS_MS[0]);
    await Promise.resolve();
    assert.equal(helpers.helperAttempts, 1);
    instance.setFeed(camera, true);
    await Promise.resolve();
    assert.equal(helpers.helperAttempts, 2);
  } finally {
    mock.timers.reset();
  }
});

test("camera switch after failed attach cancels scheduled retries and stale callbacks", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const { instance, helpers } = await scheduleRetryAfterFailure();
    instance.setFeed({ entity: "camera.two" }, true);
    assert.equal(instance.liveRetryTimer, undefined);
    mock.timers.tick(LIVE_RETRY_DELAYS_MS[0]);
    await Promise.resolve();
    assert.equal(helpers.helperAttempts, 2);
    assert.equal(helpers.createCalls, 2);
  } finally {
    mock.timers.reset();
  }
});

test("disconnect after failed attach cancels scheduled retries and ignores stale completion", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const { instance, helpers } = await scheduleRetryAfterFailure();
    instance.disconnectedCallback?.();
    assert.equal(instance.liveRetryTimer, undefined);
    mock.timers.tick(LIVE_RETRY_DELAYS_MS[0]);
    await Promise.resolve();
    assert.equal(helpers.helperAttempts, 1);
    assert.equal(helpers.createCalls, 1);
  } finally {
    mock.timers.reset();
  }
});

test("switching cameras cancels pending retries and stale attach work", async () => {
  const helpers = { createCalls: 0, helperAttempts: 0 };
  const pending: Array<() => void> = [];
  Object.assign(globalThis.window, {
    loadCardHelpers: () => {
      helpers.helperAttempts++;
      return new Promise((resolve) => {
        pending.push(() =>
          resolve({
            createCardElement: () => {
              helpers.createCalls++;
              throw new Error("should not run");
            },
          }),
        );
      });
    },
  });
  const instance = createInstance();
  mountFeed(instance);

  instance.setFeed({ entity: "camera.one" }, true);
  assert.equal(instance.livePending, true);
  instance.setFeed({ entity: "camera.two" }, true);
  assert.equal(instance.liveEntity, "camera.two");
  assert.equal(instance.livePending, true);

  pending[0]?.();
  await tick();
  assert.equal(helpers.createCalls, 0);
  assert.equal(instance.liveCard, null);

  instance.stopFeed();
  assert.equal(instance.liveRetryTimer, undefined);
});
