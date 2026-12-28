import { compassDirection } from "../localization/weather-labels.mjs";
import {
  hourFormat,
  translate,
  formatNumber,
} from "../localization/locale.mjs";
import type { TranslationKey } from "../localization/catalogs.mjs";
import {
  choice,
  type EditorOptions,
  device,
  entity,
  field,
  flag,
  form,
  normalizedEditor,
  section,
  text,
} from "../ui/editor-schema.mjs";
import { renderCardShell } from "../ui/chrome.mjs";
import {
  compactWidthField,
  compactWidthHelper,
} from "../ui/responsive-presentation.mjs";
import type { HomeAssistant, EntityState } from "../types.js";
import { asset } from "../ui/assets.mjs";
import { isCalmWind, weatherNumber as numeric } from "../weather-reading.mjs";
const { atmosphere } = await import(asset("dashboard/weather-ambient.js"));
import {
  currentWeatherRoleKeys as stationFields,
  stationBindings,
  stationConfigured,
  stationEditorOptions,
  allWeatherStatusRoles,
  type WeatherSensorRole,
  type WeatherStatusRole,
} from "./weather-device-roles.mjs";
export function weatherEditorFields(
  extraStation: string[] = [],
  config: Record<string, unknown> = {},
  metricIcons = false,
) {
  const automatic =
    config.responsive === true && typeof config.compact !== "boolean";
  return [
    entity("entity", ["weather"]),
    device("station_device", [
      {
        domain: "sensor",
        device_class: [
          "temperature",
          "humidity",
          "wind_speed",
          "precipitation_intensity",
        ],
      },
    ]),
    text("title"),
    section(
      "advanced_sources",
      "Advanced sources and reading overrides",
      [
        entity("forecast_entity", ["weather"]),
        entity("nws", ["sensor"]),
        entity("summary_entity", ["sensor"]),
        entity("sun_entity", ["sun"]),
        entity("station_entity", ["sensor"]),
        device("station_status_device", [{ domain: "binary_sensor" }]),
        section(
          "entities",
          "Station reading overrides",
          [...new Set([...Object.values(stationFields), ...extraStation])].map(
            (key) => entity(key, ["sensor"]),
          ),
        ),
        section("binary_entities", "Station status overrides", [
          ...[
            "data_available",
            "is_raining",
            "is_freezing",
            "is_lightning",
          ].map((key) => entity(key, ["binary_sensor"])),
        ]),
      ],
      true,
    ),
    section(
      "display",
      "Display",
      [
        choice("editor_presentation", [
          { value: "standard", label: "Standard" },
          { value: "compact", label: "Compact" },
          { value: "automatic", label: "Automatic" },
        ]),
        ...(automatic ? [compactWidthField()] : []),
        flag("editor_show_forecast", true),
        flag("ambient_motion", true),
        flag("show_heading", true),
        flag("show_details", true),
        flag("show_outlook", true),
        flag("show_attributes", true),
        flag("show_rain_indicator", false),
        flag("show_alert_badges", true),
        text("alerts_drawer_id"),
        ...(config.show_details !== false
          ? [
              flag("whole_card_action", false),
              field("details_path", { navigation: {} }),
            ]
          : []),
        ...(metricIcons ? [flag("show_metric_icons", false)] : []),
      ],
      true,
    ),
  ];
}
export function weatherEditorForm(
  extraStation: string[] = [],
  config: Record<string, unknown> = {},
  metricIcons = false,
) {
  return form(
    weatherEditorFields(extraStation, config, metricIcons),
    {
      station_device: "Local weather station (optional)",
      station_status_device: "Separate station status device (optional)",
      station_entity: "Legacy station anchor (optional)",
      entity: "Current conditions source",
      forecast_entity: "Separate forecast source",
      summary_entity: "Weather outlook text sensor",
      nws: "Weather alert entity",
      compact_max_width: "Compact maximum width (px)",
      editor_presentation: "Presentation",
      editor_show_forecast: "Show forecast",
      show_details: "Show details action",
      alerts_drawer_id: "Alert drawer link ID",
      show_rain_indicator: "Show local rain status",
    },
    {
      entity:
        "One weather entity is enough for conditions and forecasts. Alternatively, configure only a local station with supported readings.",
      station_device:
        "Enrich weather conditions with uniquely matched local readings. Missing or ambiguous assignments can be overridden below.",
      forecast_entity:
        "Only choose a different entity if it provides the requested forecast instead.",
      compact_max_width: compactWidthHelper,
      editor_presentation:
        "Standard, Compact or Automatic. The editor saves this selection as the compact and responsive settings.",
      editor_show_forecast:
        "The editor saves this selection as the inverse hide_forecast setting.",
      alerts_drawer_id:
        "Optional unique lowercase ID for opening the alert drawer from a URL fragment. Leave blank unless linking from a notification.",
      show_metric_icons:
        "Show decorative icons beside humidity, dew point and pressure.",
      show_rain_indicator:
        "Include observed rain status when raining, or when a wet provider condition differs from the local observation. Measured rainfall remains visible when available.",
    },
  );
}
export function currentWeatherEditorOptions(
  readings: WeatherSensorRole[] = Object.values(stationFields),
) {
  const stationOptions = stationEditorOptions(
    readings,
    allWeatherStatusRoles,
    true,
  );
  return {
    ...stationOptions,
    project: (config: Record<string, unknown>) => ({
      ...stationOptions.project(config),
      editor_presentation:
        config.compact === true
          ? "compact"
          : config.responsive === true && typeof config.compact !== "boolean"
            ? "automatic"
            : "standard",
      editor_show_forecast: config.hide_forecast !== true,
    }),
    commit: (context: Parameters<typeof stationOptions.commit>[0]) => {
      const next = stationOptions.commit(context);
      const { original, projected, changed } = context;
      if (!projected || !changed) return next;
      if (projected.editor_presentation !== changed.editor_presentation) {
        if (changed.editor_presentation === "automatic") {
          delete next.compact;
          next.responsive = true;
        } else {
          next.compact = changed.editor_presentation === "compact";
          next.responsive = false;
        }
      }
      if (projected.editor_show_forecast !== changed.editor_show_forecast)
        next.hide_forecast = changed.editor_show_forecast === false;
      for (const key of ["editor_presentation", "editor_show_forecast"])
        if (Object.hasOwn(original, key)) next[key] = original[key];
        else delete next[key];
      return next;
    },
  };
}
const conditions = {
  "clear-night": ["wx.clearNight", "moon"],
  sunny: ["wx.sunny", "sun"],
  cloudy: ["wx.cloudy", "cloud"],
  partlycloudy: ["wx.partlyCloudy", "partly"],
  rainy: ["wx.rainy", "rain"],
  pouring: ["wx.heavyRain", "heavy"],
  lightning: ["wx.storm", "storm"],
  "lightning-rainy": ["wx.stormRain", "stormRain"],
  fog: ["wx.fog", "fog"],
  hail: ["wx.hail", "hail"],
  snowy: ["wx.snow", "snow"],
  "snowy-rainy": ["wx.wintryMix", "mix"],
  windy: ["wx.windy", "wind"],
  "windy-variant": ["wx.windyCloudy", "windCloud"],
  exceptional: ["wx.exceptional", "warn"],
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
const get = (obj, ...keys) => keys.map((k) => obj?.[k]).find(available);
const dateValue = (value) => (available(value) ? Date.parse(value) : NaN);
const rank = (value, order) =>
  Math.max(0, order.indexOf(String(value ?? "").toLowerCase()) + 1);
function alertsFrom(
  entity: WeatherEntity | undefined,
  now: number,
  locale: string,
) {
  const rows = entity?.attributes?.Alerts;
  const byId = new Map();
  if (!Array.isArray(rows)) return [];
  for (const raw of rows) {
    const r = raw?.properties ?? raw;
    const title = String(
      get(r, "Event", "event", "title") ?? translate(locale, "wx.nwsAlert"),
    );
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
  station_device?: string;
  station_status_device?: string;
  nws?: string;
  alerts_drawer_id?: string;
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
function conditionOf(value, locale = "en-US") {
  const known = Object.hasOwn(conditions, value)
    ? conditions[value]
    : undefined;
  if (known) return [translate(locale, known[0] as TranslationKey), known[1]];
  return available(value)
    ? [
        String(value)
          .replace(/[-_]/g, " ")
          .replace(/^./, (c) => c.toUpperCase()),
        "",
      ]
    : ["", ""];
}
function currentConditionOf(value, sunState, locale: string) {
  if (sunState === "above_horizon" && value === "clear-night")
    return [translate(locale, "wx.clear"), "sun"];
  const [name, glyph] = conditionOf(value, locale);
  if (sunState !== "below_horizon") return [name, glyph];
  if (glyph === "sun" || glyph === "moon")
    return [translate(locale, "wx.clearNight"), "moon"];
  const nightGlyphs = {
    partly: "partlyNight",
    cloud: "cloudNight",
    fog: "fogNight",
    windCloud: "windCloudNight",
  };
  return [name, nightGlyphs[glyph] ?? glyph];
}
const alertLinkEvents = ["hashchange", "popstate", "location-changed"] as const;
type AlertLinkOwner = HTMLElement & {
  alertDrawerId: string | undefined;
  alertLinkPath?: string;
};
const alertLinkRegistryKey = Symbol.for(
  "harborline.weather-alert-link.registry",
);
type AlertLinkRegistry = Document & {
  [alertLinkRegistryKey]?: Set<AlertLinkOwner>;
};
const alertLinkRegistry = () =>
  ((document as AlertLinkRegistry)[alertLinkRegistryKey] ??= new Set());
const validAlertLink = (value: unknown): string | undefined =>
  typeof value === "string" && /^[a-z][a-z0-9_-]{0,63}$/.test(value)
    ? value
    : undefined;

export function createCurrentWeather(
  Base: new () => any,
  { html, localDate, entityId }: WeatherDependencies,
) {
  const windText = (s, d) => [s, d].filter(Boolean).join(" ");
  return class CurrentWeather extends Base {
    declare forecasts: Record<
      "daily" | "hourly",
      Awaited<ReturnType<typeof forecast>["daily"]>
    >;
    declare request: symbol;
    declare timer: ReturnType<typeof setInterval>;
    declare next: number;
    declare alertLinkPath?: string;
    declare alertLinkObserver?: ResizeObserver;
    declare alertLinkSession?: { id: string; path: string };
    get alertDrawerId() {
      // This optional route is for Current Weather, not the separate banner.
      return this.localName === "harborline-weather"
        ? validAlertLink(this.cfg?.alerts_drawer_id)
        : undefined;
    }
    connectAlertLink() {
      if (!this.isConnected || !this.alertDrawerId || this.alertLinkPath)
        return;
      this.alertLinkPath = location.pathname;
      alertLinkRegistry().add(this as unknown as AlertLinkOwner);
      for (const event of alertLinkEvents)
        window.addEventListener(event, this.syncAlertLink);
      if (typeof ResizeObserver === "function") {
        this.alertLinkObserver = new ResizeObserver(this.syncAlertLink);
        this.alertLinkObserver.observe(this as unknown as Element);
      }
      queueMicrotask(this.syncAlertLink);
    }
    disconnectAlertLink() {
      if (!this.alertLinkPath) return;
      const session = this.alertLinkSession;
      this.alertLinkSession = undefined;
      this.alertLinkPath = undefined;
      alertLinkRegistry().delete(this as unknown as AlertLinkOwner);
      for (const event of alertLinkEvents)
        window.removeEventListener(event, this.syncAlertLink);
      this.alertLinkObserver?.disconnect();
      this.alertLinkObserver = undefined;
      if (session && this.dialog.open) this.dialog.close();
      queueMicrotask(() => window.dispatchEvent(new Event("location-changed")));
    }
    ownsAlertLink() {
      const id = this.alertDrawerId;
      return Boolean(
        id &&
        this.alertLinkPath === location.pathname &&
        location.hash === "#" + id &&
        [...alertLinkRegistry()].find(
          (card) =>
            card.alertDrawerId === id &&
            card.alertLinkPath === location.pathname &&
            card.isConnected &&
            card.getClientRects().length > 0,
        ) === (this as unknown as AlertLinkOwner),
      );
    }
    hasLinkedAlerts() {
      return Boolean(
        this.hass &&
        available(this.state(this.cfg?.nws)) &&
        alertsFrom(this.entity(this.cfg?.nws), Date.now(), this.locale).length,
      );
    }
    syncAlertLink = () => {
      if (!this.alertLinkPath) return;
      const owns = this.ownsAlertLink();
      const session = this.alertLinkSession;
      if (session) {
        if (!owns) {
          this.alertLinkSession = undefined;
          if (this.dialog.open) this.dialog.close();
        } else if (this.dialog.open && !this.hasLinkedAlerts()) {
          this.dialog.close();
        }
        return;
      }
      if (
        !owns ||
        this.dialog.open ||
        !this.content?.children.length ||
        !this.hasLinkedAlerts()
      )
        return;
      const next = { id: this.alertDrawerId!, path: location.pathname };
      this.alertLinkSession = next;
      void this.open(
        "alerts",
        () =>
          this.alertLinkSession === next &&
          this.ownsAlertLink() &&
          this.hasLinkedAlerts(),
      ).then((opened: boolean) => {
        if (!opened && this.alertLinkSession === next)
          this.alertLinkSession = undefined;
      });
    };
    static stylesheet = "styles/cards/current-weather-day-night.css";
    static extraStylesheets = ["styles/cards/weather-ambient-glimpse-hit.css"];
    static getConfigForm(config = {}) {
      return weatherEditorForm([], config);
    }
    static getDeviceEditorOptions(): EditorOptions {
      return currentWeatherEditorOptions();
    }
    static getConfigElement() {
      return normalizedEditor(
        (config) => this.getConfigForm(config),
        [],
        this.getDeviceEditorOptions(),
      );
    }
    static getStubConfig(): WeatherConfig {
      return {};
    }
    setConfig(cfg) {
      if (this.alertDrawerId !== validAlertLink(cfg.alerts_drawer_id))
        this.disconnectAlertLink();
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
      this.connectAlertLink();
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
      this.connectAlertLink();
      void this.refresh();
      this.timer ??= setInterval(() => {
        this.update();
        void this.refresh();
      }, 45000);
    }
    disconnectedCallback() {
      this.disconnectAlertLink();
      super.disconnectedCallback();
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
    tr(
      key: TranslationKey,
      substitutions?: Readonly<Record<string, string | number>>,
    ) {
      return translate(this.locale, key, substitutions);
    }
    format(value, digits = 1) {
      return new Intl.NumberFormat(this.locale, {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }).format(value);
    }
    hasDistinctApparentTemperature(w) {
      const unit = String(w.temp.unit ?? "")
        .trim()
        .toUpperCase();
      const apparentUnit = String(w.apparent.unit ?? "")
        .trim()
        .toUpperCase();
      return (
        w.apparent.value !== null &&
        (w.temp.value === null ||
          !unit ||
          unit !== apparentUnit ||
          this.format(w.temp.value) !== this.format(w.apparent.value))
      );
    }
    sensorId(key: keyof typeof stationFields) {
      const role = stationFields[key];
      return role
        ? stationBindings(this.hass, this.cfg, true).sensors[role]
        : null;
    }
    binaryId(key: WeatherStatusRole) {
      return stationBindings(this.hass, this.cfg, true).status[key] ?? null;
    }
    stationOnline() {
      const { dataAvailability, status } = stationBindings(
        this.hass,
        this.cfg,
        true,
      );
      if (
        ["unavailable", "ambiguous", "invalid-override"].includes(
          dataAvailability.status,
        )
      )
        return false;
      return (
        !status.data_available || this.state(status.data_available) === "on"
      );
    }
    reading(key) {
      const id = this.sensorId(key);
      if (id) {
        const e = this.entity(id);
        const offline = !this.stationOnline();
        // A configured observation always comes from the station, never a rounded forecast attribute.
        return {
          value: offline ? null : numeric(e?.state),
          unit: e?.attributes?.unit_of_measurement ?? "",
        };
      }
      if (stationConfigured(this.cfg)) return { value: null, unit: "" };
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
          ...hourFormat(this.hass),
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
      const stationOnline = this.stationOnline();
      const dirId = this.sensorId("wind_cardinal"),
        dirRaw = this.state(dirId);
      const stationBearing = numeric(
        this.state(this.sensorId("wind_direction")),
      );
      const bearing = stationConfigured(c)
        ? stationOnline
          ? stationBearing
          : null
        : numeric(this.entity(c.entity)?.attributes?.wind_bearing);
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
        sunState = this.state(
          entityId(this.cfg.sun_entity, "sun")
            ? this.cfg.sun_entity
            : "sun.sun",
        );
      const stationOn = (key) =>
        stationOnline && this.state(this.binaryId(key)) === "on";
      const rainObservation = stationOnline
        ? this.state(this.binaryId("is_raining"))
        : undefined;
      const raining = rainObservation === "on",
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
      const condition = currentConditionOf(rawCondition, sunState, this.locale);
      const rain = this.reading("rain"),
        todayRain = this.reading("rain_today"),
        intensityRaw = this.state(this.sensorId("rain_intensity"));
      // WeatherFlow supplies bare intensity tokens; other providers may append
      // "rain". Keep classification independent of the rendered locale.
      const intensity =
        stationOnline &&
        rainObservation !== "off" &&
        (raining || rain.value > 0) &&
        typeof intensityRaw === "string"
          ? intensityRaw
              .toLowerCase()
              .replace(/[\s_-]+/g, " ")
              .trim()
              .replace(/ rain$/, "")
          : "";
      const intensityKeys = {
        "very light": "wx.veryLightRain",
        light: "wx.lightRain",
        moderate: "wx.moderateRain",
        heavy: "wx.heavyRain",
        "very heavy": "wx.veryHeavyRain",
        extreme: "wx.extremeRain",
      } satisfies Record<string, TranslationKey>;
      const intensityKey = Object.hasOwn(intensityKeys, intensity)
        ? intensityKeys[intensity]
        : undefined;
      const rainLabel = intensityKey ? this.tr(intensityKey) : "";
      const rainGlyph =
        /heavy|extreme/.test(intensity) && intensityKey
          ? "heavy"
          : /light/.test(intensity) && intensityKey
            ? "light"
            : "rain";
      const alerts = alertsFrom(this.entity(c.nws), now, this.locale);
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
              nearby: mi !== null,
              stationOnly: false,
              label: this.tr(
                mi === null ? "wx.lightning" : "wx.nearbyLightning",
              ),
              detail: [
                mi === null
                  ? ""
                  : this.tr("wx.distanceAway", {
                      distance:
                        this.format(distance.value, 1) + " " + distance.unit,
                    }),
                age === 0
                  ? this.tr("wx.justNow")
                  : this.tr("wx.minutesAgo", {
                      count: formatNumber(this.locale, age),
                    }),
              ]
                .filter(Boolean)
                .join(" · "),
            }
          : stationOn("is_lightning") && mi === null && !Number.isFinite(age)
            ? {
                nearby: false,
                stationOnly: true,
                label: this.tr("wx.lightning"),
                detail: this.tr("wx.lightningStation"),
              }
            : null;
      const units =
        this.entity(c.forecast_entity)?.attributes?.temperature_unit ||
        this.hass?.config?.unit_system?.temperature ||
        "";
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
                ? this.tr("wx.tomorrow")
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
        providerCondition,
        rainObservation,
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
    rainContextParts(w) {
      const includeStatus = this.cfg.show_rain_indicator === true;
      const active =
        w.rainObservation === "on" ||
        (w.rainObservation !== "off" && w.rain.value > 0);
      const providerWet = [
        "rainy",
        "pouring",
        "lightning-rainy",
        "snowy-rainy",
      ].includes(w.providerCondition);
      const amount = ({ value, unit }) => {
        // Keep a real small positive measurement distinct from zero after formatting.
        const digits = value > 0 && value < 0.01 ? 3 : 2;
        const formatted =
          value > 0 && value < 0.0005
            ? "<" + this.format(0.001, 3)
            : this.format(value, digits);
        return formatted + (unit ? " " + unit : "");
      };
      const parts = [];
      if (includeStatus && active)
        parts.push(w.rainLabel || this.tr("wx.raining"));
      else if (includeStatus && w.rainObservation === "off" && providerWet)
        parts.push(this.tr("wx.noRain"));
      if (active && w.rain.value !== null && w.rain.value >= 0)
        parts.push(amount(w.rain));
      if (w.todayRain.value > 0)
        parts.push(this.tr("wx.rainToday", { amount: amount(w.todayRain) }));
      return parts;
    }
    rainContext(w) {
      return this.rainContextParts(w).join(" · ");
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
        const hazard = ({
          lightning: "wx.storm",
          "lightning-rainy": "wx.storm",
          snowy: "wx.snow",
          "snowy-rainy": "wx.wintryMix",
          hail: "wx.hail",
        }[possible.condition] ?? "wx.rain") as TranslationKey;
        glyph =
          hazard === "wx.rain"
            ? "rain"
            : conditionOf(possible.condition, this.locale)[1];
        text.push(
          this.tr("wx.hazardLikely", {
            hazard: this.tr(hazard),
            time: this.time(new Date(possible.datetime)),
          }),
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
          this.tr(change === "fall" ? "wx.tempsFall" : "wx.tempsRise", {
            temperature:
              this.format(Number(last.temperature), 0) + (w.units || "°"),
            time: this.time(new Date(last.datetime)),
          }),
        );
      }
      return text.length ? { text: text.join(" "), glyph } : null;
    }
    dailySynopsis(w) {
      return w.futureDays
        .map(({ label, forecast }) => {
          const condition = conditionOf(
              forecast.condition,
              this.locale,
            )[0].toLocaleLowerCase(this.locale),
            high = numeric(forecast.temperature);
          const details = [
            condition,
            high === null
              ? ""
              : this.tr("wx.highValue", {
                  temperature: this.format(high, 0) + (w.units || "°"),
                }),
          ].filter(Boolean);
          return details.length ? label + ": " + details.join(", ") : "";
        })
        .filter(Boolean)
        .join("; ");
    }
    until(a) {
      return Number.isFinite(a.expiration)
        ? this.tr("wx.until", {
            time: this.time(
              new Date(a.expiration),
              this.dayKey(new Date(a.expiration)) !== this.dayKey(new Date()),
            ),
          })
        : "";
    }
    alertMarkup(w) {
      let result = "";
      if (w.alerts.length || w.unknownAlerts) {
        const a = w.alerts[0],
          count = w.alerts.length;
        const label =
          count > 1
            ? this.tr("wx.alertMany", {
                count: formatNumber(this.locale, count),
              })
            : this.tr("wx.alertOne");
        result += `<div class="weather-alert official ${a?.kind ?? ""}">${svg("warn")}<div><span class="eyebrow">${html(this.tr("wx.nws"))}</span><strong>${html(a?.title ?? this.tr("wx.nwsActive"))}</strong>${this.until(a ?? {}) ? `<small>${html(this.until(a))}</small>` : ""}</div>${this.action("alerts", html(label), "link alert-link")}</div>`;
      } else if (w.unavailableAlerts)
        result +=
          '<p class="micro weather-feed">' +
          html(this.tr("wx.nwsUnavailable")) +
          "</p>";
      if (w.lightning)
        result += `<div class="weather-alert observation">${svg("bolt")}<div><span class="eyebrow">${html(this.tr("wx.localObservation"))}</span><strong>${html(w.lightning.label)}</strong><small>${html(w.lightning.detail)}</small></div></div>`;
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
      this.syncAlertLink();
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
    forecastSuffix(w) {
      return w.units && w.temp.unit && w.units === w.temp.unit
        ? "°"
        : w.units || "°";
    }
    static cardSurface = true;
    card(w, dialog = false) {
      const wholeCard = !dialog && this.cfg.whole_card_action === true;
      const refs = [];
      const shortTemp = w.temp.value === null ? "" : this.format(w.temp.value);
      const high = numeric(w.daily?.temperature),
        low = numeric(w.daily?.templow),
        out = this.cachedOutlook() ?? this.outlook(w);
      if (this.hasDistinctApparentTemperature(w))
        refs.push(
          `<span>${html(this.tr("wx.feelsLike", { temperature: this.format(w.apparent.value) + (w.apparent.unit || "°") }))}</span>`,
        );
      if (w.wind.value !== null) {
        const calm = isCalmWind(w.wind.value, w.wind.unit),
          direction = calm ? "" : compassDirection(this.locale, w.direction);
        const amt = calm
          ? this.tr("wx.calm")
          : this.format(w.wind.value) + (w.wind.unit ? " " + w.wind.unit : "");
        refs.push(
          `<span aria-label="${html(calm ? this.tr("wx.windCalm") : this.tr(direction ? "wx.windFrom" : "wx.windValue", { amount: amt, direction }))}">${svg("wind")}${html(windText(amt, direction))}</span>`,
        );
      }
      if (w.freezing)
        refs.push("<span>" + html(this.tr("wx.freezingStation")) + "</span>");
      const rainContext = this.rainContext(w);
      if (rainContext)
        refs.push(
          `<span class="weather-rain-context" role="group" aria-label="${html(this.tr("wx.localRain"))}">${html(rainContext)}</span>`,
        );
      if (high !== null || low !== null) {
        const extrema = [
          high !== null
            ? this.tr("wx.highShort") +
              "\u00a0" +
              this.format(high, 0) +
              this.forecastSuffix(w)
            : "",
          low !== null
            ? this.tr("wx.lowShort") +
              "\u00a0" +
              this.format(low, 0) +
              this.forecastSuffix(w)
            : "",
        ].filter(Boolean);
        const aria = [
          high !== null
            ? this.tr("wx.highDegrees", {
                value:
                  this.format(high, 0) +
                  (w.units && w.units !== w.temp.unit ? " " + w.units : ""),
              })
            : "",
          low !== null
            ? this.tr("wx.lowDegrees", {
                value:
                  this.format(low, 0) +
                  (w.units && w.units !== w.temp.unit ? " " + w.units : ""),
              })
            : "",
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
      const title = this.cfg.title || this.tr("wx.currentWeather");
      const ready =
        shortTemp ||
        w.condition[0] ||
        high !== null ||
        low !== null ||
        refs.length;
      const ambient = dialog ? null : this.ambient(w);
      const leading = this.alertMarkup(w);
      const header = this.cardHeader({
        title: this.cfg.show_heading !== false || dialog ? title : null,
        kind: "eyebrow",
        action: dialog ? null : "weather",
        actionLabel: this.detailsPath
          ? this.tr("wx.openDashboard")
          : this.tr("wx.details"),
        popup: !this.detailsPath,
      });
      const content = `
        <div class="wx-glimpse-stage"><div class="wx-glimpse-main"><div class="wx-now"><div>${shortTemp ? `<div class="temp">${html(shortTemp)}<span>${html(w.temp.unit)}</span></div>` : ""}</div>
        </div>
        ${w.condition[0] ? `<div class="weather-condition">${html(w.condition[0])}</div>` : ""}
        </div>${ambient ? `<div class="wx-glimpse-art">${ambient.backdrop}</div>` : ""}</div>
        ${refs.length ? `<div class="weather-readings">${refs.join("")}</div>` : ""}
        ${synopsis ? `<aside class="wx-outlook">${out?.glyph ? svg(out.glyph) : ""}<div><span class="eyebrow">${html(this.tr("wx.outlook"))}</span><strong>${html(synopsis)}</strong></div></aside>` : ""}
        ${!ready && !w.alerts.length && !w.lightning ? '<p class="micro">' + html(this.tr("wx.noCurrent")) + "</p>" : ""}
      `;
      return dialog
        ? `<section class="card weather weather-in-dialog" aria-label="${html(title)}">${leading}${header}${content}</section>`
        : renderCardShell(
            {
              className: ambient
                ? "card weather weather-ambient"
                : "card weather",
              label: title,
              activation: wholeCard ? "card" : "button",
              header,
              leading,
              data: ambient ? { "data-ambient-key": ambient.key } : undefined,
            },
            content,
          );
    }
    details(key) {
      const w = this.weatherData();
      if (key === "alerts") {
        const kinds = [
          ["warning", this.tr("wx.warnings")],
          ["watch", this.tr("wx.watches")],
          ["advisory", this.tr("wx.advisories")],
          ["statement", this.tr("wx.otherAlerts")],
        ];
        const body = kinds
          .map(([type, label]) => {
            const rows = w.alerts.filter((a) => a.kind === type);
            return rows.length
              ? `<section class="wx-alert-list"><h3>${html(label)}</h3>${rows.map((a) => `<article><strong>${html(a.title)}</strong><small>${html(this.until(a))}</small>${a.headline ? `<p>${html(a.headline)}</p>` : ""}${a.description ? `<p>${html(a.description)}</p>` : ""}${a.instruction ? `<p>${html(a.instruction)}</p>` : ""}</article>`).join("")}</section>`
              : "";
          })
          .join("");
        return {
          title: this.tr("wx.nwsAlerts"),
          body:
            body || "<p>" + html(this.tr("wx.nwsDetailsUnavailable")) + "</p>",
        };
      }
      const hourly = w.hourly
        .map((h) => {
          const [name, glyph] = conditionOf(h.condition, this.locale),
            t = numeric(h.temperature),
            rain = numeric(h.precipitation_probability);
          return `<div><span>${html(this.time(new Date(h.datetime)))}</span>${svg(glyph)}<span>${html(name)}</span><strong>${t === null ? "" : html(this.format(t, 0) + (w.units || "°"))}</strong><span>${rain === null ? "" : html(this.tr("wx.precipShort", { value: this.format(rain, 0) }))}</span></div>`;
        })
        .join("");
      const extended = this.cachedOutlook(true);
      const detail =
        this.cfg.show_outlook !== false && extended
          ? `<aside class="wx-outlook wx-extended"><div><span class="eyebrow">${html(this.tr("wx.extended"))}</span><strong>${html(extended.text)}</strong></div></aside>`
          : "";
      return {
        title: this.tr("wx.details"),
        body:
          this.card(w, true) +
          detail +
          (hourly
            ? `<details class="wx-hourly"><summary>${html(this.tr("wx.hourlyForecast"))}</summary>${hourly}</details>`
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
      if (key === "weather" && this.cfg.show_details === false) return;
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
      this.dialog.addEventListener("close", () => {
        if (this.dialog.open) return;
        const session = this.alertLinkSession;
        this.alertLinkSession = undefined;
        if (
          session &&
          session.path === location.pathname &&
          location.hash === "#" + session.id &&
          this.isConnected
        ) {
          history.replaceState(
            history.state,
            "",
            location.pathname + location.search,
          );
          window.dispatchEvent(
            new CustomEvent("location-changed", { detail: { replace: true } }),
          );
        }
      });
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
      const showDetails = this.cfg.show_details !== false;
      const alertOnly = !showDetails && visibleAlert;
      return this.homeStatusPill(alertOnly ? "alerts" : "weather", {
        title: this.tr("wx.title"),
        subtitle: parts.join(" · "),
        glyph: svg(w.condition[1]),
        alert: badge,
        alertLabel: visibleAlert
          ? this.tr("wx.nwsAlert")
          : this.tr("wx.localLightning"),
        disabled: !showDetails && !alertOnly,
      });
    }
  };
}
