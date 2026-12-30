import assert from "node:assert/strict";
import { test } from "node:test";

test("TV registers one canonical picker entry", async () => {
  const cards: { type: string; name: string; description?: string }[] = [];
  const registry = new Map<string, unknown>();
  Object.defineProperties(globalThis, {
    HTMLElement: { configurable: true, value: class {} },
    window: { configurable: true, value: { customCards: cards } },
    customElements: {
      configurable: true,
      value: {
        get: (tag: string) => registry.get(tag),
        define: (tag: string, value: unknown) => registry.set(tag, value),
      },
    },
  });
  await import(new URL("../dist/features/tv.mjs", import.meta.url).href);
  assert.deepEqual([...registry.keys()], ["harborline-tv"]);
  const type = registry.get("harborline-tv") as { getStubConfig(): object };
  assert.deepEqual(type.getStubConfig(), {});
  assert.equal(cards.length, 1);
  assert.equal(cards[0]?.type, "harborline-tv");
  assert.match(cards[0]?.description ?? "", /media_player/i);
});
