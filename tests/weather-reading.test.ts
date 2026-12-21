import assert from "node:assert/strict";
import { test } from "node:test";

const registry = new Map<string, CustomElementConstructor>();
Object.defineProperties(globalThis, {
  HTMLElement: { configurable: true, value: class {} },
  customElements: {
    configurable: true,
    value: {
      get: (tag: string) => registry.get(tag),
      define: (tag: string, ctor: CustomElementConstructor) =>
        registry.set(tag, ctor),
    },
  },
  window: { configurable: true, value: {} },
});

const built = (file: string) =>
  new URL("../dist/" + file, import.meta.url).href;
const { isCalmWind, weatherNumber } = await import(
  built("weather-reading.mjs")
);
const { createCurrentWeather } = await import(
  built("features/current-weather.mjs")
);
const { registerStationCards } = await import(
  built("features/station-weather.mjs")
);

const speed = "sensor.harborline_example_wind_speed";
const bearing = "sensor.harborline_example_wind_bearing";
const forecast = "weather.harborline_example_forecast";

class FixtureCard {
  cfg = Object.freeze({
    presentation: "wind",
    entity: forecast,
    wind: speed,
    entities: Object.freeze({ wind_speed: speed, wind_direction: bearing }),
  });
  locale = "en";
  timezone = "UTC";
  states: Readonly<Record<string, object>>;
  constructor(state: string) {
    this.states = Object.freeze({
      [speed]: Object.freeze({
        state,
        attributes: Object.freeze({ unit_of_measurement: "mph" }),
      }),
      [bearing]: Object.freeze({ state: "270" }),
      [forecast]: Object.freeze({
        attributes: Object.freeze({ wind_speed: 9, wind_speed_unit: "mph" }),
      }),
    });
  }
  entity(id: string) {
    return this.states[id];
  }
  state() {
    return undefined;
  }
  cardHeader() {
    return "";
  }
}
const dependencies = {
  Base: FixtureCard,
  html: String,
  localDate: (value: Date) => value.toISOString(),
  entityId: (value: unknown, domain?: string) =>
    typeof value === "string" &&
    (domain
      ? value.startsWith(domain + ".")
      : /^[a-z_]+\.[a-z0-9_]+$/.test(value)),
  syncSectionStyles: () => {},
  clearSectionStyles: () => {},
};
const Overview = createCurrentWeather(FixtureCard, dependencies);
registerStationCards({ ...dependencies, Weather: Overview });
const Wind = registry.get("harborline-weather-trend") as unknown as {
  prototype: { render(): string };
};

test("shared weather scalars keep calm zero distinct from missing values", () => {
  for (const raw of Object.freeze([
    null,
    undefined,
    "",
    "unknown",
    "unavailable",
    Infinity,
    "NaN",
  ])) {
    assert.equal(weatherNumber(raw), null);
    assert.equal(isCalmWind(weatherNumber(raw)), false);
  }
  assert.equal(weatherNumber("0"), 0);
  assert.equal(isCalmWind(weatherNumber("0")), true);
  assert.equal(weatherNumber("1.25"), 1.25);
});

test("overview and station preserve station priority, calm, and unknown on immutable fixtures", () => {
  for (const [state, reading, rendered] of [
    ["0", 0, /<strong class="wx-mid">Calm<\/strong>/],
    ["unavailable", null, /<strong class="wx-mid">—<\/strong>/],
    ["1.25", 1.25, /<strong class="wx-mid">1\.3 mph<\/strong>/],
  ] as const) {
    const fixture = new FixtureCard(state);
    const snapshot = JSON.stringify(fixture);
    assert.deepEqual(
      Overview.prototype.reading.call(
        Object.assign(Object.create(Overview.prototype), fixture),
        "wind",
      ),
      { value: reading, unit: "mph" },
    );
    assert.match(
      Wind.prototype.render.call(
        Object.assign(Object.create(Wind.prototype), fixture),
      ),
      rendered,
    );
    assert.equal(JSON.stringify(fixture), snapshot);
  }
});
