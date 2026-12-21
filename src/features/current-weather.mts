import { renderCardShell } from "../ui/chrome.mjs";
import type { HomeAssistant, EntityState } from "../types.js";
import { asset } from "../ui/assets.mjs";
const { atmosphere } = await import(asset("dashboard/weather-ambient.js"));
export const isCalmWind = (value) => value === 0;
const fields = [
  {
    key: "entity",
    label: "Weather entity",
    domain: "weather",
    list: "weather",
    placeholder: "Choose a WeatherFlow Forecast entity",
  },
  {
    key: "station_entity",
    label: "Station readings",
    domain: "sensor",
    list: "station",
    placeholder: "Optional WeatherFlow precipitation rate sensor",
  },
  {
    key: "nws",
    label: "NWS alerts",
    domain: "sensor",
    list: "alerts",
    placeholder: "Optional alert sensor",
  },
  {
    key: "summary_entity",
    label: "AI outlook",
    domain: "sensor",
    list: "outlook",
    placeholder: "Optional forecast outlook sensor",
  },
  {
    key: "forecast_entity",
    label: "Separate forecast source",
    domain: "weather",
    list: "weather",
    placeholder: "Defaults to the weather entity above",
  },
];
const stationSuffix = /(?:temperature|precipitation_rate)$/;
const stationFields = {
  temperature: "temperature",
  apparent_temperature: "apparent_temperature",
  wind: "wind_speed",
  wind_cardinal: "wind_cardinal",
  rain_today: "precipitation_today",
  rain: "precipitation_rate",
  rain_intensity: "precipitation_intensity",
  lightning_time: "time_of_last_lightning_strike",
  lightning_distance: "distance_last_lightning_strike",
};
const conditions = {
  "clear-night": ["Clear night", "moon"],
  sunny: ["Sunny", "sun"],
  cloudy: ["Cloudy", "cloud"],
  partlycloudy: ["Partly cloudy", "partly"],
  rainy: ["Rainy", "rain"],
  pouring: ["Heavy rain", "heavy"],
  lightning: ["Thunderstorms", "storm"],
  "lightning-rainy": ["Thunderstorms and rain", "stormRain"],
  fog: ["Fog", "fog"],
  hail: ["Hail", "hail"],
  snowy: ["Snow", "snow"],
  "snowy-rainy": ["Wintry mix", "mix"],
  windy: ["Windy", "wind"],
  "windy-variant": ["Windy and cloudy", "windCloud"],
  exceptional: ["Exceptional conditions", "warn"],
};
const glyphs = {
  cloud:
    '<path d="M6.5 18h11a4 4 0 1 0-.6-7.9 5 5 0 0 0-9.5.9 3.5 3.5 0 1 0-.9 7Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
  moon: '<path d="M20 15A8.5 8.5 0 0 1 9 4a8.5 8.5 0 1 0 11 11Z"/>',
  partlyNight:
    '<path d="M17.8 2.3C16.1 5.1 18.2 8.1 21.3 7.5C20.5 9.3 18.4 10.1 16.6 9.3C14.7 8.5 13.8 6.3 14.6 4.5C15.2 3.2 16.4 2.4 17.8 2.3Z"/><path d="M5.6 19.5h12.2a3.3 3.3 0 0 0 0-6.6 4.7 4.7 0 0 0-8.1 1.2 2.9 2.9 0 1 0-4.1 5.4Z"/>',
  cloudNight:
    '<path d="M17.8 2.3C16.1 5.1 18.2 8.1 21.3 7.5C20.5 9.3 18.4 10.1 16.6 9.3C14.7 8.5 13.8 6.3 14.6 4.5C15.2 3.2 16.4 2.4 17.8 2.3Z"/><path d="M6 20h12.8a3.6 3.6 0 1 0-.7-7.1 5.1 5.1 0 0 0-9 1.1A3.1 3.1 0 1 0 6 20Z"/>',
  fogNight:
    '<path d="M17.8 2.3C16.1 5.1 18.2 8.1 21.3 7.5C20.5 9.3 18.4 10.1 16.6 9.3C14.7 8.5 13.8 6.3 14.6 4.5C15.2 3.2 16.4 2.4 17.8 2.3Z"/><path d="M4 13h16M7 17h14M3 21h15"/>',
  windCloudNight:
    '<path d="M17.8 2.3C16.1 5.1 18.2 8.1 21.3 7.5C20.5 9.3 18.4 10.1 16.6 9.3C14.7 8.5 13.8 6.3 14.6 4.5C15.2 3.2 16.4 2.4 17.8 2.3Z"/><path d="M4 12.8a4 4 0 0 1 7.1-1.4 3.8 3.8 0 0 1 3 1.4M3 16h15a1.4 1.4 0 1 0 0-2.8M2 20h18a1.4 1.4 0 1 1 0 2.4"/>',
  partly:
    '<path d="M9 10a4 4 0 0 0-6-5m4-4v2M1 8h2m8-5-1 2M7 18h12a3 3 0 0 0 0-6 4.5 4.5 0 0 0-8.5 0A3 3 0 1 0 7 18Z"/>',
  rain: '<path d="M6.5 14h11a4 4 0 1 0-.6-7.9A5 5 0 0 0 7.4 7a3.5 3.5 0 1 0-.9 7Zm2 3-1 2m5-2-1 2m5-2-1 2"/>',
  light:
    '<path d="M6.5 14h11a4 4 0 1 0-.6-7.9A5 5 0 0 0 7.4 7a3.5 3.5 0 1 0-.9 7Zm5 3-1 2"/>',
  heavy:
    '<path d="M6.5 13h11a4 4 0 1 0-.6-7.9A5 5 0 0 0 7.4 6a3.5 3.5 0 1 0-.9 7ZM7 16l-2 5m6-5-2 5m6-5-2 5m6-5-2 5"/>',
  storm:
    '<path d="M6 14h12a3.7 3.7 0 0 0-.7-7.3 5.4 5.4 0 0 0-9.6.7A3.4 3.4 0 0 0 6 14Zm7 1-3 4h3l-1 3"/>',
  stormRain:
    '<path d="M6 13h12a3.7 3.7 0 0 0-.7-7.3 5.4 5.4 0 0 0-9.6.7A3.4 3.4 0 0 0 6 13Zm7 1-3 4h3l-1 3m-5-5-1 3m13-3-1 3"/>',
  wind: '<path d="M3 8h11a2 2 0 1 0-2-2M3 12h16a2 2 0 1 1-2 2M3 16h9a2 2 0 1 1-2 2"/>',
  windCloud:
    '<path d="M5 13h12a3 3 0 1 0-1-5.8A4 4 0 0 0 8.5 8 2.5 2.5 0 1 0 5 13zm-2 3h14m-12 4h9"/>',
  fog: '<path d="M5 12h14a3 3 0 1 0-1-5.8A4 4 0 0 0 10 7a2.5 2.5 0 1 0-5 5zm-2 4h18M5 20h14"/>',
  hail: '<path d="M6 14h12a4 4 0 1 0-1-7.9A5 5 0 0 0 7.5 7 3.5 3.5 0 1 0 6 14Z"/><circle cx="8" cy="18" r="1"/><circle cx="16" cy="18" r="1"/><circle cx="12" cy="21" r="1"/>',
  snow: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9 5l3 3 3-3m-6 14 3-3 3 3"/>',
  mix: '<path d="M6 13h12a4 4 0 1 0-1-7.9A5 5 0 0 0 7.5 6 3.5 3.5 0 1 0 6 13Zm2 3-1 4m9-5v6m-2-1 4-4m-4 0 4 4"/>',
  drop: '<path d="M12 3c2.2 3.7 6 7 6 11.1a6 6 0 0 1-12 0C6 10 9.8 6.7 12 3Z"/>',
  bolt: '<path d="M13 2 5 14h6l-1 8 9-12h-6l1-8Z"/>',
  warn: '<path d="M10.3 4.8 3.1 17.5A1.7 1.7 0 0 0 4.6 20h14.8a1.7 1.7 0 0 0 1.5-2.5L13.7 4.8a2 2 0 0 0-3.4 0ZM12 9v4m0 3h.01"/>',
  arrow: '<path d="M4 12h15m-5-5 5 5-5 5"/>',
};
const svg = (name) =>
  glyphs[name]
    ? `<svg width="18" height="18" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${glyphs[name]}</svg>`
    : "";
const available = (value) =>
  value !== undefined &&
  value !== null &&
  !["", "unknown", "unavailable"].includes(value);
const numeric = (value) =>
  available(value) && Number.isFinite(Number(value)) ? Number(value) : null;
const get = (obj, ...keys) => keys.map((k) => obj?.[k]).find(available);
const dateValue = (value) => (available(value) ? Date.parse(value) : NaN);
const rank = (value, order) =>
  Math.max(0, order.indexOf(String(value ?? "").toLowerCase()) + 1);
function alertsFrom(entity: WeatherEntity | undefined, now: number) {
  const rows = entity?.attributes?.Alerts;
  const byId = new Map();
  if (!Array.isArray(rows)) return [];
  for (const raw of rows) {
    const r = raw?.properties ?? raw;
    const title = String(get(r, "Event", "event", "title") ?? "NWS alert");
    const kind = /\bwarning\b/i.test(title)
      ? "warning"
      : /\bwatch\b/i.test(title)
        ? "watch"
        : /\badvisory\b/i.test(title)
          ? "advisory"
          : "statement";
    const expires = get(
      r,
      "Ends",
      "ends",
      "Expires",
      "expires",
      "Event Expires",
    );
    const expiration = dateValue(expires);
    const status = String(get(r, "Status", "status") ?? "").toLowerCase();
    if (
      (status && status !== "actual") ||
      /cancel/i.test(
        String(get(r, "Message Type", "messageType", "message_type") ?? ""),
      ) ||
      (Number.isFinite(expiration) && expiration <= now)
    )
      continue;
    const severity = rank(get(r, "Severity", "severity"), [
      "minor",
      "moderate",
      "severe",
      "extreme",
    ]);
    const urgency = rank(get(r, "Urgency", "urgency"), [
      "past",
      "future",
      "expected",
      "immediate",
    ]);
    const headline = get(r, "Headline", "headline") ?? "";
    const sent = dateValue(get(r, "Sent", "sent", "Effective", "effective"));
    const id =
      get(r, "ID", "id", "Identifier", "identifier") ??
      get(raw, "id") ??
      [title, headline, expires].join("|");
    const item = {
      title,
      kind,
      expiration,
      severity,
      urgency,
      headline,
      sent,
      description: get(r, "Description", "description") ?? "",
      instruction: get(r, "Instruction", "instruction") ?? "",
    };
    if (!byId.has(id) || (sent || 0) >= (byId.get(id).sent || 0))
      byId.set(id, item);
  }
  const categories = { warning: 4, watch: 3, advisory: 2, statement: 1 };
  return [...byId.values()].sort(
    (a, b) =>
      categories[b.kind] - categories[a.kind] ||
      b.severity - a.severity ||
      b.urgency - a.urgency ||
      (b.sent || 0) - (a.sent || 0),
  );
}
// HA weather integrations expose provider-specific attributes; normalize their values at use sites.
type WeatherEntity = EntityState;
export interface WeatherConfig {
  entity?: string;
  forecast_entity?: string | null;
  station_entity?: string;
  nws?: string;
  outlook_entity?: string;
  presentation?: string;
  hide_forecast?: boolean;
  [key: string]: unknown;
}
type WeatherDependencies = {
  html: (value: unknown) => string;
  localDate: (
    date: Date,
    timeZone: string,
    options: Intl.DateTimeFormatOptions,
    locale?: string,
  ) => string;
  entityId: (value: unknown, domain?: string) => boolean;
};
const forecastCache = new WeakMap();
function forecast(hass: HomeAssistant & { connection?: object }, id: string) {
  const key = hass.connection ?? hass;
  let entries = forecastCache.get(key);
  if (!entries) forecastCache.set(key, (entries = new Map()));
  const entry = entries.get(id);
  if (entry && entry.until > Date.now()) return entry;
  const fetchRows = async (type: "daily" | "hourly") => {
    try {
      const reply = await hass.callApi(
        "POST",
        "services/weather/get_forecasts?return_response",
        { entity_id: id, type },
      );
      const rows = (reply?.service_response ?? reply)?.[id]?.forecast;
      return Array.isArray(rows) ? rows : [];
    } catch {
      return [];
    }
  };
  const daily = fetchRows("daily"),
    hourly = fetchRows("hourly");
  const result = { until: Date.now() + 60000, daily, hourly };
  void Promise.all([daily, hourly]).then(([d, h]) => {
    result.until = Date.now() + (d.length || h.length ? 900000 : 120000);
  });
  entries.set(id, result);
  return result;
}
function conditionOf(value) {
  return (
    conditions[value] ??
    (available(value)
      ? [
          String(value)
            .replace(/[-_]/g, " ")
            .replace(/^./, (c) => c.toUpperCase()),
          "",
        ]
      : ["", ""])
  );
}
function currentConditionOf(value, sunState) {
  if (sunState === "above_horizon" && value === "clear-night")
    return ["Clear", "sun"];
  const [name, glyph] = conditionOf(value);
  if (sunState !== "below_horizon") return [name, glyph];
  if (glyph === "sun" || glyph === "moon") return ["Clear night", "moon"];
  const nightGlyphs = {
    partly: "partlyNight",
    cloud: "cloudNight",
    fog: "fogNight",
    windCloud: "windCloudNight",
  };
  return [name, nightGlyphs[glyph] ?? glyph];
}
export function createCurrentWeather(
  Base: new () => any,
  { html, localDate, entityId }: WeatherDependencies,
) {
  const windText = (s, d) => [s, d].filter(Boolean).join(" ");
  class WeatherEditor extends HTMLElement {
    #cfg: WeatherConfig = {};
    #hass: string[];
    #inputs = new Map<string, HTMLInputElement>();
    #lists = new Map<string, HTMLDataListElement>();
    #root: ShadowRoot;
    #disable: HTMLInputElement;
    #panel: HTMLDivElement;
    #yamlNote: HTMLParagraphElement;
    constructor() {
      super();
      this.#root = this.attachShadow({ mode: "open" });
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = asset("dashboard/styles/cards/weather-editor.css");
      this.#root.append(css);
      const panel = (this.#panel = document.createElement("div"));
      panel.className = "weather-editor";
      this.#yamlNote = document.createElement("p");
      this.#yamlNote.textContent =
        "Use the code editor for the local station layout.";
      this.#yamlNote.hidden = true;
      this.#root.append(this.#yamlNote);
      for (const id of new Set(fields.map((f) => f.list))) {
        const list = document.createElement("datalist");
        list.id = "options-" + id;
        panel.append(list);
        this.#lists.set(id, list);
      }
      const help = document.createElement("p");
      help.textContent =
        "One WeatherFlow entity supplies current conditions and the forecast. Station readings, alerts, and AI outlook are optional.";
      const details = document.createElement("details");
      details.className = "weather-editor-advanced";
      const summary = document.createElement("summary");
      summary.textContent = "Advanced options";
      details.append(summary);
      const advanced = document.createElement("div");
      advanced.className = "weather-editor-options";
      details.append(advanced);
      for (const f of fields) {
        const { key, label, domain, list, placeholder } = f;
        const container = document.createElement("label");
        container.textContent = label;
        const input = document.createElement("input");
        input.id = "setting-" + key;
        input.setAttribute("list", "options-" + list);
        input.placeholder = placeholder;
        input.setAttribute("autocomplete", "off");
        container.append(input);
        (key === "entity" ? panel : advanced).append(container);
        this.#inputs.set(key, input);
        if (key === "entity") panel.append(help);
        input.addEventListener("input", () => input.setCustomValidity(""));
        input.addEventListener("change", () => {
          const v = input.value.trim();
          if (
            v &&
            (!entityId(v, domain) ||
              (key === "station_entity" && !stationSuffix.test(v)))
          ) {
            input.setCustomValidity(
              key === "station_entity"
                ? "Choose the WeatherFlow station precipitation rate sensor."
                : "Choose a " + domain + " entity ID.",
            );
            input.reportValidity();
            return;
          }
          input.setCustomValidity("");
          const next = { ...this.#cfg };
          if (key === "entity" && next.forecast_entity === next.entity)
            delete next.forecast_entity;
          if (v) next[key] = v;
          else delete next[key];
          if (next.forecast_entity && next.forecast_entity === next.entity)
            delete next.forecast_entity;
          this.#commit(next);
        });
      }
      const toggle = document.createElement("label");
      toggle.className = "weather-editor-toggle";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      this.#disable = checkbox;
      toggle.append(
        checkbox,
        document.createTextNode("Hide forecast and outlook"),
      );
      advanced.append(toggle);
      checkbox.addEventListener("change", () => {
        const next = { ...this.#cfg };
        if (checkbox.checked) next.hide_forecast = true;
        else delete next.hide_forecast;
        this.#commit(next);
      });
      panel.append(details);
      this.#root.append(panel);
    }
    #commit(next: WeatherConfig) {
      this.setConfig(next);
      this.dispatchEvent(
        new CustomEvent("config-changed", {
          detail: { config: next },
          bubbles: true,
          composed: true,
        }),
      );
    }
    setConfig(cfg: WeatherConfig) {
      this.#cfg = { ...cfg };
      const yamlOnly = cfg.presentation === "local";
      this.#panel.hidden = yamlOnly;
      this.#yamlNote.hidden = !yamlOnly;
      for (const [k, input] of this.#inputs) {
        const value =
          k === "forecast_entity" && cfg[k] === cfg.entity ? "" : cfg[k];
        if (this.#root.activeElement !== input)
          input.value = (value as string) || "";
      }
      this.#disable.checked = cfg.hide_forecast === true;
    }
    set hass(hass: HomeAssistant) {
      const states = hass?.states ?? {};
      const keys = Object.keys(states).filter(
        (id) => id.startsWith("weather.") || id.startsWith("sensor."),
      );
      if (
        this.#hass?.length === keys.length &&
        this.#hass.every((k, i) => k === keys[i])
      )
        return;
      this.#hass = keys;
      const candidates = {
        weather: (id) => id.startsWith("weather."),
        station: (id) =>
          id.startsWith("sensor.") && id.endsWith("_precipitation_rate"),
        alerts: (id) =>
          id.startsWith("sensor.") &&
          (Array.isArray(states[id]?.attributes?.Alerts) ||
            id.includes("nws_alert")),
        outlook: (id) =>
          id.startsWith("sensor.") &&
          (states[id]?.attributes?.forecast_entity ||
            id.endsWith("_forecast_outlook")),
      };
      for (const [type, list] of this.#lists)
        list.replaceChildren(
          ...keys
            .filter(candidates[type])
            .sort()
            .map((id) => {
              const o = document.createElement("option");
              o.value = id;
              o.label = states[id]?.attributes?.friendly_name ?? id;
              return o;
            }),
        );
    }
  }
  if (!customElements.get("harborline-ui-home-weather-editor"))
    customElements.define("harborline-ui-home-weather-editor", WeatherEditor);
  return class CurrentWeather extends Base {
    declare forecasts: Record<
      "daily" | "hourly",
      Awaited<ReturnType<typeof forecast>["daily"]>
    >;
    declare request: symbol;
    declare timer: ReturnType<typeof setInterval>;
    declare next: number;
    static stylesheet = "styles/cards/current-weather-day-night.css";
    static extraStylesheets = ["styles/cards/weather-ambient-glimpse-hit.css"];
    static getConfigElement() {
      return document.createElement("harborline-ui-home-weather-editor");
    }
    static getStubConfig(): WeatherConfig {
      return { title: "Current Weather" };
    }
    setConfig(cfg) {
      const forecast =
        cfg.hide_forecast === true
          ? null
          : cfg.forecast_entity || cfg.entity || null;
      if (forecast !== this.cfg?.forecast_entity) {
        this.forecasts = null;
        this.request = null;
        this.next = 0;
      }
      super.setConfig({ ...cfg, forecast_entity: forecast });
      void this.refresh();
    }
    set hass(h) {
      super.hass = h;
      void this.refresh();
    }
    get hass() {
      return super.hass;
    }
    connectedCallback() {
      super.connectedCallback();
      void this.refresh();
      this.timer ??= setInterval(() => {
        this.update();
        void this.refresh();
      }, 45000);
    }
    disconnectedCallback() {
      clearInterval(this.timer);
      this.timer = null;
      this.request = null;
    }
    async refresh() {
      const id = this.cfg?.forecast_entity;
      if (
        !this.isConnected ||
        !this.hass?.callApi ||
        !entityId(id, "weather") ||
        this.request ||
        Date.now() < (this.next ?? 0)
      )
        return;
      const token = Symbol();
      this.request = token;
      const rows = forecast(this.hass, id);
      // Daily highs/lows are independent of the slower hourly response.
      await Promise.all(
        (["daily", "hourly"] as const).map(async (period) => {
          const values = await rows[period];
          if (this.request !== token) return;
          this.forecasts = {
            daily: [],
            hourly: [],
            ...this.forecasts,
            [period]: values,
          };
          this.update();
        }),
      );
      if (this.request !== token) return;
      this.next = rows.until;
      this.request = null;
    }
    format(value, digits = 1) {
      return new Intl.NumberFormat(this.locale, {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }).format(value);
    }
    sensorId(key) {
      if (entityId(this.cfg[key], "sensor")) return this.cfg[key];
      const anchor = this.cfg.station_entity,
        suffix = stationFields[key];
      if (suffix && entityId(this.cfg.entities?.[suffix], "sensor"))
        return this.cfg.entities[suffix];
      return suffix && entityId(anchor, "sensor") && stationSuffix.test(anchor)
        ? anchor.replace(stationSuffix, suffix)
        : null;
    }
    binaryId(key) {
      if (entityId(this.cfg[key], "binary_sensor")) return this.cfg[key];
      const anchor = this.cfg.station_entity;
      const match =
        entityId(anchor, "sensor") &&
        /^sensor\.(.+)_sensors_(?:temperature|precipitation_rate)$/.exec(
          anchor,
        );
      return match ? `binary_sensor.${match[1]}_binary_sensors_${key}` : null;
    }
    reading(key) {
      const id = this.sensorId(key);
      if (id) {
        const e = this.entity(id);
        const offline = this.state(this.binaryId("data_available")) === "off";
        // A configured observation always comes from the station, never a rounded forecast attribute.
        return {
          value: offline ? null : numeric(e?.state),
          unit: e?.attributes?.unit_of_measurement ?? "",
        };
      }
      const a = this.entity(this.cfg.entity)?.attributes ?? {};
      const field = {
        temperature: ["temperature", "temperature_unit"],
        apparent_temperature: ["apparent_temperature", "temperature_unit"],
        wind: ["wind_speed", "wind_speed_unit"],
      }[key];
      return field
        ? { value: numeric(a[field[0]]), unit: a[field[1]] ?? "" }
        : { value: null, unit: "" };
    }
    cachedOutlook(long = false) {
      const c = this.cfg;
      if (!c.forecast_entity || !c.summary_entity) return null;
      const e = this.entity(c.summary_entity),
        a = e?.attributes;
      const age = Date.now() - Date.parse(a?.updated_at);
      if (
        a?.forecast_entity !== c.forecast_entity ||
        a?.source !== "ai_task" ||
        !Number.isFinite(age) ||
        age < -60000 ||
        age > 2100000
      )
        return null;
      const raw = long ? a.long_outlook : e.state;
      if (!available(raw) || typeof raw !== "string") return null;
      const text = raw.trim();
      return text && text.length <= (long ? 220 : 100)
        ? { text, glyph: "", ai: true }
        : null;
    }
    dayKey(d) {
      return localDate(
        d,
        this.timezone,
        { year: "numeric", month: "2-digit", day: "2-digit" },
        "sv-SE",
      );
    }
    time(d, day = false) {
      return localDate(
        d,
        this.timezone,
        {
          ...(day ? { weekday: "short", month: "short", day: "numeric" } : {}),
          hour: "numeric",
          minute: "2-digit",
        },
        this.locale,
      );
    }
    weatherData() {
      const c = this.cfg,
        now = Date.now(),
        temp = this.reading("temperature"),
        apparent = this.reading("apparent_temperature"),
        wind = this.reading("wind");
      const stationOnline =
        this.state(this.binaryId("data_available")) !== "off";
      const dirId = this.sensorId("wind_cardinal"),
        dirRaw = this.state(dirId);
      const bearing = numeric(this.entity(c.entity)?.attributes?.wind_bearing);
      const directions = [
        "N",
        "NNE",
        "NE",
        "ENE",
        "E",
        "ESE",
        "SE",
        "SSE",
        "S",
        "SSW",
        "SW",
        "WSW",
        "W",
        "WNW",
        "NW",
        "NNW",
      ];
      const stationDirection = String(dirRaw ?? "").toUpperCase();
      const direction = dirId
        ? stationOnline && directions.includes(stationDirection)
          ? stationDirection
          : ""
        : bearing !== null && bearing >= 0 && bearing <= 360
          ? directions[Math.round(bearing / 22.5) % 16]
          : "";
      const providerCondition = this.state(c.entity),
        sunState = this.state("sun.sun");
      const stationOn = (key) =>
        stationOnline && this.state(this.binaryId(key)) === "on";
      const raining = stationOn("is_raining"),
        freezing = stationOn("is_freezing");
      const wet = [
        "rainy",
        "pouring",
        "lightning",
        "lightning-rainy",
        "snowy",
        "snowy-rainy",
        "hail",
      ];
      const rawCondition =
        raining && !wet.includes(providerCondition)
          ? "rainy"
          : providerCondition;
      const condition = currentConditionOf(rawCondition, sunState);
      const rain = this.reading("rain"),
        todayRain = this.reading("rain_today"),
        intensityRaw = this.state(this.sensorId("rain_intensity"));
      const intensity =
        typeof intensityRaw === "string"
          ? intensityRaw.toLowerCase().replace(/[_-]+/g, " ").trim()
          : "";
      const rainLabel =
        /^(very light|light|moderate|heavy|very heavy|extreme) rain$/.test(
          intensity,
        )
          ? intensity[0].toUpperCase() + intensity.slice(1)
          : "";
      const rainGlyph = /heavy|extreme/.test(rainLabel.toLowerCase())
        ? "heavy"
        : /light/.test(rainLabel.toLowerCase())
          ? "light"
          : "rain";
      const alerts = alertsFrom(this.entity(c.nws), now);
      const alertCount = numeric(this.state(c.nws)) ?? 0;
      const unknownAlerts =
        alertCount > 0 &&
        !alerts.length &&
        !Array.isArray(this.entity(c.nws)?.attributes?.Alerts);
      const unavailableAlerts = Boolean(c.nws) && !available(this.state(c.nws));
      const recent = dateValue(this.state(this.sensorId("lightning_time"))),
        age = Math.floor((now - recent) / 60000);
      const distance = this.reading("lightning_distance"),
        dUnit = String(distance.unit).toLowerCase();
      const mi =
        distance.value === null
          ? null
          : dUnit === "km"
            ? distance.value * 0.621371
            : dUnit === "mi"
              ? distance.value
              : null;
      // Display a recent station observation, never a warning or an all-clear.
      const lightning =
        stationOnline &&
        Number.isFinite(age) &&
        age >= 0 &&
        age < 30 &&
        (mi === null || (mi >= 0 && mi <= 15))
          ? {
              label:
                mi === null
                  ? "Lightning detected"
                  : "Nearby lightning detected",
              detail: [
                mi === null ? "" : this.format(mi, 1) + " mi away",
                age === 0 ? "Just now" : age + " min ago",
              ]
                .filter(Boolean)
                .join(" · "),
            }
          : stationOn("is_lightning") && mi === null && !Number.isFinite(age)
            ? { label: "Lightning detected", detail: "WeatherFlow station" }
            : null;
      const units =
        this.entity(c.forecast_entity)?.attributes?.temperature_unit ||
        this.hass?.config?.unit_system?.temperature ||
        temp.unit;
      const today = this.dayKey(new Date(now));
      const dailyRows = this.forecasts?.daily ?? [];
      const findDay = (key) =>
        dailyRows.find((x) => {
          const t = dateValue(x?.datetime);
          return Number.isFinite(t) && this.dayKey(new Date(t)) === key;
        });
      const daily = findDay(today),
        futureDays = [];
      const dateAnchor = Date.parse(today + "T12:00:00Z");
      for (let offset = 1; offset <= 2; offset++) {
        const date = new Date(dateAnchor + offset * 86400000);
        if (!Number.isFinite(+date)) continue;
        const forecast = findDay(date.toISOString().slice(0, 10));
        if (forecast)
          futureDays.push({
            forecast,
            label:
              offset === 1
                ? "Tomorrow"
                : localDate(date, "UTC", { weekday: "long" }, this.locale),
          });
      }
      const hourly = (this.forecasts?.hourly ?? [])
        .filter((x) => {
          const t = dateValue(x?.datetime);
          return t >= now && t <= now + 6 * 3600000;
        })
        .sort((a, b) => Date.parse(a.datetime) - Date.parse(b.datetime));
      return {
        temp,
        apparent,
        wind,
        direction,
        condition,
        rawCondition,
        sunState,
        freezing,
        rain,
        todayRain,
        rainLabel,
        rainGlyph,
        alerts,
        unknownAlerts,
        unavailableAlerts,
        lightning,
        daily,
        futureDays,
        hourly,
        units,
      };
    }
    outlook(w) {
      const future = w.hourly.slice(0, 4);
      if (!future.length) return null;
      const wet = [
        "rainy",
        "pouring",
        "lightning-rainy",
        "lightning",
        "snowy",
        "snowy-rainy",
        "hail",
      ];
      const possible = future.find(
        (h) =>
          (numeric(h.precipitation_probability) ?? 0) >= 60 ||
          (wet.includes(h.condition) && h.precipitation_probability == null),
      );
      const first = future.find((x) => numeric(x.temperature) !== null),
        last = [...future]
          .reverse()
          .find((x) => numeric(x.temperature) !== null);
      const text = [];
      let glyph = "";
      if (possible && !(w.rain.value > 0)) {
        const hazard =
          {
            lightning: "Thunderstorms",
            "lightning-rainy": "Thunderstorms",
            snowy: "Snow",
            "snowy-rainy": "Wintry mix",
            hail: "Hail",
          }[possible.condition] ?? "Rain";
        glyph = hazard === "Rain" ? "rain" : conditionOf(possible.condition)[1];
        text.push(
          hazard +
            " likely around " +
            this.time(new Date(possible.datetime)) +
            ".",
        );
      }
      if (
        first &&
        last &&
        first !== last &&
        Math.abs(Number(last.temperature) - Number(first.temperature)) >=
          (w.units === "°C" ? 2 : 4)
      ) {
        const change =
          Number(last.temperature) < Number(first.temperature)
            ? "fall"
            : "rise";
        text.push(
          "Temps " +
            change +
            " to " +
            this.format(Number(last.temperature), 0) +
            (w.units || "°") +
            " by " +
            this.time(new Date(last.datetime)) +
            ".",
        );
      }
      return text.length ? { text: text.join(" "), glyph } : null;
    }
    dailySynopsis(w) {
      return w.futureDays
        .map(({ label, forecast }) => {
          const condition = conditionOf(forecast.condition)[0].toLowerCase(),
            high = numeric(forecast.temperature);
          const details = [
            condition,
            high === null
              ? ""
              : "high " + this.format(high, 0) + (w.units || "°"),
          ].filter(Boolean);
          return details.length ? label + ": " + details.join(", ") : "";
        })
        .filter(Boolean)
        .join("; ");
    }
    until(a) {
      return Number.isFinite(a.expiration)
        ? "Until " +
            this.time(
              new Date(a.expiration),
              this.dayKey(new Date(a.expiration)) !== this.dayKey(new Date()),
            )
        : "";
    }
    alertMarkup(w) {
      let result = "";
      if (w.alerts.length || w.unknownAlerts) {
        const a = w.alerts[0],
          count = w.alerts.length;
        const label =
          count > 1 ? "View all " + count + " alerts" : "View alert";
        result += `<div class="weather-alert official ${a?.kind ?? ""}">${svg("warn")}<div><span class="eyebrow">National Weather Service</span><strong>${html(a?.title ?? "Active NWS alert")}</strong>${this.until(a ?? {}) ? `<small>${html(this.until(a))}</small>` : ""}</div>${this.action("alerts", html(label), "link alert-link")}</div>`;
      } else if (w.unavailableAlerts)
        result += '<p class="micro weather-feed">NWS alerts unavailable</p>';
      if (w.lightning)
        result += `<div class="weather-alert observation">${svg("bolt")}<div><span class="eyebrow">Local observation</span><strong>${html(w.lightning.label)}</strong><small>${html(w.lightning.detail)}</small></div></div>`;
      return result;
    }
    ambient(w) {
      if (this.cfg.ambient_motion === false) return null;
      const night =
        w.sunState === "below_horizon" ||
        (w.sunState !== "above_horizon" && w.rawCondition === "clear-night");
      const speed = String(w.wind.unit).toLowerCase(),
        rate = String(w.rain.unit).toLowerCase();
      const mph =
        (w.wind.value ?? 0) *
        ({
          "km/h": 0.621371,
          "m/s": 2.23694,
          kn: 1.15078,
          kt: 1.15078,
          mph: 1,
          "mi/h": 1,
        }[speed] ?? 0);
      const inches =
        (w.rain.value ?? 0) *
        ({
          "in/h": 1,
          "in/hr": 1,
          "in/hour": 1,
          "mm/h": 1 / 25.4,
          "mm/hr": 1 / 25.4,
        }[rate] ?? 0);
      const state =
        ["sunny", "clear-night"].includes(w.rawCondition) && mph >= 7
          ? "clear-breeze"
          : w.rawCondition;
      const windLevel = mph >= 16 ? "strong" : "normal";
      const rainLevel =
        inches >= 0.3 || w.rainGlyph === "heavy" ? "strong" : "normal";
      const backdrop = atmosphere(state, { night, windLevel, rainLevel });
      return backdrop
        ? { backdrop, key: [state, night, windLevel, rainLevel].join(":") }
        : null;
    }
    update() {
      // HA telemetry can refresh every few seconds. Continue the same loop when
      // readings change, but start a new scene for a new condition or intensity.
      const before = this.content?.querySelector("[data-ambient-key]");
      const oldArt = before?.querySelector(".atmosphere");
      const time = oldArt
        ?.getAnimations({ subtree: true })
        .map((a) => a.currentTime);
      super.update();
      const after = this.content?.querySelector("[data-ambient-key]");
      if (
        !time?.length ||
        !after ||
        before === after ||
        after.dataset.ambientKey !== before.dataset.ambientKey
      )
        return;
      after
        .querySelector(".atmosphere")
        ?.getAnimations({ subtree: true })
        .forEach((a, i) => {
          if (typeof time[i] === "number") a.currentTime = time[i];
        });
    }
    static cardSurface = true;
    card(w, dialog = false) {
      const wholeCard = !dialog && this.cfg.whole_card_action === true;
      const refs = [];
      const shortTemp = w.temp.value === null ? "" : this.format(w.temp.value);
      const high = numeric(w.daily?.temperature),
        low = numeric(w.daily?.templow),
        out = this.cachedOutlook() ?? this.outlook(w);
      if (
        w.apparent.value !== null &&
        (w.temp.value === null ||
          w.apparent.unit !== w.temp.unit ||
          Math.abs(w.apparent.value - w.temp.value) >=
            (w.apparent.unit === "°C" ? 2 : 3))
      )
        refs.push(
          `<span>Feels like ${html(this.format(w.apparent.value) + (w.apparent.unit || "°"))}</span>`,
        );
      if (w.wind.value !== null) {
        const calm = isCalmWind(w.wind.value),
          direction = calm ? "" : w.direction;
        const amt = calm
          ? "Calm"
          : this.format(w.wind.value) + (w.wind.unit ? " " + w.wind.unit : "");
        refs.push(
          `<span aria-label="${html(calm ? "Wind: calm" : "Wind " + amt + (direction ? " from " + direction : ""))}">${svg("wind")}${html(windText(amt, direction))}</span>`,
        );
      }
      if (w.freezing) refs.push("<span>Freezing at the station</span>");
      if (w.todayRain.value >= 0.005)
        refs.push(
          `<span class="weather-rain-total" aria-label="Rain today">${svg("drop")}${html(this.format(w.todayRain.value, 2) + (w.todayRain.unit ? " " + w.todayRain.unit : "") + " today")}</span>`,
        );
      if (w.rain.value > 0)
        refs.push(
          `<span class="weather-rain-rate" title="${html(w.rainLabel || "Rain rate")}">${svg(w.rainGlyph)}${html([w.rainLabel, this.format(w.rain.value, w.rain.value < 0.01 ? 3 : 2) + (w.rain.unit ? " " + w.rain.unit : "")].filter(Boolean).join(" · "))}</span>`,
        );
      if (high !== null || low !== null) {
        const extrema = [
          high !== null ? `H\u00a0${this.format(high, 0)}°` : "",
          low !== null ? `L\u00a0${this.format(low, 0)}°` : "",
        ].filter(Boolean);
        const aria = [
          high !== null ? `High ${this.format(high, 0)} degrees` : "",
          low !== null ? `low ${this.format(low, 0)} degrees` : "",
        ].filter(Boolean);
        refs.unshift(
          `<span class="weather-range" aria-label="${html(aria.join(", "))}">${html(extrema.join("\u00a0·\u00a0"))}</span>`,
        );
      }
      const later = dialog ? "" : this.dailySynopsis(w);
      const synopsis =
        (!dialog ? this.cachedOutlook(true)?.text : null) ??
        [
          out?.text?.trim().replace(/([^.!?])$/, "$1."),
          later ? later + "." : "",
        ]
          .filter(Boolean)
          .join(" ");
      const title = this.cfg.title || "Current Weather";
      const ready =
        shortTemp ||
        w.condition[0] ||
        high !== null ||
        low !== null ||
        refs.length;
      const ambient = dialog ? null : this.ambient(w);
      const content = `${this.alertMarkup(w)}
        ${this.cardHeader({ title: this.cfg.show_heading !== false || dialog ? title : null, kind: "eyebrow", action: dialog ? null : "weather", actionLabel: this.detailsPath ? "Open Weather dashboard" : "Weather details", wholeCard })}
        <div class="wx-glimpse-stage"><div class="wx-glimpse-main"><div class="wx-now"><div>${shortTemp ? `<div class="temp">${html(shortTemp)}<span>${html(w.temp.unit)}</span></div>` : ""}</div>
        </div>
        ${w.condition[0] ? `<div class="weather-condition">${html(w.condition[0])}</div>` : ""}
        </div>${ambient ? `<div class="wx-glimpse-art">${ambient.backdrop}</div>` : ""}</div>
        ${refs.length ? `<div class="weather-readings">${refs.join("")}</div>` : ""}
        ${synopsis ? `<aside class="wx-outlook">${out?.glyph ? svg(out.glyph) : ""}<div><span class="eyebrow">What changes next</span><strong>${html(synopsis)}</strong></div></aside>` : ""}
        ${!ready && !w.alerts.length && !w.lightning ? '<p class="micro">No current readings available.</p>' : ""}
      `;
      return dialog
        ? `<section class="card weather weather-in-dialog" aria-label="${html(title)}">${content}</section>`
        : renderCardShell(
            {
              className: ambient
                ? "card weather weather-ambient"
                : "card weather",
              label: title,
              opensOnClick: wholeCard,
              data: ambient ? { "data-ambient-key": ambient.key } : undefined,
            },
            content,
          );
    }
    details(key) {
      const w = this.weatherData();
      if (key === "alerts") {
        const kinds = [
          ["warning", "Warnings"],
          ["watch", "Watches"],
          ["advisory", "Advisories"],
          ["statement", "Other alerts"],
        ];
        const body = kinds
          .map(([type, label]) => {
            const rows = w.alerts.filter((a) => a.kind === type);
            return rows.length
              ? `<section class="wx-alert-list"><h3>${label}</h3>${rows.map((a) => `<article><strong>${html(a.title)}</strong><small>${html(this.until(a))}</small>${a.headline ? `<p>${html(a.headline)}</p>` : ""}${a.description ? `<p>${html(a.description)}</p>` : ""}${a.instruction ? `<p>${html(a.instruction)}</p>` : ""}</article>`).join("")}</section>`
              : "";
          })
          .join("");
        return {
          title: "National Weather Service alerts",
          body: body || "<p>NWS alert details are not available.</p>",
        };
      }
      const hourly = w.hourly
        .map((h) => {
          const [name, glyph] = conditionOf(h.condition),
            t = numeric(h.temperature),
            rain = numeric(h.precipitation_probability);
          return `<div><span>${html(this.time(new Date(h.datetime)))}</span>${svg(glyph)}<span>${html(name)}</span><strong>${t === null ? "" : html(this.format(t, 0) + (w.units || "°"))}</strong><span>${rain === null ? "" : html(this.format(rain, 0) + "% precip.")}</span></div>`;
        })
        .join("");
      const extended = this.cachedOutlook(true);
      const detail = extended
        ? `<aside class="wx-outlook wx-extended"><div><span class="eyebrow">Extended outlook</span><strong>${html(extended.text)}</strong></div></aside>`
        : "";
      return {
        title: "Weather details",
        body:
          this.card(w, true) +
          detail +
          (hourly
            ? `<details class="wx-hourly"><summary>Hourly forecast</summary>${hourly}</details>`
            : ""),
      };
    }
    get detailsPath() {
      const path = this.cfg?.details_path;
      return typeof path === "string" &&
        /^\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)+$/i.test(path)
        ? path
        : null;
    }
    activate(key) {
      const path = key === "weather" ? this.detailsPath : null;
      if (!path) {
        this.open(key);
        return;
      }
      if (location.pathname !== path) {
        history.pushState(null, "", path);
        window.dispatchEvent(new Event("location-changed"));
      }
    }
    constructor() {
      super();
      this.dialog.addEventListener("click", (e) => {
        const a = e.target.closest("button[data-action]");
        if (a?.dataset.action === "alerts") this.open("alerts");
      });
    }
    render() {
      const w = this.weatherData();
      if (!this.compact) return this.card(w);
      const parts = [
        w.temp.value === null ? "" : this.format(w.temp.value) + w.temp.unit,
        w.condition[0],
      ].filter(Boolean);
      const visibleAlert =
        this.cfg.show_alert_badges !== false &&
        (w.alerts.length > 0 || w.unknownAlerts);
      const badge =
        this.cfg.show_alert_badges === false
          ? ""
          : visibleAlert
            ? svg("warn")
            : w.lightning
              ? svg("bolt")
              : "";
      return this.homeStatusPill("weather", {
        title: "Weather",
        subtitle: parts.join(" · "),
        glyph: svg(w.condition[1]),
        alert: badge,
        alertLabel: visibleAlert ? "NWS alert" : "Local lightning observation",
      });
    }
  };
}
