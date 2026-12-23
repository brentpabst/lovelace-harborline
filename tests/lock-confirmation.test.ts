import assert from "node:assert/strict";
import { test } from "node:test";
import type { EntityStates, HomeAssistant } from "../src/types.js";

type Source = {
  entity: string;
  obstruction?: string;
  health?: string[];
  lock?: string;
  device?: string;
};
type DialogClick = {
  target: { closest(): { dataset: { action: string }; disabled?: boolean } };
  preventDefault(): void;
};
class FakeCard {
  cfg?: { groups: Record<string, Source[]>; read_only?: boolean };
  dialog = {
    open: false,
    addEventListener: (_event: string, cb: (e: DialogClick) => void) => {
      this.dialogClick = cb;
    },
  };
  dialogClick?: (e: DialogClick) => void;
  hass?: HomeAssistant;
  returnAction?: string;
  syncDialog() {}
  entity(id: string) {
    return this.hass?.states[id];
  }
  state(id: string) {
    return this.entity(id)?.state;
  }
  open(view: string) {
    this.returnAction = view;
    this.dialog.open = true;
  }
}
type TestCard = FakeCard & {
  activate(action: string): void;
  submitControl(kind: string): Promise<void>;
};
const cards = new Map<string, new () => TestCard>();
Object.defineProperties(globalThis, {
  customElements: {
    configurable: true,
    value: {
      get: (key: string) => cards.get(key),
      define: (key: string, value: new () => TestCard) => cards.set(key, value),
    },
  },
  window: { configurable: true, value: {} },
});
const { registerSecurityCard } = await import(
  new URL("../dist/features/home-security.mjs", import.meta.url).href
);
registerSecurityCard({
  Base: FakeCard,
  html: String,
  entityId: (id: unknown, domain: string) =>
    typeof id === "string" && id.startsWith(domain + "."),
});

function mockCard(states: EntityStates, groups: Record<string, Source[]>) {
  const Security = cards.get("harborline-security-summary");
  assert(Security);
  const card = new Security();
  const writes: unknown[][] = [];
  card.cfg = { groups };
  card.hass = {
    states,
    callService: async <Response>(...args: unknown[]) => {
      writes.push(args);
      return undefined as Response;
    },
  };
  return { card, writes };
}

test("locks require a new confirmation and respect read-only mode", async () => {
  const id = "lock.harborline_example_lock";
  const { card, writes } = mockCard(
    { [id]: { state: "unlocked", attributes: {} } },
    { locks: [{ entity: id }] },
  );
  await card.submitControl("lock");
  assert.equal(writes.length, 0);
  card.activate("security-lock:" + id);
  assert.equal(card.returnAction, "security-lock-confirm");
  assert.equal(writes.length, 0);
  card.dialogClick?.({
    target: {
      closest: () => ({ dataset: { action: "security-lock-submit" } }),
    },
    preventDefault() {},
  });
  await card.submitControl("lock");
  await card.submitControl("lock");
  assert.deepEqual(writes, [["lock", "lock", {}, { entity_id: id }]]);
  card.cfg!.read_only = true;
  card.dialog.open = false;
  card.activate("security-lock:" + id);
  assert(!card.dialog.open);
  assert.equal(writes.length, 1);
});

test("garage confirm rechecks the obstruction state before a mocked close", async () => {
  const id = "cover.harborline_example_garage";
  const obstructionId = "binary_sensor.harborline_example_obstruction";
  const obstruction = { state: "off", attributes: {} };
  const { card, writes } = mockCard(
    {
      [id]: {
        state: "open",
        attributes: { device_class: "garage", supported_features: 2 },
      },
      [obstructionId]: obstruction,
    },
    { doors: [{ entity: id, obstruction: obstructionId }] },
  );
  card.activate("security-close:" + id);
  assert.equal(card.returnAction, "security-close-confirm");
  obstruction.state = "on";
  await card.submitControl("close");
  assert.equal(writes.length, 0);
  obstruction.state = "unavailable";
  card.dialog.open = false;
  card.activate("security-close:" + id);
  assert(!card.dialog.open);
  obstruction.state = "off";
  card.activate("security-close:" + id);
  await card.submitControl("close");
  assert.deepEqual(writes, [["cover", "close_cover", {}, { entity_id: id }]]);
});

test("paired lock guards apply before opening and again at confirmation", async () => {
  const id = "lock.harborline_example_lock";
  const contact = "binary_sensor.harborline_example_contact";
  const health = "binary_sensor.harborline_example_health";
  const source = { state: "off", attributes: {} };
  const trouble = { state: "off", attributes: {} };
  const { card, writes } = mockCard(
    {
      [id]: { state: "unlocked", attributes: {} },
      [contact]: source,
      [health]: trouble,
    },
    {
      locks: [{ entity: id }],
      doors: [{ entity: contact, lock: id, health: [health] }],
    },
  );
  for (const state of ["on", "unknown", "unavailable"]) {
    source.state = state;
    card.activate("security-lock:" + id);
    assert.equal(card.dialog.open, false);
  }
  source.state = "off";
  trouble.state = "on";
  card.activate("security-lock:" + id);
  assert.equal(card.dialog.open, false);
  trouble.state = "off";
  card.cfg!.groups.doors.push({
    entity: "binary_sensor.harborline_example_ambiguous",
    lock: id,
  });
  card.activate("security-lock:" + id);
  assert.equal(card.dialog.open, false);
  card.cfg!.groups.doors.pop();
  card.activate("security-lock:" + id);
  assert.equal(card.dialog.open, true);
  card.dialog.open = false;
  await card.submitControl("lock");
  assert.equal(writes.length, 0);
  card.activate("security-lock:" + id);
  source.state = "on";
  await card.submitControl("lock");
  assert.equal(writes.length, 0);
  source.state = "off";
  card.activate("security-lock:" + id);
  await card.submitControl("lock");
  assert.deepEqual(writes, [["lock", "lock", {}, { entity_id: id }]]);
});
