import assert from "node:assert/strict";
import { test } from "node:test";

test("station conditions registers only its selected tag, without a weather editor or sibling cards", async () => {
  const elements = new Map<string, CustomElementConstructor>();
  const browser = { customCards: [] as { type: string }[] };
  Object.defineProperties(globalThis, {
    HTMLElement: { configurable: true, value: class {} },
    customElements: {
      configurable: true,
      value: {
        get: (name: string) => elements.get(name),
        define: (name: string, type: CustomElementConstructor) => {
          assert(!elements.has(name), "duplicate registration: " + name);
          elements.set(name, type);
        },
      },
    },
    window: { configurable: true, value: browser },
  });
  const built = (path: string) =>
    new URL("../dist/features/" + path, import.meta.url).href;
  const { createCurrentWeather } = await import(built("current-weather.mjs"));
  const { registerStationCards } = await import(built("station-weather.mjs"));
  class Base {}
  const shared = {
    html: String,
    localDate: (d: Date) => d.toISOString(),
    entityId: (v: unknown) => typeof v === "string",
  };
  const Weather = createCurrentWeather(Base, shared);
  assert.deepEqual(
    [...elements.keys()],
    [],
    "constructing weather classes must be inert",
  );
  const options = {
    ...shared,
    Base,
    Weather,
    syncSectionStyles: () => {},
    clearSectionStyles: () => {},
  };
  const tag = "harborline-ui-station-local";
  registerStationCards(options, tag);
  registerStationCards(options, tag);
  assert.deepEqual([...elements.keys()], [tag]);
  assert.deepEqual(
    browser.customCards.map((card) => card.type),
    [tag],
  );
  registerStationCards(options);
  registerStationCards(options);
  assert.equal(
    elements.size,
    7,
    "full suite must still expose all seven station tags",
  );
  assert.equal(browser.customCards.length, 7, "picker entries stay unique");
  assert(!elements.has("harborline-ui-home-weather-editor"));
});
