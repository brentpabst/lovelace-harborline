import assert from "node:assert/strict";
import { test } from "node:test";

const registry = new Map<string, CustomElementConstructor>();
Object.defineProperties(globalThis, {
  HTMLElement: { configurable: true, value: class {} },
  customElements: {
    configurable: true,
    value: {
      get: (name: string) => registry.get(name),
      define: (name: string, ctor: CustomElementConstructor) => {
        assert(!registry.has(name), "Duplicate card registration: " + name);
        registry.set(name, ctor);
      },
    },
  },
  window: { configurable: true, value: {} },
});

const built = (path: string) =>
  new URL("../dist/" + path, import.meta.url).href;

test("Weather can declare its canonical elements without Home registration or registry waits", async () => {
  await import(built("ui/lovelace-card.mjs"));
  assert.equal(
    registry.size,
    0,
    "Neutral base import should not register a tag",
  );
  const { registerWeatherFamily } = await import(
    built("features/weather-register.mjs")
  );
  assert.equal(registry.size, 0, "Registrar import should not register a tag");
  registerWeatherFamily();

  for (const name of [
    "harborline-weather",
    "harborline-weather-alerts",
    "harborline-weather-details",
    "harborline-air-quality",
    "harborline-weather-forecast",
    "harborline-weather-rain",
    "harborline-weather-history",
  ])
    assert(registry.has(name), "Missing Weather tag: " + name);

  assert.equal(registry.size, 7);
  assert(!registry.has("harborline-ui-home-team-tracker"));
  assert(!registry.has("harborline-ui-home-calendar"));
  const entries = [...registry];
  const picker = (
    globalThis.window as unknown as { customCards: { type: string }[] }
  ).customCards;
  const before = picker.map((card) => card.type);
  registerWeatherFamily();
  assert.deepEqual([...registry], entries);
  assert.deepEqual(
    picker.map((card) => card.type),
    before,
  );
});
