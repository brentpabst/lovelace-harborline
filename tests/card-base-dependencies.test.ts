import assert from "node:assert/strict";
import { test } from "node:test";

const registry = new Map<string, CustomElementConstructor>();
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
  window: { configurable: true, value: {} },
});
const built = (path: string) =>
  new URL("../dist/" + path, import.meta.url).href;

test("Climate and Security Entry register without unrelated Home tags", async () => {
  const { HarborlineCard } = await import(built("ui/lovelace-card.mjs"));
  await import(built("features/climate.mjs"));
  assert.deepEqual(
    [...registry.keys()],
    ["harborline-climate"],
  );
  const climate = registry.get("harborline-climate")!;
  assert(Object.getPrototypeOf(climate) === HarborlineCard);

  await import(built("features/security-entry.mjs"));
  assert.deepEqual(
    [...registry.keys()],
    [
      "harborline-climate",
      "harborline-security-alarm",
      "harborline-security-entry",
    ],
  );
  const entry = registry.get("harborline-security-entry")!;
  assert(
    Object.getPrototypeOf(Object.getPrototypeOf(entry)) === HarborlineCard,
  );
});
