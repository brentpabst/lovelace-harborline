import assert from "node:assert/strict";
import { test } from "node:test";
const {
  resolveLocale,
  catalogLanguage,
  translate,
  itemCount,
  formatNumber,
  measurementUnit,
} = await import(
  new URL("../dist/localization/locale.mjs", import.meta.url).href
);
const { en, cs } = await import(
  new URL("../dist/localization/catalogs.mjs", import.meta.url).href
);
const { escapeHtml } = await import(
  new URL("../dist/ui/markup.mjs", import.meta.url).href
);
test("HA selected locale takes precedence, regional Czech and English fallback", () => {
  assert.equal(
    resolveLocale({ locale: { language: "cs_CZ" }, language: "en" }),
    "cs-CZ",
  );
  assert.equal(
    resolveLocale({ locale: { language: "invalid locale" }, language: "cs" }),
    "cs",
  );
  assert.equal(resolveLocale(), "en-US");
  assert.equal(catalogLanguage("cs-CZ"), "cs");
  assert.equal(translate("fr-FR", "drawer.close"), "Close");
  assert.equal(translate("cs-CZ", "drawer.close"), "Zavřít");
  assert.throws(() => translate("cs", "drawer.missing"));
});
test("translation keys and interpolation placeholders match in both catalogs", () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(cs).sort());
  for (const key of Object.keys(en)) {
    const tokens = (s: string) =>
      [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();
    assert.deepEqual(tokens(en[key]), tokens(cs[key]), key);
  }
  const hostile = '<script>alert("x")</script>';
  const raw = translate("cs", "common.items.one", { count: hostile });
  assert.equal(raw, hostile + " položka");
  assert.equal(
    escapeHtml(raw),
    "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; položka",
  );
});
test("CLDR Czech plural and number formatting, no substituted English phrases", () => {
  assert.equal(itemCount("cs-CZ", 1), "1 položka");
  assert.equal(itemCount("cs-CZ", 3), "3 položky");
  assert.equal(itemCount("cs-CZ", 5), "5 položek");
  assert.equal(itemCount("cs-CZ", 1.5), "1,5 položky");
  assert.equal(itemCount("en-US", 2), "2 items");
  assert.equal(formatNumber("cs-CZ", 12.5), "12,5");
});
test("measurements preserve the bound entity unit over HA defaults", () => {
  for (const unit of [
    "°C",
    "°F",
    "km/h",
    "mph",
    "m/s",
    "kn",
    "mm",
    "in",
    "hPa",
    "mbar",
    "inHg",
    "%",
    "m",
    "ft",
  ]) {
    assert.equal(
      measurementUnit(
        { state: "1", attributes: { unit_of_measurement: unit } },
        "different",
      ),
      unit,
    );
  }
  assert.equal(measurementUnit({ state: "3", attributes: {} }, "mm"), "mm");
  assert.equal(
    measurementUnit({ state: "unknown", attributes: {} }),
    undefined,
  );
});

const registered = new Map<string, CustomElementConstructor>();
Object.defineProperties(globalThis, {
  HTMLElement: { configurable: true, value: class {} },
  customElements: {
    configurable: true,
    value: {
      get: (tag: string) => registered.get(tag),
      define: (tag: string, ctor: CustomElementConstructor) =>
        registered.set(tag, ctor),
    },
  },
  window: { configurable: true, value: {} },
});
const built = (file: string) =>
  new URL("../dist/" + file, import.meta.url).href;
await import(built("features/moon.mjs"));
await import(built("features/climate.mjs"));
await import(built("features/tv.mjs"));
const { registerAirQualityCard } = await import(
  built("features/air-quality-card.mjs")
);
registerAirQualityCard();

// Exercise render/details of actual emitted cards, without creating or controlling hardware.
type LocalizedFixture = {
  cfg: object;
  _hass: {
    locale: { language: string; time_format?: string };
    config?: object;
    states?: Record<string, { attributes: Record<string, unknown> }>;
  };
  render(): string;
  details(): { body: string };
};
function renderFixture(
  tag: string,
  cfg: object,
  hass: object,
): LocalizedFixture {
  const card = Object.create(registered.get(tag)!.prototype);
  Object.defineProperties(card, {
    cfg: { value: cfg, writable: true },
    _hass: { value: hass, writable: true },
    pending: { value: new Map() },
    feedback: { value: new Map() },
  });
  return card as LocalizedFixture;
}
test("Moon display uses Czech on HA locale change; title override remains data", () => {
  const card = renderFixture(
    "harborline-moon",
    {},
    {
      locale: { language: "cs-CZ" },
      config: { unit_system: { length: "km" } },
    },
  );
  assert.match(card.render(), /Měsíc/);
  assert.match(card.render(), /Osvětleno/);
  assert.match(card.render(), /Poloha není dostupná/);
  assert.doesNotMatch(card.render(), /<progress/);
  assert.match(card.details().body, /Vzdálenost od Země/);
  assert.match(card.details().body, /km \(přibližně\)/);
  assert.match(card.details().body, /Poloha není dostupná/);
  assert.match(card.details().body, /Azimut<\/span><strong>[^0-9<]+<\/strong>/);
  card._hass = {
    locale: { language: "cs-CZ", time_format: "24" },
    config: { latitude: 45, longitude: 0, time_zone: "Europe/Prague" },
  };
  assert.match(card.render(), /Nad obzorem ·/);
  assert.match(card.render(), /Uplynulá doba nad obzorem/);
  assert.match(card.render(), /Východ Měsíce/);
  assert.match(card.render(), /Západ Měsíce/);
  assert.match(
    card.details().body,
    /Azimut<\/span><strong>[0-9]+,[0-9]° · [SVJZ]+<\/strong>/,
  );
  card.cfg = { title: "<Moon fixture>" };
  assert.match(card.render(), /&lt;Moon fixture&gt;/);
  card._hass = {
    locale: { language: "en-US" },
    config: { unit_system: { length: "mi" } },
  };
  assert.match(card.render(), /illuminated/);
  assert.match(card.details().body, /mi \(approx\.\)/);
});
test("AQI localizes category, descriptions, accessible text but keeps provider metadata and physical units", () => {
  const now = new Date().toISOString();
  const card = renderFixture(
    "harborline-air-quality",
    {
      aqi_standard: "us",
      aqi_entity: "sensor.harborline_example_aqi",
      pm25_entity: "sensor.harborline_example_pm",
    },
    {
      locale: { language: "cs-CZ" },
      states: {
        "sensor.harborline_example_aqi": {
          state: "51",
          attributes: {
            time: now,
            device_class: "aqi",
            attribution: "Provider <name>",
          },
        },
        "sensor.harborline_example_pm": {
          state: "7.5",
          attributes: {
            time: now,
            device_class: "pm25",
            unit_of_measurement: "µg/m³",
          },
        },
      },
    },
  );
  assert.match(card.render(), /Střední/);
  assert.match(card.render(), /7,5 µg\/m³/);
  assert.match(card.render(), /Provider &lt;name&gt;/);
  assert.match(card.render(), /aria-label="Americký AQI 51, Střední"/);
  assert.match(card.details().body, /Nezdravá pro citlivé skupiny/);
  assert.match(card.details().body, /Jemné částice/);
  card._hass = { locale: { language: "cs-CZ" }, states: {} };
  assert.match(card.render(), /Nedostupné/);
  assert(!card.render().includes("Dobrá"));
  card._hass = { locale: { language: "en-US" }, states: {} };
  assert.match(card.render(), /Unavailable/);
});
test("Climate localizes mode labels, retains mode option tokens, and respects source units", () => {
  const id = "climate.harborline_example_zone";
  const card = renderFixture(
    "harborline-climate",
    { zones: [{ entity: id, label: "Zone <fixture>" }] },
    {
      locale: { language: "cs-CZ" },
      config: { unit_system: { temperature: "°F" } },
      states: {
        [id]: {
          state: "cool",
          attributes: {
            friendly_name: "Fixture",
            current_temperature: 24.5,
            temperature: 23,
            min_temp: 10,
            max_temp: 35,
            hvac_modes: ["heat", "cool", "off"],
            supported_features: 1,
            hvac_action: "cooling",
            unit_of_measurement: "°C",
          },
        },
      },
    },
  );
  assert.match(card.render(), /Chladí/);
  assert.match(
    card.render(),
    /<option value="cool" selected>Chlazení<\/option>/,
  );
  assert.match(card.render(), /24,5<small>°C<\/small>/);
  assert.match(
    card.render(),
    /Snížit nastavenou teplotu: Zone &lt;fixture&gt;/,
  );
  assert(!card.render().includes("°F"));
  delete card._hass.states![id].attributes.unit_of_measurement;
  assert.match(card.render(), /24,5<small>°F<\/small>/);
  delete card._hass.config;
  assert(!card.render().includes("°F"));
  card._hass.locale.language = "en-US";
  assert.match(card.render(), /<option value="cool" selected>Cool<\/option>/);
});
test("TV localizes state labels and hides unsupported bedroom controls", () => {
  const living = "media_player.harborline_example_living";
  const bedroom = "media_player.harborline_example_bedroom";
  const card = renderFixture(
    "harborline-tv",
    { entity: living },
    {
      locale: { language: "cs-CZ" },
      states: {
        [living]: {
          state: "playing",
          attributes: {
            friendly_name: "Obývák",
            media_title: "Ukázka",
            source: "HDMI 1",
            source_list: ["HDMI 1", "Netflix"],
            volume_level: 0.4,
            supported_features: 89341,
          },
        },
        [bedroom]: {
          state: "off",
          attributes: { supported_features: 192, source_list: [] },
        },
      },
    },
  );
  assert.match(card.render(), /Přehrává se/);
  assert.match(card.render(), /Ukázka/);
  card.cfg = { entity: bedroom };
  assert.match(card.render(), /Vypnuto/);
  assert.doesNotMatch(card.render(), /tv-transport/);
});

test("Harborline-owned English card, entity, group, and drawer headings use title case", () => {
  const headings = {
    "security.selectedDevice": "Selected Device",
    "security.alarmPanel": "Alarm Panel",
    "security.exteriorEntries": "Exterior Entry Points",
    "security.shortcuts": "Alarm Shortcuts",
    "cameras.title": "Exterior Cameras",
    "activity.title": "Recent Activity",
    "activity.glance": "At a Glance",
    "activity.entry": "Entry Points",
    "activity.launcherSubtitle": "Security Activity",
    "activity.recordedEvents": "Recorded Events",
    "activity.feed": "Recorded Activity Feed",
    "wx.nwsAlerts": "National Weather Service Alerts",
    "wx.otherAlerts": "Other Alerts",
    "wx.alerts": "Weather Alerts",
    "wx.details": "Weather Details",
    "wx.outlook": "What Changes Next",
    "wx.extended": "Extended Outlook",
    "wx.hourlyForecast": "Hourly Forecast",
    "wx.tempDew": "Temperature & Dew Point",
    "wx.windGusts": "Wind & Gusts",
    "wx.rainLightning": "Rain & Lightning",
    "wx.skySunlight": "Sky & Sunlight",
    "wx.dailyForecast": "7-Day Outlook",
    "wx.next24": "Next 24 Hours",
    "wx.stationHistory": "Station History",
    "scoreboard.details": "Game Details",
    "scoreboard.latestPlay": "Latest Play",
    "appliance.cycleDetails": "Cycle Details",
    "appliance.cycleProgress": "Cycle Progress",
    "appliance.cycleStages": "Cycle Stages",
    "appliance.deviceDetails": "Device Details",
    "appliance.cleaningControls": "Cleaning Controls",
    "appliance.dockMaintenance": "Dock Maintenance",
    "appliance.reportedReadings": "Reported Readings",
    "appliance.estimatedSchedule": "Estimated Schedule",
    "appliance.cycleSettings": "Cycle Settings",
    "drawer.currentConditions": "Current Conditions",
    "drawer.weatherAlerts": "Weather Alerts",
    "drawer.entryPoints": "Entry Points",
    "drawer.securityActivity": "Security Activity",
    "moon.details": "Moon Details",
    "aq.title": "Outdoor Air Quality",
    "aq.details": "Air Quality Details",
    "aq.categories": "US EPA AQI Categories",
    "thermostat.unassigned": "Unassigned Thermostat",
  } as const;
  for (const [key, expected] of Object.entries(headings)) {
    assert.equal(
      translate("en-US", key as keyof typeof headings),
      expected,
      key,
    );
  }
  assert.equal(translate("cs-CZ", "wx.next24"), "Příštích 24 hodin");
  assert.equal(translate("cs-CZ", "security.alarmPanel"), "Panel alarmu");
  assert.equal(translate("en-US", "security.armedAway"), "Armed away");
  assert.equal(translate("en-US", "wx.dewPoint"), "Dew point");
  assert.equal(translate("en-US", "appliance.cyclePaused"), "Cycle paused");
  assert.equal(
    translate("en-US", "wx.forecastUnavailable"),
    "Forecast unavailable.",
  );
});
