import assert from "node:assert/strict";
import { test } from "node:test";
import type { EntityState } from "../src/types.js";

const registry = new Map<string, { prototype: object }>();
Object.defineProperties(globalThis, {
  HTMLElement: { value: class {} },
  window: { value: {} },
  customElements: {
    value: {
      get: (name: string) => registry.get(name),
      define: (name: string, element: { prototype: object }) =>
        registry.set(name, element),
    },
  },
});
const { createHomeSecurityCard } = await import(
  new URL("../dist/features/home-security.mjs", import.meta.url).href
);
const {
  activityEventTitle,
  discoverActivitySources,
  HarborlineSecurityTimeline,
} = await import(
  new URL("../dist/features/activity.mjs", import.meta.url).href
);
await import(
  new URL("../dist/features/security-cameras.mjs", import.meta.url).href
);
const alarm = "alarm_control_panel.demo";
const lock = "lock.demo";
const state: Record<string, EntityState> = {
  [alarm]: { state: "disarmed", attributes: {} },
  [lock]: {
    state: "unlocked",
    attributes: { friendly_name: "Front door <custom>" },
  },
};
class MockSecurityBase {
  locale = "cs-CZ";
  cfg = {
    alarm,
    groups: { locks: [{ entity: lock, name: "Front door <custom>" }] },
  };
  dialog = { addEventListener() {} };
  entity(id: string) {
    return state[id];
  }
  state(id: string) {
    return this.entity(id)?.state;
  }
}
test("Czech summary translates device states, retains configured display names and safety target logic", () => {
  const Security = createHomeSecurityCard({
    Base: MockSecurityBase,
    html: String,
    entityId: (id: unknown, d: string) =>
      typeof id === "string" && id.startsWith(d + "."),
  });
  const card = new Security();
  const locks = card.groupData.find((g: { key: string }) => g.key === "locks");
  assert.equal(locks.name, "Zámky");
  assert.equal(locks.summary, "Odemčeno: 1");
  assert.equal(locks.items[0].name, "Front door <custom>");
  assert.equal(locks.items[0].label, "Odemčeno");
  assert.equal(card.alarmData.label, "Odjištěno");
  card.locale = "en-US";
  assert.equal(
    card.groupData.find((g: { key: string }) => g.key === "locks").summary,
    "1 unlocked",
  );
});
test("Timeline event labels are translated without changing user name or recorded state", () => {
  const event = {
    key: "demo",
    entity: lock,
    when: 0,
    title: "Front door <custom> locked",
    kind: "entry",
    icon: "lock",
    label: "Entry points",
    recordState: "locked",
  };
  assert.equal(
    activityEventTitle(event, "cs-CZ"),
    "Zamčeno: Front door <custom>",
  );
  assert.equal(activityEventTitle(event, "en-US"), event.title);
  assert.equal(event.recordState, "locked");
  assert.equal(
    activityEventTitle(
      {
        ...event,
        title: "Alarm armed away",
        kind: "alarm",
        recordState: "armed_away",
      },
      "cs-CZ",
    ),
    "Alarm zajištěn mimo domov",
  );
});
test("explicit inferred timeline source waits for registry and resolves on the actual hass setter", () => {
  const config = [{ entity: lock }];
  assert.equal(discoverActivitySources(config).unresolved, 1);
  const mock = {
    locale: "cs-CZ",
    _hass: undefined,
    _config: { sources: [] },
    _configuredSources: config,
    _unresolvedSources: 1,
    _detail: { open: false },
    _partition: {},
    _filter: "all",
    toggleAttribute() {},
    _reset() {},
    _render() {},
    _refresh() {},
  };
  const setter = Object.getOwnPropertyDescriptor(
    HarborlineSecurityTimeline.prototype,
    "hass",
  )?.set;
  assert(setter);
  setter.call(mock, {
    states: state,
    entities: { [lock]: { entity_id: lock, device_id: "demo" } },
  });
  assert.equal(mock._unresolvedSources, 0);
  assert.deepEqual(
    mock._config.sources.map((source: { entity: string }) => source.entity),
    [lock],
  );
});

test("camera detection labels follow locale while explicit user mappings are retained", () => {
  const camera = registry.get("harborline-security-cameras");
  assert(camera);
  const prototype = camera.prototype as {
    rank: (entry: object) => { label: string; priority: number };
  };
  const entity = "event.demo";
  const mock = {
    locale: "cs-CZ",
    config: { event_hold_seconds: 40 },
    state: () => ({
      state: new Date().toISOString(),
      attributes: { event_type: "person" },
    }),
  };
  const call = (detector: object) =>
    prototype.rank.call(mock, { detections: [detector], motion: [] });
  assert.equal(call({ entity, priority: 2 }).label, "Osoba");
  assert.equal(
    call({ entity, priority: 2, labels: { person: "Custom visitor" } }).label,
    "Custom visitor",
  );
  assert.equal(call({ entity, priority: 3 }).priority, 3);
});
