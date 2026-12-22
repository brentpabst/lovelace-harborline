import assert from "node:assert/strict";
import { test } from "node:test";

const registry = new Map<string, CustomElementConstructor>();
const picker = { customCards: [] as Array<{ type: string }> };
Object.defineProperties(globalThis, {
  HTMLElement: { configurable: true, value: class {} },
  customElements: {
    configurable: true,
    value: {
      get: (tag: string) => registry.get(tag),
      define: (tag: string, ctor: CustomElementConstructor) => {
        assert(!registry.has(tag), "Duplicate card: " + tag);
        registry.set(tag, ctor);
      },
    },
  },
  window: { configurable: true, value: picker },
});
const built = (path: string) =>
  new URL("../dist/" + path, import.meta.url).href;

test("Hockey uses the neutral Team Tracker class without registering its mobile sibling", async () => {
  const { NavyTeamTracker } = await import(
    built("features/team-tracker-base.mjs")
  );
  assert.equal(registry.size, 0);
  await import(built("features/hockey.mjs"));
  assert.deepEqual(
    [...registry.keys()],
    ["harborline-ui-home-team-scoreboard"],
  );
  const hockey = registry.get("harborline-ui-home-team-scoreboard")!;
  assert.equal(Object.getPrototypeOf(hockey), NavyTeamTracker);
});

test("Team Tracker registration is explicit and idempotent after Scoreboard", async () => {
  const { registerTeamTracker } = await import(
    built("features/team-tracker-base.mjs")
  );
  registerTeamTracker();
  registerTeamTracker();
  assert.deepEqual(
    [...registry.keys()],
    ["harborline-ui-home-team-scoreboard", "harborline-ui-home-team-tracker"],
  );
  assert.equal(
    picker.customCards.filter(
      (card) => card.type === "harborline-ui-home-team-tracker",
    ).length,
    1,
  );
});
