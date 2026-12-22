import assert from "node:assert/strict";
import { test } from "node:test";

const alarmTag = "harborline-ui-security-alarm-panel";
const entryTag = "harborline-ui-security-entry-points";
const registry = new Map<string, CustomElementConstructor>();
const host = { customCards: [] as Array<{ type: string; preview: boolean }> };
Object.defineProperties(globalThis, {
  HTMLElement: { value: class {} },
  window: { value: host },
  customElements: {
    value: {
      get: (name: string) => registry.get(name),
      define: (name: string, element: CustomElementConstructor) => {
        assert(!registry.has(name), "Cannot define a custom element twice");
        registry.set(name, element);
      },
    },
  },
});

test("security registrations are inert until requested and selective", async () => {
  const { registerSecurityAlarmPanel, registerSecurityEntryPoints } =
    await import(
      new URL("../dist/features/security-entry-base.mjs", import.meta.url).href
    );
  assert.deepEqual([...registry.keys()], []);
  assert.deepEqual(host.customCards, []);

  registerSecurityEntryPoints();
  assert.deepEqual([...registry.keys()], [entryTag]);
  assert.deepEqual(
    host.customCards.map(({ type }) => type),
    [entryTag],
  );
  registerSecurityEntryPoints();
  assert.equal(host.customCards.length, 1);

  registry.clear();
  host.customCards.length = 0;
  registerSecurityAlarmPanel();
  assert.deepEqual([...registry.keys()], [alarmTag]);
  registerSecurityAlarmPanel();
  assert.deepEqual(
    host.customCards.map(({ type }) => type),
    [alarmTag],
  );

  const alarmConstructor = registry.get(alarmTag);
  await import(
    new URL("../dist/features/security-entry.mjs", import.meta.url).href
  );
  assert.equal(registry.get(alarmTag), alarmConstructor);
  assert.deepEqual([...registry.keys()], [alarmTag, entryTag]);
  assert.deepEqual(
    host.customCards.map(({ type }) => type),
    [alarmTag, entryTag],
  );
  assert.deepEqual(
    host.customCards.map(({ preview }) => preview),
    [false, true],
  );
});
