import assert from "node:assert/strict";
import test from "node:test";
import type { HomeAssistant } from "../src/types.js";
import type { ChildCardPlatform } from "../src/ui/child-card-host.mjs";

const { ChildCardHost } = (await import(
  new URL("../dist/ui/child-card-host.mjs", import.meta.url).href
)) as typeof import("../src/ui/child-card-host.mjs");

function fixture() {
  const children: (Node | string)[] = [];
  const container = {
    replaceChildren: (...next: (Node | string)[]) => {
      children.splice(0, children.length, ...next);
    },
  };
  return { container, children };
}

function card(localName: string) {
  return {
    localName,
    hass: undefined as HomeAssistant | undefined,
    setConfig() {},
  };
}

const allowed = ["tile", "custom:test-child"];
const asHelpers = (
  factory: (config: Record<string, unknown>) => ReturnType<typeof card>,
) =>
  ({
    createCardElement: factory,
  }) as unknown as Awaited<
    ReturnType<NonNullable<ChildCardPlatform["loadCardHelpers"]>>
  >;

test("mounts an allowed native child, clones its actions, and forwards HA updates", async () => {
  const { container, children } = fixture();
  const tile = card("hui-tile-card");
  const input = Object.freeze({
    type: "tile",
    entity: "lock.fixture",
    tap_action: Object.freeze({
      action: "toggle",
      confirmation: Object.freeze({ text: "Confirm action?" }),
    }),
  });
  const host = new ChildCardHost(container, allowed, {
    loadCardHelpers: async () =>
      asHelpers((config) => {
        assert.deepEqual(config, input);
        assert.notEqual(config.tap_action, input.tap_action);
        return tile;
      }),
  });
  const initial = { states: {} };
  host.hass = initial;
  assert.equal(await host.setConfig(input), "mounted");
  assert.deepEqual(children, [tile]);
  assert.equal(tile.hass, initial);
  const next = { states: {} };
  host.hass = next;
  assert.equal(tile.hass, next);
  assert.equal(await host.setConfig(undefined), "empty");
  host.hass = { states: {} };
  assert.deepEqual(children, []);
  assert.equal(tile.hass, next);
});

test("only creates explicitly allowed and already registered custom children", async () => {
  const [a, b] = [fixture(), fixture()];
  let loads = 0;
  class Registered extends EventTarget {}
  const platform = {
    customElements: {
      get: (tag: string) =>
        tag === "test-child"
          ? (Registered as unknown as CustomElementConstructor)
          : undefined,
    },
    loadCardHelpers: async () => {
      loads++;
      return asHelpers(() => card("test-child"));
    },
  };
  const hostA = new ChildCardHost(
    a.container,
    [
      ...allowed,
      "custom:missing-child",
      "custom:harborline-header",
      "markdown",
    ],
    platform,
  );
  const hostB = new ChildCardHost(b.container, allowed, platform);
  for (const input of [
    { type: "custom:missing-child" },
    { type: "custom:harborline-header" },
    { type: "custom:unknown-type" },
    { type: "markdown", content: "<script></script>" },
    [{ type: "tile" }],
    { type: "tile", value: () => null },
  ])
    assert.equal(await hostA.setConfig(input), "unavailable");
  assert.equal(loads, 0);
  const config = { type: "custom:test-child" };
  assert.equal(await hostA.setConfig(config), "mounted");
  assert.equal(await hostB.setConfig(config), "mounted");
  assert.notEqual(a.children[0], b.children[0]);
  hostA.clear();
  assert.equal(a.children.length, 0);
  assert.equal(b.children.length, 1);
});

test("isolates missing helper, rejected loader, and HA error-card responses", async () => {
  const { container, children } = fixture();
  for (const platform of [
    {},
    {
      loadCardHelpers: async () => {
        throw new Error("Unavailable");
      },
    },
    {
      loadCardHelpers: async () => asHelpers(() => card("hui-error-card")),
    },
  ]) {
    const host = new ChildCardHost(container, allowed, platform);
    assert.equal(await host.setConfig({ type: "tile" }), "unavailable");
    assert.deepEqual(children, []);
  }
});

test("clearing or replacing a pending mount invalidates stale async work", async () => {
  const { container, children } = fixture();
  type Helpers = Awaited<
    ReturnType<NonNullable<ChildCardPlatform["loadCardHelpers"]>>
  >;
  const pending: ((helpers: Helpers) => void)[] = [];
  const host = new ChildCardHost(container, allowed, {
    loadCardHelpers: () => new Promise((resolve) => pending.push(resolve)),
  });
  const old = host.setConfig({ type: "tile", entity: "light.old" });
  const current = host.setConfig({ type: "tile", entity: "light.new" });
  pending[1](asHelpers(() => card("hui-tile-card")));
  assert.equal(await current, "mounted");
  pending[0](asHelpers(() => assert.fail("do not build stale children")));
  assert.equal(await old, "superseded");
  assert.equal(children.length, 1);

  const disconnected = host.setConfig({ type: "tile" });
  host.clear();
  pending[2](asHelpers(() => assert.fail("do not build after clear")));
  assert.equal(await disconnected, "superseded");
  assert.deepEqual(children, []);
});

test("a generic card can mount native markup and installed third-party controls without enabling Harborline recursion", async () => {
  const { container, children } = fixture();
  const configTypes: string[] = [];
  const platform = {
    customElements: { get: () => class {} as CustomElementConstructor },
    loadCardHelpers: async () =>
      asHelpers((config) => {
        configTypes.push(String(config.type));
        return card(
          String(config.type).startsWith("custom:")
            ? String(config.type).slice(7)
            : "hui-" + config.type + "-card",
        );
      }),
  };
  const host = new ChildCardHost(
    container,
    ["markdown", "picture-entity", "custom:harborline-calendar"],
    platform,
    {
      allowInstalledCustom: true,
    },
  );
  assert.equal(
    await host.setConfig({ type: "custom:mini-graph-card" }),
    "mounted",
  );
  assert.equal(
    await host.setConfig({ type: "custom:harborline-card" }),
    "unavailable",
  );
  assert.equal(await host.setConfig({ type: "vertical-stack" }), "unavailable");
  assert.equal(
    await host.setConfig({ type: "markdown", content: "A fixture" }),
    "mounted",
  );
  assert.equal(
    (children[0] as Element | undefined)?.localName,
    "hui-markdown-card",
  );
  assert.equal(
    await host.setConfig({ type: "picture-entity", entity: "camera.fixture" }),
    "mounted",
  );
  assert.equal((children[0] as Element).localName, "hui-picture-entity-card");
  assert.equal(
    await host.setConfig({ type: "custom:harborline-calendar" }),
    "unavailable",
  );
  assert.equal(
    await host.setConfig({ type: "custom:harborline-header" }),
    "unavailable",
  );
  assert.equal(
    await host.setConfig({ type: "custom:calendar-card-pro" }),
    "mounted",
  );
  assert.deepEqual(configTypes, [
    "custom:mini-graph-card",
    "markdown",
    "picture-entity",
    "custom:calendar-card-pro",
  ]);
});

test("uninstalled Calendar Card Pro remains unavailable and never invokes card helpers", async () => {
  const { container, children } = fixture();
  const host = new ChildCardHost(
    container,
    ["picture-entity"],
    {
      customElements: { get: () => undefined },
      loadCardHelpers: async () =>
        assert.fail("Missing optional card must not invoke HA helpers"),
    },
    { allowInstalledCustom: true },
  );
  assert.equal(
    await host.setConfig({
      type: "custom:calendar-card-pro",
      entities: ["calendar.fixture"],
    }),
    "unavailable",
  );
  assert.deepEqual(children, []);
});
test("a lazy native History Graph mounts through Home Assistant after its placeholder registers", async () => {
  const { container, children } = fixture();
  let registered = false;
  let creations = 0;
  const platform = {
    customElements: {
      get: () => undefined,
      whenDefined: async (tag: string) => {
        assert.equal(tag, "hui-history-graph-card");
        registered = true;
        return class {} as CustomElementConstructor;
      },
    },
    loadCardHelpers: async () =>
      asHelpers(() => {
        ++creations;
        if (registered) return card("hui-history-graph-card");
        return { localName: "hui-history-graph-card" } as ReturnType<
          typeof card
        >;
      }),
  };
  const host = new ChildCardHost(container, ["history-graph"], platform, {
    allowInstalledCustom: true,
  });
  assert.equal(await host.setConfig({ type: "history-graph" }), "mounted");
  assert.equal(creations, 2);
  assert.equal((children[0] as Element).localName, "hui-history-graph-card");
});

test("an installed custom child without HA helpers uses its public element contract", async () => {
  const { container, children } = fixture();
  const input = {
    type: "custom:calendar-card-pro",
    entities: [{ entity: "calendar.fixture" }],
  };
  let configured: object | undefined;
  const child = {
    ...card("calendar-card-pro"),
    setConfig(config: object) {
      configured = config;
    },
  };
  const doc = {
    createElement: (tag: string) => {
      assert.equal(tag, "calendar-card-pro");
      return child;
    },
  } as unknown as Document;
  const platform = {
    customElements: {
      get: (tag: string) =>
        tag === "calendar-card-pro"
          ? (class {} as CustomElementConstructor)
          : undefined,
    },
    document: doc,
  };
  const host = new ChildCardHost(container, ["picture-entity"], platform, {
    allowInstalledCustom: true,
  });
  const hass = { states: {} };
  host.hass = hass;
  assert.equal(await host.setConfig(input), "mounted");
  assert.deepEqual(configured, input);
  assert.notEqual(configured, input);
  assert.equal(child.hass, hass);
  assert.deepEqual(children, [child]);
  assert.equal(
    await host.setConfig({ type: "picture-entity", entity: "camera.fixture" }),
    "unavailable",
    "Native cards still require HA helpers",
  );
  const helperError = new ChildCardHost(
    container,
    ["picture-entity"],
    {
      ...platform,
      loadCardHelpers: async () => asHelpers(() => card("hui-error-card")),
    },
    { allowInstalledCustom: true },
  );
  assert.equal(
    await helperError.setConfig(input),
    "unavailable",
    "Do not ignore an HA helper error",
  );
});

test("only opt-in composition slots can mount registered Harborline leaf cards, never recursive wrappers", async () => {
  const { container, children } = fixture();
  const constructed: string[] = [];
  const platform = {
    customElements: {
      get: (tag: string) =>
        tag === "harborline-missing"
          ? undefined
          : (class {} as CustomElementConstructor),
    },
    loadCardHelpers: async () =>
      asHelpers((config) => {
        constructed.push(String(config.type));
        return card(String(config.type).slice(7));
      }),
  };
  const regular = new ChildCardHost(container, ["tile"], platform, {
    allowInstalledCustom: true,
  });
  const wide = new ChildCardHost(container, ["tile"], platform, {
    allowInstalledCustom: true,
    allowHarborlineLeaf: true,
  });
  const leaf = {
    type: "custom:harborline-team-scoreboard",
    presentation: "card",
  };
  assert.equal(await regular.setConfig(leaf), "unavailable");
  for (const type of [
    "custom:harborline-card",
    "custom:harborline-header",
    "custom:harborline-missing",
  ])
    assert.equal(await wide.setConfig({ type }), "unavailable");
  assert.deepEqual(constructed, []);
  assert.equal(await wide.setConfig(leaf), "mounted");
  assert.equal(children.length, 1);
  assert.deepEqual(constructed, [leaf.type]);
  wide.clear();
  assert.equal(children.length, 0);
});

test("wide slot waits for asynchronous Harborline leaf registration and ignores a superseded mount", async () => {
  const { container, children } = fixture();
  const constructed: string[] = [];
  let registered = false;
  let resolveDefinition!: (constructor: CustomElementConstructor) => void;
  const definition = new Promise<CustomElementConstructor>((resolve) => {
    resolveDefinition = resolve;
  });
  const Constructor = class {} as CustomElementConstructor;
  const platform = {
    customElements: {
      get: () => (registered ? Constructor : undefined),
      whenDefined: () => definition,
    },
    loadCardHelpers: async () =>
      asHelpers((config) => {
        constructed.push(String(config.type));
        return card(String(config.type).slice(7));
      }),
  };
  const wide = new ChildCardHost(container, ["tile"], platform, {
    allowInstalledCustom: true,
    allowHarborlineLeaf: true,
  });
  const first = wide.setConfig({
    type: "custom:harborline-weather",
    compact: false,
  });
  wide.clear();
  const second = wide.setConfig({
    type: "custom:harborline-weather",
    compact: false,
  });
  assert.deepEqual(constructed, []);
  registered = true;
  resolveDefinition(Constructor);
  assert.equal(await first, "superseded");
  assert.equal(await second, "mounted");
  assert.deepEqual(constructed, ["custom:harborline-weather"]);
  assert.equal(children.length, 1);
});
