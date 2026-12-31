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
const cardinal = "sensor.harborline_example_wind_cardinal";
const gust = "sensor.harborline_example_wind_gust";
const lull = "sensor.harborline_example_wind_lull";
const forecast = "weather.harborline_example_forecast";

class FixtureCard {
  cfg = Object.freeze({
    presentation: "wind",
    entity: forecast,
    ambient_motion: false,
    wind: speed,
    entities: Object.freeze({
      wind_speed: speed,
      wind_direction: bearing,
      wind_cardinal: cardinal,
      wind_gust: gust,
      wind_lull: lull,
    }),
  });
  locale = "en";
  timezone = "UTC";
  states: Readonly<Record<string, object>>;
  constructor(state: string, unit = "mph") {
    const instant = new Date().toISOString();
    this.states = Object.freeze({
      [speed]: Object.freeze({
        state,
        attributes: Object.freeze({ unit_of_measurement: unit }),
      }),
      [bearing]: Object.freeze({ state: "270" }),
      [cardinal]: Object.freeze({ state: "W" }),
      [gust]: Object.freeze({
        entity_id: gust,
        state,
        attributes: Object.freeze({ unit_of_measurement: unit }),
        last_updated: instant,
      }),
      [lull]: Object.freeze({
        state: "0",
        attributes: Object.freeze({ unit_of_measurement: unit }),
      }),
      [forecast]: Object.freeze({
        state: "sunny",
        attributes: Object.freeze({ wind_speed: 9, wind_speed_unit: "mph" }),
      }),
    });
  }
  entity(id: string) {
    return this.states[id];
  }
  state(id: string) {
    return (this.entity(id) as { state?: string } | undefined)?.state;
  }
  cardHeader() {
    return "";
  }
}
const dependencies = {
  Base: FixtureCard,
  html: String,
  localDate: (
    value: Date,
    timeZone?: string,
    options?: Intl.DateTimeFormatOptions,
    locale?: string,
  ) => new Intl.DateTimeFormat(locale, { timeZone, ...options }).format(value),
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
const Current = registry.get("harborline-weather") as unknown as {
  prototype: { render(): string };
};
const Wind = registry.get("harborline-weather-details") as unknown as {
  prototype: { render(): string };
};

test("shared weather scalars reject missing and invalid observations", () => {
  for (const raw of Object.freeze([
    null,
    undefined,
    "",
    "  ",
    "unknown",
    "unavailable",
    Infinity,
    "NaN",
    false,
    [],
    {},
  ])) {
    assert.equal(weatherNumber(raw), null);
    assert.equal(isCalmWind(weatherNumber(raw), "mph"), false);
  }
  assert.equal(weatherNumber("0"), 0);
  assert.equal(weatherNumber("1.25"), 1.25);
  assert.equal(isCalmWind(-1, "mph"), false);
  assert.equal(isCalmWind("1.25", "mph"), false);
  for (const unit of ["", undefined, null, "unknown", "°C"]) {
    assert.equal(isCalmWind(0, unit), false);
    assert.equal(isCalmWind(2, unit), false);
  }
});

test("Calm is strictly below one knot, before rounding, in each wind unit", () => {
  for (const [unit, threshold] of [
    ["kn", 1],
    ["kt", 1],
    ["kts", 1],
    ["knot", 1],
    ["knots", 1],
    ["mph", 1852 / 1609.344],
    ["mi/h", 1852 / 1609.344],
    ["km/h", 1.852],
    ["kph", 1.852],
    ["m/s", 1852 / 3600],
  ] as const) {
    assert.equal(isCalmWind(0, unit), true, unit);
    assert.equal(isCalmWind(threshold - 0.000001, unit), true, unit);
    assert.equal(isCalmWind(threshold, unit), false, unit);
    assert.equal(isCalmWind(threshold + 0.000001, unit), false, unit);
  }
  assert.equal(isCalmWind(1.15, " MPH "), true);
  assert.equal(isCalmWind(1.16, "mph"), false);
});

test("overview and station preserve station priority, display calm without direction, and leave observations immutable", () => {
  for (const [state, unit, reading, calm, rendered] of [
    ["0", "mph", 0, true, /<strong class="wx-mid">Calm<\/strong>/],
    ["1.15", "mph", 1.15, true, /<strong class="wx-mid">Calm<\/strong>/],
    ["1.16", "mph", 1.16, false, /<strong class="wx-mid">1\.2 mph<\/strong>/],
    ["0.99", "kn", 0.99, true, /<strong class="wx-mid">Calm<\/strong>/],
    ["1", "kn", 1, false, /<strong class="wx-mid">1\.0 kn<\/strong>/],
    ["1.85", "km/h", 1.85, true, /<strong class="wx-mid">Calm<\/strong>/],
    [
      "1.852",
      "km/h",
      1.852,
      false,
      /<strong class="wx-mid">1\.9 km\/h<\/strong>/,
    ],
    ["0.51", "m/s", 0.51, true, /<strong class="wx-mid">Calm<\/strong>/],
    ["unavailable", "mph", null, false, /<strong class="wx-mid">—<\/strong>/],
    ["0", "", 0, false, /<strong class="wx-mid">0\.0<\/strong>/],
  ] as const) {
    const fixture = new FixtureCard(state, unit);
    const snapshot = JSON.stringify(fixture);
    const overview = Object.assign(Object.create(Overview.prototype), fixture);
    assert.deepEqual(overview.reading("wind"), { value: reading, unit });
    const weather = overview.weatherData();
    assert.equal(weather.direction, "W"); // Raw metadata is still available.
    for (const output of [
      overview.render(),
      overview.details("weather").body,
    ]) {
      assert.equal(
        output.includes('aria-label="Wind: calm"'),
        calm,
        state + unit,
      );
      if (calm) assert.doesNotMatch(output, /Wind[^"]*from W/);
    }

    const wind = Object.assign(Object.create(Wind.prototype), fixture);
    const output = wind.render();
    assert.match(output, rendered, state + unit);
    assert.deepEqual(
      [...output.matchAll(/<span>(Lull|Gust|Max Gust)<\/span>/g)].map(
        (match) => match[1],
      ),
      ["Lull", "Gust", "Max Gust"],
      state + unit,
    );
    assert.equal(
      output.includes('class="wx-needle"'),
      !calm && reading !== null,
    );
    assert.equal(output.includes('class="wx-vane"'), !calm && reading !== null);
    assert.equal(output.includes("From W · 270°"), !calm && reading !== null);
    if (calm) {
      assert.match(output, /<p class="wx-wind-dir" aria-hidden="true"><\/p>/);
      assert.match(output, /<span>Gust<\/span><strong>Calm<\/strong>/);
    } else if (reading !== null) {
      assert.match(output, /<\/svg><p class="wx-wind-dir">From W · 270°<\/p>/);
    }
    assert.equal(JSON.stringify(fixture), snapshot);
  }
});

test("light southeast wind remains visible for local and forecast-only conditions", () => {
  const fixture = new FixtureCard("2.4606299", "mph");
  const states = Object.freeze({
    ...fixture.states,
    [bearing]: Object.freeze({ state: "130" }),
    [cardinal]: Object.freeze({ state: "SE" }),
    [forecast]: Object.freeze({
      state: "sunny",
      attributes: Object.freeze({
        wind_speed: 2.4606299,
        wind_speed_unit: "mph",
        wind_bearing: 130,
      }),
    }),
  });
  const overview = Object.assign(Object.create(Overview.prototype), fixture, {
    states,
  });
  const wind = Object.assign(Object.create(Wind.prototype), fixture, {
    states,
  });
  for (const output of [overview.render(), overview.details("weather").body]) {
    assert.match(output, /2\.5 mph SE/);
    assert.doesNotMatch(output, /aria-label="Wind: calm"/);
  }
  assert.match(wind.render(), /<strong class="wx-mid">2\.5 mph<\/strong>/);
  assert.match(wind.render(), /From SE · 130°/);
  assert.match(wind.render(), /<span>Lull<\/span><strong>Calm<\/strong>/);
  assert.match(wind.render(), /<span>Gust<\/span><strong>2\.5 mph<\/strong>/);
  const forecastOnly = Object.assign(
    Object.create(Overview.prototype),
    fixture,
    {
      cfg: { entity: forecast, ambient_motion: false },
      states: { [forecast]: states[forecast] },
    },
  );
  for (const output of [
    forecastOnly.render(),
    forecastOnly.details("weather").body,
  ]) {
    assert.match(output, /2\.5 mph SE/);
    assert.doesNotMatch(output, /aria-label="Wind: calm"/);
  }
});

test("daily Max Gust uses the largest actual observation today without rounding or changing chart data", () => {
  const fixture = new FixtureCard("0.8", "kn");
  const current = Date.now();
  const today = Date.parse(new Date(current).toISOString().slice(0, 10));
  const history = Object.freeze([
    Object.freeze([today - 1, 50]),
    Object.freeze([today, 0.99]),
  ]);
  const series = Object.freeze({ [gust]: history, [speed]: history });
  const wind = Object.assign(Object.create(Wind.prototype), fixture, {
    gust: Object.freeze({
      rawById: series,
      units: { [gust]: "kn" },
      unverified: [],
    }),
  });
  const snapshot = JSON.stringify(wind);
  assert.match(wind.render(), /<span>Max Gust<\/span><strong>Calm<\/strong>/);
  assert.equal(JSON.stringify(wind), snapshot);
  wind.gust = Object.freeze({
    rawById: Object.freeze({
      [gust]: Object.freeze([Object.freeze([today, 1])]),
    }),
    units: { [gust]: "kn" },
    unverified: [],
  });
  assert.match(wind.render(), /<span>Max Gust<\/span><strong>1 kn<\/strong>/);
});

test("local station metric icons are opt-in without duplicating or changing readings", () => {
  const fixture = new FixtureCard("0");
  const Local = registry.get("harborline-weather") as unknown as {
    prototype: { render(): string };
    getConfigForm(): ReturnType<
      typeof import("../src/ui/editor-schema.mjs").form
    >;
  };
  const editor = Local.getConfigForm();
  assert.deepEqual(
    editor.schema
      .flatMap((field) =>
        "schema" in field && field.name === "display" ? field.schema : [],
      )
      .find((field) => field.name === "show_metric_icons"),
    { name: "show_metric_icons", selector: { boolean: {} }, default: false },
  );
  const humidity = "sensor.harborline_example_humidity";
  const dew = "sensor.harborline_example_dew_point";
  const pressure = "sensor.harborline_example_pressure";
  const trend = "sensor.harborline_example_pressure_trend";
  const states = Object.freeze({
    ...fixture.states,
    [humidity]: { state: "52.6", attributes: { unit_of_measurement: "%" } },
    [dew]: { state: "42.5", attributes: { unit_of_measurement: "°F" } },
    [pressure]: {
      state: "30.125",
      attributes: { unit_of_measurement: "inHg" },
    },
    [trend]: { state: "rising" },
  });
  for (const icons of [undefined, false, true]) {
    const cfg = Object.freeze({
      ...fixture.cfg,
      ...(icons === undefined ? {} : { show_metric_icons: icons }),
      entities: Object.freeze({
        ...fixture.cfg.entities,
        humidity,
        dew_point: dew,
        sea_level_pressure: pressure,
        pressure_trend: trend,
      }),
    });
    const local = Object.assign(Object.create(Local.prototype), fixture, {
      cfg,
      states,
    });
    const snapshot = JSON.stringify(local.cfg);
    const rows = [
      ...local.render().matchAll(/<div class="wx-reading">([\s\S]*?)<\/div>/g),
    ].map((match) => match[1]);
    assert.equal(rows.length, 3);
    assert.deepEqual(
      rows.map((row) =>
        row.match(/<span>(.*?)<\/span><strong>(.*?)<\/strong>/)?.slice(1),
      ),
      [
        ["Humidity", "53%"],
        ["Dew point", "43°F"],
        ["Sea-level pressure", "30.13 inHg ↑"],
      ],
    );
    for (const row of rows) {
      assert.equal(row.includes('class="wx-line-icon"'), icons === true);
      if (icons) assert.match(row, /aria-hidden="true"/);
    }
    assert.equal(JSON.stringify(local.cfg), snapshot);
    for (const [state, arrow] of [
      ["rising", "↑"],
      ["falling", "↓"],
      ["steady", "→"],
      ["unknown", ""],
      ["unavailable", ""],
    ] as const) {
      local.states = { ...states, [trend]: { state } };
      const output = local.render();
      assert.match(
        output,
        new RegExp("30\\.13 inHg" + (arrow ? " " + arrow : "") + "</strong>"),
      );
    }
    local.states = { ...states, [pressure]: { state: "unavailable" } };
    assert.match(
      local.render(),
      /Sea-level pressure<\/span><strong>—<\/strong>/,
    );
    local.states = { ...states, [humidity]: { state: "unavailable" } };
    assert.match(local.render(), /<span>Humidity<\/span><strong>—<\/strong>/);
  }
});

test("inline pressure sparkline uses observed timestamps and omits unavailable or isolated samples", () => {
  const pressure = "sensor.harborline_example_pressure";
  const trend = "sensor.harborline_example_pressure_trend";
  const fixture = new FixtureCard("9");
  const local = Object.assign(Object.create(Current.prototype), fixture, {
    cfg: {
      ...fixture.cfg,
      entities: {
        ...fixture.cfg.entities,
        sea_level_pressure: pressure,
        pressure_trend: trend,
      },
    },
    states: {
      ...fixture.states,
      [pressure]: {
        state: "29.84",
        attributes: { unit_of_measurement: "inHg" },
      },
    },
    pressureKey: pressure + "|inHg",
  });
  const set = (points: [number, number | null][], error = false) =>
    (local.pressureRecord = {
      all: { [pressure]: points },
      units: { [pressure]: "inHg" },
      unverified: [],
      start: 100,
      end: 300,
      error,
    });
  set([
    [100, 29.7],
    [200, 29.84],
    [300, 29.8],
  ]);
  assert.match(local.pressureSparkline(), /M1\.0,14\.0 L20\.0,2\.0 L39\.0,/);
  for (const [state, arrow] of [
    ["rising", "↑"],
    ["falling", "↓"],
    ["steady", "→"],
    ["unknown", ""],
  ] as const) {
    local.states = { ...local.states, [trend]: { state } };
    const markup = local.render();
    assert.ok(
      markup.includes(
        "29.84 inHg" +
          (arrow ? " " + arrow : "") +
          '<svg class="wx-pressure-sparkline"',
      ),
      markup,
    );
  }

  set([
    [100, 29.84],
    [300, 29.84],
  ]);
  assert.match(local.pressureSparkline(), /M1\.0,8\.0 L39\.0,8\.0/);
  set([
    [100, 29.7],
    [150, null],
    [200, 29.8],
    [300, 29.84],
  ]);
  assert.match(local.pressureSparkline(), /M1.*M20.*L39/);
  for (const points of [
    [],
    [[100, 29.84]],
    [
      [100, 29.84],
      [100, 29.8],
    ],
    [
      [100, 29.84],
      [200, null],
      [300, 29.8],
    ],
    [
      [100, 0],
      [300, 29.84],
    ],
  ] as [number, number | null][][]) {
    set(points);
    assert.equal(local.pressureSparkline(), "");
  }
  set(
    [
      [100, 29.7],
      [300, 29.84],
    ],
    true,
  );
  assert.equal(local.pressureSparkline(), "");
  set([
    [100, 29.7],
    [300, 29.84],
  ]);
  local.pressureKey = pressure + "|hPa";
  assert.equal(local.pressureSparkline(), "");
});

test("canonical local conditions show wind and default attributes but opt in to rain status", () => {
  const fixture = new FixtureCard("9", "mph");
  const card = Object.assign(Object.create(Current.prototype), fixture, {
    cfg: { ...fixture.cfg, ambient_motion: false },
  });
  card.cachedOutlook = () => ({ text: "Clear tomorrow" });
  card.binaryId = (key: string) => (key === "is_raining" ? "raining" : null);
  const state = card.state.bind(card);
  card.state = (id: string) =>
    id === "raining" ? "off" : id === forecast ? "rainy" : state(id);
  const markup = card.render();
  assert.match(markup, /Wind.*9\.0 mph W/);
  assert.match(markup, /class="wx-wind-icon"/);
  assert.doesNotMatch(markup, /Wind · |<span>Wind<\/span>/);
  assert.match(markup, /Humidity/);
  assert.match(markup, /What Changes Next.*Clear tomorrow/);
  assert.doesNotMatch(markup, /No rain detected|Dry at station/);
  for (let i = 0; i < 8; i++) {
    card.cfg = {
      ...card.cfg,
      show_outlook: Boolean(i & 1),
      show_attributes: Boolean(i & 2),
      show_rain_indicator: Boolean(i & 4),
    };
    const output = card.render();
    assert.equal(output.includes("What Changes Next"), Boolean(i & 1));
    assert.equal(output.includes("Humidity"), Boolean(i & 2));
    assert.equal(output.includes("No rain detected"), Boolean(i & 4));
    assert.doesNotMatch(output, /Dry at station|class="wx-chip"/);
    assert.equal(output.match(/class="wx-conditions"/g)?.length, 1);
  }
  card.homeStatusPill = () => '<div class="home-status-pill">Weather</div>';
  card.compact = true;
  assert.match(card.render(), /home-status-pill/);
  assert.doesNotMatch(card.render(), /wx-conditions/);
  card.compact = false;
  assert.match(card.render(), /wx-conditions/);
  assert.doesNotMatch(card.render(), /home-status-pill/);
});

test("Current Weather keeps rain observation and accumulation in one contextual line", () => {
  const rate = "sensor.harborline_example_rain_rate";
  const total = "sensor.harborline_example_rain_today";
  const active = "binary_sensor.harborline_example_raining";
  const cases = [
    [
      "rainy",
      "on",
      "0.04",
      "0.12",
      true,
      true,
      "Raining · 0.04 in/h · 0.12 in today",
    ],
    [
      "sunny",
      "on",
      "0.004",
      "0.12",
      true,
      true,
      "Raining · 0.004 in/h · 0.12 in today",
    ],
    ["sunny", "off", "0", "0.12", true, true, "0.12 in today"],
    [
      "rainy",
      "off",
      "0",
      "0.12",
      true,
      true,
      "No rain detected · 0.12 in today",
    ],
    [
      "lightning-rainy",
      "off",
      "0.04",
      "0.12",
      true,
      true,
      "No rain detected · 0.12 in today",
    ],
    ["rainy", "off", "unavailable", "0", true, true, "No rain detected"],
    ["sunny", "off", "0", "0", true, true, ""],
    ["rainy", "unavailable", "unavailable", "unavailable", true, true, ""],
    ["rainy", "off", "0", "0.12", true, false, ""],
    ["rainy", "unknown", "0", "0.12", true, true, "0.12 in today"],
    ["rainy", "on", "unavailable", "unavailable", true, true, "Raining"],
    ["rainy", "on", "0", "0", true, true, "Raining · 0.00 in/h"],
    [
      "rainy",
      "unknown",
      "0.01",
      "0.12",
      true,
      true,
      "Raining · 0.01 in/h · 0.12 in today",
    ],
    ["rainy", "off", "0", "0.12", false, true, "0.12 in today"],
    ["rainy", "on", "0.04", "0.12", false, true, "0.04 in/h · 0.12 in today"],
    ["sunny", "off", "0", "0.001", true, true, "0.001 in today"],
    ["sunny", "off", "0", "-0.1", true, true, ""],
  ] as const;
  for (const [
    condition,
    raining,
    rainRate,
    today,
    showStatus,
    online,
    expected,
  ] of cases) {
    const fixture = new FixtureCard("9");
    const card = Object.assign(Object.create(Current.prototype), fixture, {
      cfg: {
        ...fixture.cfg,
        rain: rate,
        rain_today: total,
        show_rain_indicator: showStatus,
      },
      states: {
        ...fixture.states,
        [forecast]: { ...fixture.states[forecast], state: condition },
        [rate]: {
          state: rainRate,
          attributes: { unit_of_measurement: "in/h" },
        },
        [total]: { state: today, attributes: { unit_of_measurement: "in" } },
        [active]: { state: raining },
      },
      binaryId: (role: string) => (role === "is_raining" ? active : null),
      stationOnline: () => online,
    });
    const markup = card.render();
    const rows = [
      ...markup.matchAll(/<p class="micro wx-rain-context"[^>]*>(.*?)<\/p>/g),
    ];
    assert.equal(
      rows.length,
      expected ? 1 : 0,
      JSON.stringify([condition, raining, rainRate, today, showStatus, online]),
    );
    assert.equal(
      rows[0]?.[1]?.replace(/<svg\b[^>]*>.*?<\/svg>/g, "") ?? "",
      expected,
    );
    assert.equal(
      rows[0]?.[1]?.includes('class="wx-rain-icon"') ?? false,
      expected.includes("today"),
    );
    assert.doesNotMatch(
      markup,
      /Dry at station|class="wx-chip"|rain today|Rain rate/,
    );
  }
});

test("Current Weather localizes station rain intensity only during observed rain", () => {
  const rate = "sensor.harborline_example_rain_rate";
  const total = "sensor.harborline_example_rain_today";
  const intensity = "sensor.harborline_example_rain_intensity";
  const active = "binary_sensor.harborline_example_raining";
  for (const [raw, raining, online, showStatus, locale, unit, expected] of [
    [
      "very_light",
      "on",
      true,
      true,
      "en",
      "in/h",
      "Very light rain · 0.51 in/h · 0.45 in today",
    ],
    [
      "light rain",
      "on",
      true,
      true,
      "en",
      "in/h",
      "Light rain · 0.51 in/h · 0.45 in today",
    ],
    [
      "MODERATE",
      "on",
      true,
      true,
      "en",
      "in/h",
      "Moderate rain · 0.51 in/h · 0.45 in today",
    ],
    [
      "heavy",
      "on",
      true,
      true,
      "en",
      "in/h",
      "Heavy rain · 0.51 in/h · 0.45 in today",
    ],
    [
      "very-heavy-rain",
      "on",
      true,
      true,
      "en",
      "in/h",
      "Very heavy rain · 0.51 in/h · 0.45 in today",
    ],
    [
      "extreme",
      "on",
      true,
      true,
      "en",
      "mm/h",
      "Extreme rain · 0.51 mm/h · 0.45 mm today",
    ],
    [
      "heavy",
      "on",
      true,
      true,
      "cs",
      "mm/h",
      "Silný déšť · 0,51 mm/h · Dnes 0,45 mm",
    ],
    [
      "unknown",
      "on",
      true,
      true,
      "en",
      "in/h",
      "Raining · 0.51 in/h · 0.45 in today",
    ],
    [
      "unavailable",
      "on",
      true,
      true,
      "en",
      "in/h",
      "Raining · 0.51 in/h · 0.45 in today",
    ],
    [
      "no_rain",
      "on",
      true,
      true,
      "en",
      "in/h",
      "Raining · 0.51 in/h · 0.45 in today",
    ],
    [
      "heavy",
      "off",
      true,
      true,
      "en",
      "in/h",
      "No rain detected · 0.45 in today",
    ],
    ["heavy", "on", false, true, "en", "in/h", ""],
    ["heavy", "on", true, false, "en", "in/h", "0.51 in/h · 0.45 in today"],
  ] as const) {
    const fixture = new FixtureCard("9");
    const card = Object.assign(Object.create(Current.prototype), fixture, {
      locale,
      cfg: {
        ...fixture.cfg,
        rain: rate,
        rain_today: total,
        rain_intensity: intensity,
        show_rain_indicator: showStatus,
      },
      states: {
        ...fixture.states,
        [forecast]: { ...fixture.states[forecast], state: "rainy" },
        [rate]: { state: "0.51", attributes: { unit_of_measurement: unit } },
        [total]: {
          state: "0.45",
          attributes: { unit_of_measurement: unit.split("/")[0] },
        },
        [intensity]: { state: raw },
        [active]: { state: raining },
      },
      binaryId: (role: string) => (role === "is_raining" ? active : null),
      stationOnline: () => online,
    });
    const row = card
      .render()
      .match(/<p class="micro wx-rain-context"[^>]*>(.*?)<\/p>/)?.[1];
    assert.equal(
      row?.replace(/<svg\b[^>]*>.*?<\/svg>/g, "") ?? "",
      expected,
      JSON.stringify([raw, raining, online, showStatus, locale, unit]),
    );
  }
});

test("apparent temperature is shown only when distinct at the displayed precision and compatible units", () => {
  const fixture = new FixtureCard("9");
  const card = Object.assign(Object.create(Current.prototype), fixture);
  const data = card.weatherData();
  for (const [temp, apparent, visible] of [
    [{ value: 43.2, unit: "°F" }, { value: 43.2, unit: "°F" }, false],
    [{ value: 43.21, unit: "°F" }, { value: 43.24, unit: "°F" }, false],
    [{ value: 43.21, unit: "°F" }, { value: 43.26, unit: "°F" }, true],
    [{ value: 43.2, unit: "°F" }, { value: null, unit: "°F" }, false],
    [{ value: null, unit: "°F" }, { value: 43.2, unit: "°F" }, true],
    [{ value: 43.2, unit: "°F" }, { value: 43.2, unit: "°C" }, true],
    [{ value: 43.2, unit: "°F" }, { value: 43.2, unit: "" }, true],
  ] as const) {
    card.weatherData = () => ({ ...data, temp, apparent });
    assert.equal(
      card.render().includes("Feels like"),
      visible,
      JSON.stringify({ temp, apparent }),
    );
  }
  card.weatherData = () => ({
    ...data,
    temp: { value: 43.2, unit: "°F" },
    apparent: { value: 43.2, unit: "°F" },
    daily: { temperature: 55, templow: 38 },
  });
  const markup = card.render();
  assert.match(
    markup,
    /class="wx-condition-summary"[^>]*><[^>]*class="wx-condition-range"[^>]*>H 55° · L 38°<\/[^>]+><[^>]*class="wx-condition-wind"/,
  );
});

test("dedicated Rain and Lightning reports detections, not surface dryness", () => {
  const Rain = registry.get("harborline-weather-rain") as unknown as {
    prototype: { render(): string };
  };
  const active = "binary_sensor.harborline_example_raining";
  const available = "binary_sensor.harborline_example_station_data";
  for (const [state, health, expected] of [
    ["on", "on", "Raining"],
    ["off", "on", "No rain detected"],
    ["unknown", "on", "Rain status unavailable"],
    ["unavailable", "on", "Rain status unavailable"],
    ["off", "off", "Rain status unavailable"],
    ["on", "unavailable", "Rain status unavailable"],
  ] as const) {
    const fixture = new FixtureCard("9");
    const states = {
      ...fixture.states,
      [active]: { state },
      [available]: { state: health },
    };
    const card = Object.assign(Object.create(Rain.prototype), fixture, {
      cfg: {
        ...fixture.cfg,
        binary_entities: { is_raining: active, data_available: available },
      },
      states,
      hass: { states },
    });
    const markup = card.render();
    assert.match(markup, new RegExp(`<p class="wx-chip">${expected}`));
    assert.doesNotMatch(markup, /Dry at station/);
  }
});

test("traditional wind vane points at the meteorological source, with a distinct downwind tail", () => {
  for (const [angle, label] of [
    ["0", "N"],
    ["45", "NE"],
    ["90", "E"],
    ["135", "SE"],
    ["180", "S"],
    ["225", "SW"],
    ["270", "W"],
    ["315", "NW"],
    ["354", "N"],
    ["360", "N"],
  ] as const) {
    const fixture = new FixtureCard("7");
    const wind = Object.assign(Object.create(Wind.prototype), fixture, {
      states: {
        ...fixture.states,
        [bearing]: { state: angle },
        [cardinal]: { state: "invalid" },
      },
    });
    const output = wind.render();
    const normalized = Number(angle) % 360;
    assert.match(
      output,
      new RegExp(
        'class="wx-vane" transform="rotate\\(' + normalized + ' 57 57\\)"',
      ),
    );
    assert.match(output, /class="wx-vane-shaft" d="M57 31V84"/);
    assert.match(output, /class="wx-needle" d="M57 26 62 37 57 35 52 37Z"/);
    assert.match(
      output,
      /class="wx-vane-tail" d="M57 75 64 81 64 87 57 82 50 87 50 81Z"/,
    );
    assert.match(output, /class="wx-vane-hub" cx="57" cy="57" r="2.1"/);
    assert.ok(output.includes("From " + label + " · " + normalized + "°"));
  }
  for (const raw of ["unavailable", "unknown", "-1", "361"]) {
    const fixture = new FixtureCard("7");
    const wind = Object.assign(Object.create(Wind.prototype), fixture, {
      states: { ...fixture.states, [bearing]: { state: raw } },
    });
    assert.doesNotMatch(wind.render(), /class="wx-needle"/);
    assert.doesNotMatch(wind.render(), /class="wx-vane"/);
    assert.match(wind.render(), /Direction unavailable/);
  }
});

test("Czech weather readings localize presentation without mutating raw wind directions or units", () => {
  const fixture = new FixtureCard("8.1", "km/h");
  fixture.locale = "cs-CZ";
  const overview = Object.assign(Object.create(Overview.prototype), fixture);
  assert.equal(overview.weatherData().direction, "W");
  assert.equal(overview.weatherData().condition[0], "Slunečno");
  assert.match(overview.render(), /Vítr 8,1 km\/h ze směru Z/);
  assert.match(overview.render(), /8,1 km\/h Z/);
  const wind = Object.assign(Object.create(Wind.prototype), fixture);
  assert.match(wind.render(), /Ze směru Z · 270°/);
  assert.match(wind.render(), /<text x="57" y="12">S<\/text>/);
  assert.match(wind.render(), /<text x="57" y="110">J<\/text>/);
  assert.match(wind.render(), /Max\. náraz/);
  assert.match(wind.render(), /8,1 km\/h/);
  wind.locale = "en-US";
  assert.match(wind.render(), /From W · 270°/);
  assert.match(wind.render(), /8\.1 km\/h/);
});

test("Czech rain, daylight, and history unavailable states stay honest", () => {
  const fixture = new FixtureCard("8.1", "km/h");
  fixture.locale = "cs-CZ";
  const sky = Object.assign(Object.create(Wind.prototype), fixture, {
    cfg: { ...fixture.cfg, presentation: "sky" },
  });
  assert.match(sky.render(), /Obloha a sluneční svit/);
  assert.match(sky.render(), /Délka dne není dostupná/);
  const Rain = registry.get("harborline-weather-rain")!;
  const rain = Object.assign(Object.create(Rain.prototype), fixture);
  assert.match(rain.render(), /Stav deště není dostupný/);
  assert.match(
    rain.render(),
    /Naposledy|Údaj o posledním blesku není dostupný/,
  );
  assert.match(rain.render(), /Včera/);
  const History = registry.get("harborline-weather-history")!;
  const history = Object.assign(Object.create(History.prototype), fixture, {
    hours: 24,
    tab: "wind",
    record: null,
  });
  assert.match(history.render(), /Historie stanice/);
  assert.match(history.render(), /Vítr a nárazy/);
  assert.match(history.render(), /Načítání historie stanice/);
  assert.match(history.render(), /Údaje zobrazíte/);
});

test("current weather lightning threshold stays physical but distance displays source unit; forecast uses its own unit", () => {
  const fixture = new FixtureCard("8.1", "km/h");
  fixture.locale = "cs-CZ";
  const time = "sensor.harborline_example_lightning_time";
  const distance = "sensor.harborline_example_lightning_distance";
  const card = Object.assign(Object.create(Overview.prototype), fixture, {
    cfg: {
      ...fixture.cfg,
      forecast_entity: forecast,
      lightning_time: time,
      lightning_distance: distance,
    },
    states: {
      ...fixture.states,
      [forecast]: {
        state: "sunny",
        attributes: { temperature: 20, temperature_unit: "°C" },
      },
      [time]: { state: new Date().toISOString() },
      [distance]: { state: "10", attributes: { unit_of_measurement: "km" } },
    },
  });
  const weather = card.weatherData();
  assert.equal(weather.units, "°C");
  assert.match(weather.lightning.detail, /10,0 km/);
  assert.doesNotMatch(weather.lightning.detail, /mi/);
  assert.equal(
    card.forecastSuffix({ units: "°C", temp: { unit: "°F" } }),
    "°C",
  );
  card.states = {
    ...card.states,
    [distance]: { state: "25", attributes: { unit_of_measurement: "km" } },
  };
  assert.equal(card.weatherData().lightning, null);
});

test("Czech daily forecast keeps provider values and accessibility labels localized", () => {
  const fixture = new FixtureCard("8.1", "km/h");
  fixture.locale = "cs-CZ";
  const Forecast = registry.get("harborline-weather-forecast")!;
  const card = Object.assign(Object.create(Forecast.prototype), fixture, {
    cfg: { ...fixture.cfg, period: "daily", forecast_entity: forecast },
    states: {
      ...fixture.states,
      [forecast]: { state: "sunny", attributes: { temperature_unit: "°C" } },
    },
    forecasts: {
      daily: [
        {
          datetime: new Date().toISOString(),
          condition: "rainy",
          temperature: 20,
          templow: 13,
          precipitation_probability: 70,
        },
      ],
      hourly: [],
    },
  });
  assert.match(card.render(), /Výhled na 7 dní/);
  assert.match(card.render(), /Minimum 13°C, maximum 20°C/);
  assert.match(card.render(), /Pravděpodobnost srážek 70%/);
  assert.match(card.render(), /Déšť/);
});

test("Rain comparison preserves raw native labels but hides incompatible bars", () => {
  const today = "sensor.fixture_today",
    yesterday = "sensor.fixture_yesterday";
  const Rain = registry.get("harborline-weather-rain") as unknown as {
    prototype: { render(): string };
  };
  const rain = Object.assign(
    Object.create(Rain.prototype),
    new FixtureCard("10"),
    {
      cfg: {
        entities: {
          precipitation_today: today,
          precipitation_yesterday: yesterday,
        },
      },
      states: {
        [today]: { state: "0.5", attributes: { unit_of_measurement: "in" } },
        [yesterday]: {
          state: "12.7",
          attributes: { unit_of_measurement: "mm" },
        },
      },
    },
  );
  assert.match(rain.render(), /0.50 in/);
  assert.match(rain.render(), /12.70 mm/);
  assert.match(rain.render(), /Rain comparison unavailable/);
  assert.doesNotMatch(rain.render(), /wx-rain-fill/);
  rain.states[yesterday] = {
    state: "0.5",
    attributes: { unit_of_measurement: "in" },
  };
  assert.equal((rain.render().match(/wx-rain-fill/g) ?? []).length, 2);
  assert.doesNotMatch(rain.render(), /Rain comparison unavailable/);
});

test("Mixed history units never share a scale, and unit changes invalidate the displayed record", () => {
  const temp = "sensor.fixture_temperature",
    dew = "sensor.fixture_dew_point";
  const History = registry.get("harborline-weather-history") as unknown as {
    prototype: { render(): string };
  };
  const history = Object.assign(
    Object.create(History.prototype),
    new FixtureCard("10"),
    {
      tab: "thermals",
      hours: 24,
      cfg: { entities: { temperature: temp, dew_point: dew } },
      states: {
        [temp]: { state: "68", attributes: { unit_of_measurement: "°F" } },
        [dew]: { state: "10", attributes: { unit_of_measurement: "°C" } },
      },
      record: {
        all: {
          [temp]: [
            [0, 68],
            [1000, 69],
          ],
          [dew]: [
            [0, 10],
            [1000, 11],
          ],
        },
        units: { [temp]: "°F", [dew]: "°C" },
        unverified: [],
        start: 0,
        end: 1000,
        error: false,
      },
    },
  );
  assert.match(history.render(), /History comparison unavailable/);
  assert.match(history.render(), /class="wx-plot"/);
  assert.doesNotMatch(history.render(), /class="wx-series"/);
  assert.match(history.render(), /68.0°F/);
  assert.match(history.render(), /10.0°C/);
  history.states[dew] = {
    state: "50",
    attributes: { unit_of_measurement: "°F" },
  };
  assert.match(history.render(), /Loading station history/);
  assert.match(history.render(), /class="wx-plot"/);
  assert.match(history.render(), /role="status"/);
  assert.doesNotMatch(history.render(), /class="wx-series"/);
  history.record.units[dew] = "°F";
  history.record.all[dew] = [
    [0, 50],
    [1000, 51],
  ];
  assert.match(history.render(), /class="wx-plot"/);
  assert.doesNotMatch(history.render(), /History comparison unavailable/);
  assert.match(history.render(), /50.0°F/);
});

test("A pending Recorder request cannot repopulate a chart after a unit change", async () => {
  const id = "sensor.fixture_pressure";
  const History = registry.get("harborline-weather-history") as unknown as {
    prototype: { refresh(): Promise<void> };
  };
  const pending: Array<(rows: unknown) => void> = [];
  const requests: URLSearchParams[] = [];
  const history = Object.assign(
    Object.create(History.prototype),
    new FixtureCard("10"),
    {
      tab: "pressure",
      hours: 24,
      isConnected: true,
      cfg: { entities: { sea_level_pressure: id } },
      states: {
        [id]: { state: "30", attributes: { unit_of_measurement: "inHg" } },
      },
      update: () => {},
    },
  );
  const connection = {};
  const assign = (unit: string) => {
    history.states = {
      [id]: { state: "30", attributes: { unit_of_measurement: unit } },
    };
    history.hass = {
      states: history.states,
      connection,
      callApi: (_: string, path: string) => {
        requests.push(new URLSearchParams(path.split("?")[1]));
        return new Promise((resolve) => pending.push(resolve));
      },
    };
  };
  assign("inHg");
  const old = history.refresh();
  await Promise.resolve();
  assign("hPa");
  const fresh = history.refresh();
  await Promise.resolve();
  assert.equal(
    pending.length,
    2,
    "unit change should bypass cached/pending request",
  );
  for (const params of requests) {
    assert.equal(params.get("filter_entity_id"), id);
    assert(!params.has("minimal_response"));
    assert(!params.has("no_attributes"));
  }
  const readings = (unit: string, value: string) => [
    [
      {
        entity_id: id,
        state: value,
        attributes: { unit_of_measurement: unit },
        last_changed: new Date(Date.now() - 1000).toISOString(),
      },
    ],
  ];
  pending[0](readings("inHg", "30"));
  await old;
  assert.equal(history.record, null);
  pending[1](readings("hPa", "1016"));
  await fresh;
  assert.deepEqual(history.record.units, { [id]: "hPa" });
  assert.equal(history.record.all[id][0][1], 1016);
});
