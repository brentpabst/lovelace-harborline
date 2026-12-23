import { weatherEditorForm } from "./current-weather.mjs";
import {
  choice,
  device,
  entity,
  flag,
  form,
  normalizedEditor,
  section,
  text,
} from "../ui/editor-schema.mjs";
import {
  recorderHistoryGroups,
  recorderHistoryPath,
} from "../recorder-history.mjs";
import { choiceButton, renderCardShell } from "../ui/chrome.mjs";
import { isCalmWind, weatherNumber as n } from "../weather-reading.mjs";
import {
  describeDeviceRoles,
  resolveDeviceRoles,
} from "../device-entities.mjs";
import {
  stationBindings,
  stationEditorOptions,
  currentWeatherRoleKeys,
  allWeatherSensorRoles,
  allWeatherStatusRoles,
  weatherSensorRoles,
  type WeatherSensorRole,
  type WeatherStatusRole,
} from "./weather-device-roles.mjs";
type Point = [timestamp: number, value: number | null];
type HistoryRecord = {
  all: Record<string, Point[]>;
  rawById?: Record<string, Point[]>;
  start: number;
  end: number;
  error: boolean;
};
type StationDependencies = {
  Base: new () => any;
  Weather: (new () => any) & { extraStylesheets?: string[] };
  html: (value: unknown) => string;
  localDate: (
    date: Date,
    timeZone: string,
    options: Intl.DateTimeFormatOptions,
    locale?: string,
  ) => string;
  entityId: (value: unknown, domain?: string) => boolean;
  syncSectionStyles: (card: any) => void;
  clearSectionStyles: (card: any) => void;
};
// Independently reusable cards for a Home Assistant Sections weather view.
export type StationCardTag =
  | "harborline-ui-station-heading"
  | "harborline-ui-station-local"
  | "harborline-ui-station-rain"
  | "harborline-ui-station-history"
  | "harborline-ui-station-camera"
  | "harborline-ui-station-forecast"
  | "harborline-weather-trend";

export function registerStationCards(
  {
    Base,
    Weather,
    html,
    localDate,
    entityId,
    syncSectionStyles,
    clearSectionStyles,
  }: StationDependencies,
  only?: StationCardTag,
) {
  const words = (input) =>
    typeof input === "string" && !["unavailable", "unknown"].includes(input)
      ? input.replace(/_/g, " ")
      : "";
  const titles = {
    "clear-night": "Clear",
    sunny: "Sunny",
    partlycloudy: "Partly cloudy",
    cloudy: "Cloudy",
    rainy: "Rain",
    pouring: "Heavy rain",
    lightning: "Thunderstorms",
    "lightning-rainy": "Thunderstorms",
    snowy: "Snow",
    "snowy-rainy": "Wintry mix",
    hail: "Hail",
    fog: "Fog",
    windy: "Windy",
    "windy-variant": "Windy and cloudy",
    exceptional: "Unusual weather",
  };
  const glyphs = {
    "clear-night": "weather-night",
    sunny: "weather-sunny",
    partlycloudy: "weather-partly-cloudy",
    cloudy: "weather-cloudy",
    rainy: "weather-rainy",
    pouring: "weather-pouring",
    lightning: "weather-lightning",
    "lightning-rainy": "weather-lightning-rainy",
    snowy: "weather-snowy",
    "snowy-rainy": "weather-snowy-rainy",
    hail: "weather-hail",
    fog: "weather-fog",
    windy: "weather-windy",
    "windy-variant": "weather-windy-variant",
    exceptional: "weather-cloudy-alert",
  };
  const lineIcons = {
    "water-outline":
      '<path d="M12 2c3 4 7 8 7 13a7 7 0 0 1-14 0c0-5 4-9 7-13Z"/>',
    "water-percent":
      '<path d="M12 2c3 4 7 8 7 13a7 7 0 0 1-14 0c0-5 4-9 7-13Z"/>',
    gauge:
      '<path d="M3 17a9 9 0 1 1 18 0m-9 0 5-6m-8-1 .4 1m-3 3 1 .2m9-4 .3 1m2.5 3 1-.2"/><circle cx="12" cy="17" r="1.1"/>',
    "white-balance-sunny":
      '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/>',
    "lightbulb-outline": '<path d="M9 18v-2a6 6 0 1 1 6 0v2m-6 0h6m-5 3h4"/>',
    "solar-panel":
      '<path d="M6 4h12l3 12H3L6 4zm-1 6h14M12 4v12m0 0v4m-4 0h8"/>',
    "lightning-bolt-outline": '<path d="M13 2 5 14h6l-1 8 9-12h-6l1-8z"/>',
    "weather-sunset-up":
      '<path d="M12 9V2m-3 3 3-3 3 3M2 18h20M7 18a5 5 0 0 1 10 0m-12-6 2 2m10 0 2-2M6 22h12"/>',
    "weather-sunset-down":
      '<path d="M12 2v7m-3-3 3 3 3-3M2 18h20M7 18a5 5 0 0 1 10 0m-12-6 2 2m10 0 2-2M6 22h12"/>',
    "weather-cloudy":
      '<path d="M7 18h11a4 4 0 0 0 .5-8A6.5 6.5 0 0 0 6 9a4.6 4.6 0 0 0 1 9Z"/>',
    "weather-night": '<path d="M20 15A8 8 0 0 1 9 4a8.5 8.5 0 1 0 11 11Z"/>',
    "weather-night-partly-cloudy":
      '<path d="M18 10a5 5 0 0 1-4-6 5 5 0 0 0-2.5 6M6 19h12a3.5 3.5 0 0 0 .2-7A6 6 0 0 0 6 11a4 4 0 0 0 0 8Z"/>',
    "weather-partly-cloudy":
      '<path d="M17 10a3.5 3.5 0 1 0-5-4m4-4V1m4 3 2-1m0 6h1M6 19h12a3.5 3.5 0 0 0 .2-7A6 6 0 0 0 6 11a4 4 0 0 0 0 8Z"/>',
    "weather-rainy":
      '<path d="M6 15h12a3.5 3.5 0 0 0 .2-7A6 6 0 0 0 6 7a4 4 0 0 0 0 8Zm3 3-1 3m5-3-1 3m5-3-1 3"/>',
  };
  lineIcons["weather-sunny"] = lineIcons["white-balance-sunny"];
  const mdi = (name) =>
    Object.hasOwn(lineIcons, name)
      ? '<svg width="18" height="18" class="wx-line-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' +
        lineIcons[name] +
        "</svg>"
      : '<ha-icon aria-hidden="true" icon="mdi:' + name + '"></ha-icon>';
  const weatherIcon = (condition, night = false) =>
    mdi(
      condition === "partlycloudy" && night
        ? "weather-night-partly-cloudy"
        : (glyphs[condition] ?? "weather-cloudy"),
    );
  const series = {
    thermals: [
      "Temperature & dew point",
      [
        ["temperature", "Temperature"],
        ["dew_point", "Dew point"],
      ],
    ],
    pressure: ["Pressure", [["sea_level_pressure", "Sea-level pressure"]]],
    wind: [
      "Wind & gusts",
      [
        ["wind_speed", "Wind"],
        ["wind_gust", "Gusts"],
      ],
    ],
    rain: ["Rain", [["precipitation_rate", "Rain rate"]]],
    light: ["Light", [["illuminance", "Illuminance"]]],
  };
  const horizons = [6, 24, 168];
  const historyByClient = new WeakMap<
    object,
    Map<string, { until: number; request: Promise<HistoryRecord> }>
  >();
  async function observedHistory(
    hass: {
      connection?: object;
      callApi(method: string, path: string): Promise<unknown>;
    },
    ids: string[],
    hours: number,
  ): Promise<HistoryRecord> {
    const client = hass.connection ?? hass;
    let histCache = historyByClient.get(client);
    if (!histCache) {
      histCache = new Map();
      historyByClient.set(client, histCache);
    }
    const key = hours + "|" + ids.join(","),
      cached = histCache.get(key);
    if (cached?.until > Date.now()) return cached.request;
    const end = Date.now(),
      start = end - hours * 3600000;
    const path = recorderHistoryPath(start, ids, {
      end,
      minimalResponse: "",
      noAttributes: "",
      encodeStart: true,
    });
    const request = Promise.resolve()
      .then(() => hass.callApi("GET", path))
      .then((rows) => {
        const all: Record<string, Point[]> = {},
          rawById: Record<string, Point[]> = {};
        for (const group of recorderHistoryGroups(rows)) {
          const id = group?.[0]?.entity_id;
          if (!ids.includes(id)) continue;
          const stride = Math.max(1, Math.ceil(group.length / 400)),
            points = [],
            raw = [];
          for (let i = 0; i < group.length; i++) {
            const r = group[i],
              t = Date.parse(r.last_updated || r.last_changed),
              value = n(r.state);
            if (Number.isFinite(t) && t <= end) {
              const p: Point = [Math.max(start, t), value];
              raw.push(p);
              if (i % stride === 0 || i === group.length - 1 || value === null)
                points.push(p);
            }
          }
          all[id] = points;
          rawById[id] = raw;
        }
        return { all, rawById, start, end, error: false };
      })
      .catch(() => {
        if (histCache.get(key)?.request === request) histCache.delete(key);
        return { all: {}, start, end, error: true };
      });
    histCache.set(key, { until: Date.now() + 300000, request });
    const oldest = histCache.keys().next().value;
    if (histCache.size > 45 && oldest !== undefined) histCache.delete(oldest);
    return request;
  }
  function linePaths(
    rows: Point[],
    x: (value: number) => number,
    y: (value: number) => number,
  ) {
    const data = rows ?? [];
    let end = null,
      d = "";
    for (const [t, v] of data) {
      if (v === null) {
        end = null;
        continue;
      }
      d +=
        (end === null ? "M" : "L") +
        x(t).toFixed(1) +
        "," +
        y(v).toFixed(1) +
        " ";
      end = v;
    }
    return d.trim();
  }
  const cursorGuide =
    '<p class="wx-cursor-note">Hover or tap the chart for readings. Arrow keys work too.</p>';
  const cursorMarkup =
    '<g class="wx-cursor" aria-hidden="true" hidden><line x1="0" y1="0" x2="0" y2="100%"/></g>';
  const tooltip =
    '<p class="wx-cursor-readout" id="wx-point-reading" role="tooltip" hidden></p>';
  const plotAttrs = ' data-wx-cursor tabindex="0"';
  function historyValue(data: Point[], t: number) {
    if (!data?.length) return null;
    let a = 0,
      b = data.length - 1,
      prior = -1;
    while (a <= b) {
      const i = (a + b) >> 1;
      if (data[i][0] <= t) {
        prior = i;
        a = i + 1;
      } else b = i - 1;
    }
    return prior < 0 ? null : data[prior][1];
  }
  function graph(record, rows, format, rangeLabel) {
    const values = rows.flatMap(([id]) =>
      (record?.all?.[id] ?? []).map((p) => p[1]).filter((v) => v !== null),
    );
    if (!record) return '<p class="wx-empty">Loading station history…</p>';
    if (record.error)
      return '<p class="wx-empty">Station history is unavailable. Check Recorder and dashboard access.</p>';
    if (!values.length)
      return '<p class="wx-empty">No recorded readings in this time range.</p>';
    const low = Math.min(...values),
      high = Math.max(...values),
      margin = (high - low) * 0.09 || Math.max(0.02, Math.abs(high) * 0.02);
    const floor = low - margin,
      ceil = high + margin;
    const x = (t) =>
      Math.max(
        0,
        Math.min(
          1000,
          ((t - record.start) / (record.end - record.start)) * 1000,
        ),
      );
    const y = (v) => 130 - ((v - floor) / (ceil - floor)) * 122;
    const grid = [8, 38, 69, 100, 130]
      .map((v) => '<path d="M0 ' + v + 'H1000"/>')
      .join("");
    const lines = rows
      .map(([id], i) => {
        const pp = record?.all?.[id] ?? [];
        const d = linePaths(pp, x, y);
        if (!d) return "";
        const valid = pp.filter((p) => p[1] !== null),
          dot =
            valid.length === 1
              ? '<circle cx="' +
                x(valid[0][0]).toFixed(1) +
                '" cy="' +
                y(valid[0][1]).toFixed(1) +
                '" r="4"/>'
              : "";
        return (
          '<g class="wx-series wx-series-' +
          i +
          '"><path d="' +
          d +
          '"/>' +
          dot +
          "</g>"
        );
      })
      .join("");
    const units = rows[0]?.[2] ?? "",
      digitRange = ceil - floor < 1 ? 2 : ceil - floor < 10 ? 1 : 0;
    const t = Array.from(
      { length: 5 },
      (_, i) => record.start + ((record.end - record.start) * i) / 4,
    );
    return (
      '<div class="wx-plot"><div class="wx-axis-y" aria-hidden="true">' +
      [ceil, (floor + ceil) / 2, floor]
        .map((v) => "<span>" + html(format(v, digitRange) + units) + "</span>")
        .join("") +
      '</div><div class="wx-traces">' +
      '<svg width="100%" height="138" viewBox="0 0 1000 138" preserveAspectRatio="none" role="img"' +
      plotAttrs +
      ' aria-label="' +
      html(rangeLabel) +
      '"><g class="wx-plot-grid">' +
      grid +
      "</g>" +
      lines +
      cursorMarkup +
      "</svg>" +
      tooltip +
      '<div class="wx-axis-x" aria-hidden="true">' +
      t.map((time) => "<span>" + html(format(time, -1)) + "</span>").join("") +
      "</div></div></div>"
    );
  }
  const cardCSS = "styles/cards/weather-station-tooltip-colors.css";
  const decorate = (label, value, mark = "") =>
    '<div class="wx-reading">' +
    (mark ? mdi(mark) : "") +
    "<span>" +
    html(label) +
    "</span><strong>" +
    html(value) +
    "</strong></div>";
  const shell = (card, title, sub, inside, cls = "") =>
    renderCardShell(
      {
        className: "card wx-panel " + cls,
        label: title,
        header: card.cardHeader({ title, subtitle: sub }),
      },
      inside,
    );
  const station = (card, key: WeatherSensorRole) =>
    stationBindings(card.hass, card.cfg).sensors[key] ?? null;
  const binary = (card, key: WeatherStatusRole) =>
    card.state(stationBindings(card.hass, card.cfg).status[key]);
  const value = (card, key) => {
    const bindings = stationBindings(card.hass, card.cfg);
    if (
      ["unavailable", "ambiguous", "invalid-override"].includes(
        bindings.dataAvailability.status,
      ) ||
      (bindings.status.data_available &&
        card.state(bindings.status.data_available) !== "on")
    )
      return undefined;
    return card.entity(station(card, key));
  };
  const number = (card, key) => n(value(card, key)?.state);
  function measure(card, key, d = 1, { short = false } = {}) {
    const v = value(card, key),
      val = n(v?.state),
      u = v?.attributes?.unit_of_measurement ?? "";
    return val === null
      ? "—"
      : new Intl.NumberFormat(card.locale, {
          maximumFractionDigits: d,
          minimumFractionDigits: d,
        }).format(val) +
          (u
            ? (short || ["°", "°C", "°F", "%"].includes(u) ? "" : " ") + u
            : "");
  }
  const windIsCalm = (card, key) =>
    isCalmWind(
      number(card, key),
      value(card, key)?.attributes?.unit_of_measurement,
    );
  const windMeasure = (card, key) =>
    windIsCalm(card, key) ? "Calm" : measure(card, key);
  const period = (card, date) =>
    localDate(
      date,
      card.timezone,
      { hour: "numeric", minute: "2-digit" },
      card.locale,
    );
  const safeForecastTime = (val) =>
    typeof val === "string" ? Date.parse(val) : NaN;
  const solar = (card) => {
    const attrs = card.entity(card.cfg.sun_entity ?? "sun.sun")?.attributes;
    return [
      ["next_rising", "Sunrise", "weather-sunset-up"],
      ["next_setting", "Sunset", "weather-sunset-down"],
    ]
      .map(([key, label, g]) => {
        const t = safeForecastTime(attrs?.[key]);
        return Number.isFinite(t)
          ? '<span title="' +
              label +
              '">' +
              mdi(g) +
              " " +
              html(period(card, new Date(t))) +
              "</span>"
          : "";
      })
      .join("");
  };
  const stationFields = (
    readings: readonly WeatherSensorRole[] = allWeatherSensorRoles,
    statuses: readonly WeatherStatusRole[] = allWeatherStatusRoles,
    sun = false,
  ) => {
    const classes = [
      ...new Set(
        readings.flatMap(
          (role) => weatherSensorRoles[role].deviceClasses ?? [],
        ),
      ),
    ];
    return [
      device("station_device", [
        {
          domain: "sensor",
          ...(classes.length ? { device_class: classes } : {}),
        },
      ]),
      text("title"),
      section(
        "station_advanced",
        "Advanced station assignments",
        [
          entity("station_entity", ["sensor"]),
          ...(statuses.length
            ? [device("station_status_device", [{ domain: "binary_sensor" }])]
            : []),
        ],
        true,
      ),
      ...(readings.length
        ? [
            section(
              "entities",
              "Override station readings",
              readings.map((name) => entity(name, ["sensor"])),
            ),
          ]
        : []),
      ...(statuses.length
        ? [
            section(
              "binary_entities",
              "Override station status",
              statuses.map((name) => entity(name, ["binary_sensor"])),
            ),
          ]
        : []),
      ...(sun ? [entity("sun_entity", ["sun"])] : []),
    ];
  };
  const stationForm = (schema) =>
    form(schema, {
      station_device: "Weather station device",
      station_status_device: "Separate station status device (optional)",
      station_entity: "Legacy station anchor (optional)",
    });
  const windRoles = [
    "wind_speed",
    "wind_gust",
    "wind_lull",
    "wind_direction",
    "wind_cardinal",
  ] as const;
  const skyRoles = [
    "uv_index",
    "solar_radiation",
    "illuminance",
    "cloud_base",
    "visibility",
  ] as const;
  const rainRoles = [
    "precipitation_today",
    "precipitation_yesterday",
    "precipitation_rate",
    "lightning_strikes_last_hour",
    "lightning_strikes_last_3_hours",
    "distance_last_lightning_strike",
    "time_of_last_lightning_strike",
  ] as const;
  const historyRoles = [
    ...new Set(
      Object.values(series).flatMap(([, readings]) =>
        (readings as string[][]).map(([role]) => role),
      ),
    ),
  ] as WeatherSensorRole[];

  class StationCard extends Base {
    static getConfigForm(_config = {}) {
      return stationForm(stationFields());
    }
    static getDeviceEditorOptions(_config = {}) {
      return stationEditorOptions(allWeatherSensorRoles, allWeatherStatusRoles);
    }

    static getConfigElement() {
      return normalizedEditor((config) => this.getConfigForm(config), [], {
        forConfig: (config) => this.getDeviceEditorOptions(config),
      });
    }

    static stylesheet = cardCSS;
    static getStubConfig() {
      return {};
    }
    getGridOptions() {
      return { columns: "full", rows: "auto", min_rows: 1 };
    }
  }
  class CursorStation extends StationCard {
    constructor() {
      super();
      this.content.addEventListener("pointermove", (e) => {
        if (e.pointerType !== "touch") this.findPoint(e);
      });
      this.content.addEventListener("pointerdown", (e) => this.findPoint(e));
      this.content.addEventListener("pointerout", (e) => {
        if (e.pointerType === "touch") return;
        const svg = e.target.closest?.("[data-wx-cursor]");
        if (svg && !svg.contains(e.relatedTarget)) this.resetCursor(svg);
      });
      this.content.addEventListener("focusout", (e) => {
        const svg = e.target.closest?.("[data-wx-cursor]");
        if (svg) this.resetCursor(svg);
      });
      this.content.addEventListener("focusin", (e) => {
        const svg = e.target.closest?.("[data-wx-cursor]");
        if (svg && svg.matches(":focus-visible"))
          this.showPoint(svg, this.cursorFraction ?? 0.5);
      });
      this.content.addEventListener("keydown", (e) => {
        const svg = e.target.closest?.("[data-wx-cursor]");
        if (!svg) return;
        const cur = this.cursorFraction ?? 0.5,
          step = e.shiftKey ? 0.1 : 0.025;
        const next = {
          ArrowRight: cur + step,
          ArrowLeft: cur - step,
          Home: 0,
          End: 1,
        }[e.key];
        if (e.key === "Escape") {
          this.resetCursor(svg);
          return;
        }
        if (next === undefined) return;
        e.preventDefault();
        this.showPoint(svg, next);
      });
    }
    findPoint(e) {
      const svg = e.target.closest?.("[data-wx-cursor]");
      if (!svg) return;
      const r = svg.getBoundingClientRect();
      if (r.width) this.showPoint(svg, (e.clientX - r.left) / r.width);
    }
    resetCursor(svg) {
      svg.querySelector(".wx-cursor")?.setAttribute("hidden", "");
      const msg = this.content.querySelector(".wx-cursor-readout");
      if (msg) msg.hidden = true;
      svg.removeAttribute("aria-describedby");
    }
    showPoint(svg, fraction) {
      const { record, keys } = this.chartData();
      if (!record || !keys?.length) return;
      const f = Math.min(1, Math.max(0, fraction));
      this.cursorFraction = f;
      const t = record.start + f * (record.end - record.start);
      const group = svg.querySelector(".wx-cursor"),
        line = group?.firstElementChild;
      if (!line) return;
      const x = (svg.viewBox?.baseVal?.width ?? 1000) * f;
      line.setAttribute("x1", x);
      line.setAttribute("x2", x);
      group.removeAttribute("hidden");
      const msg = this.content.querySelector(".wx-cursor-readout");
      const when = localDate(
        new Date(t),
        this.timezone,
        { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" },
        this.locale,
      );
      const values = keys.map(([id, label, units]) => {
        const value = historyValue(record.rawById?.[id] ?? record.all?.[id], t);
        const rendered =
          value === null
            ? "—"
            : new Intl.NumberFormat(this.locale, {
                maximumFractionDigits:
                  units === "inHg" || units === "in/h" ? 2 : 1,
              }).format(value);
        const isWindReading =
          label === "Wind" || label === "Wind speed" || label === "Gusts";
        return {
          label,
          reading:
            isWindReading && isCalmWind(value, units)
              ? "Calm"
              : rendered +
                (value !== null && units
                  ? (units.startsWith("°") ? "" : " ") + units
                  : ""),
        };
      });
      if (msg) {
        msg.dataset.position = (f * 100).toFixed(1) + "%";
        msg.dataset.side = f < 0.5 ? "start" : "end";
        const time = document.createElement("time");
        time.dateTime = new Date(t).toISOString();
        time.textContent = when;
        const rows = values.map(({ label, reading }, i) => {
          const row = document.createElement("span");
          row.className = "wx-tooltip-row";
          row.dataset.series = String(i);
          const name = document.createElement("span");
          name.className = "wx-tooltip-label";
          name.textContent = label + ":";
          const val = document.createElement("strong");
          val.textContent = reading;
          row.append(name, val);
          return row;
        });
        msg.replaceChildren(time, ...rows);
        msg.hidden = false;
        svg.setAttribute("aria-describedby", msg.id);
      }
      if (svg.matches(":focus-visible"))
        svg.setAttribute(
          "aria-label",
          when +
            "; " +
            values.map((x) => x.label + ": " + x.reading).join("; "),
        );
    }
    chartReadout() {
      return cursorGuide;
    }
  }
  class StationHeader extends StationCard {
    static extraStylesheets = ["styles/cards/page-heading-type.css"];

    static getConfigForm() {
      return stationForm([
        ...stationFields(["battery", "voltage"], ["data_available"]),
        text("eyebrow"),
        text("location"),
        flag("show_voltage"),
      ]);
    }
    static getDeviceEditorOptions() {
      return stationEditorOptions(["battery", "voltage"], ["data_available"]);
    }

    connectedCallback() {
      super.connectedCallback();
      syncSectionStyles(this);
    }
    disconnectedCallback() {
      clearSectionStyles(this);
    }
    setConfig(config) {
      super.setConfig(config);
      syncSectionStyles(this);
    }
    render() {
      const on = binary(this, "data_available"),
        battery = number(this, "battery");
      return (
        '<header class="wx-page-title" data-harborline-page-heading><div>' +
        (this.cfg.eyebrow
          ? '<p class="eyebrow">' + html(this.cfg.eyebrow) + "</p>"
          : "") +
        "<h1>" +
        html(this.cfg.title ?? "Weather") +
        "</h1>" +
        (this.cfg.location
          ? '<span class="wx-location">' +
            mdi("map-marker-outline") +
            html(this.cfg.location) +
            "</span>"
          : "") +
        "</div><aside>" +
        (on
          ? '<span class="wx-station-status ' +
            (on === "on" ? "good" : "warn") +
            '"><i></i>' +
            html(
              on === "on"
                ? "Station online"
                : on === "off"
                  ? "Station offline"
                  : "Station status unavailable",
            ) +
            "</span>"
          : "") +
        (battery === null
          ? ""
          : "<span>" +
            mdi("battery") +
            html(
              this.cfg.show_voltage === true
                ? measure(this, "battery", 0) +
                    " battery · " +
                    measure(this, "voltage", 2)
                : measure(this, "battery", 0) + " battery",
            ) +
            "</span>") +
        "</aside></header>"
      );
    }
  }
  const compass = (bearing) => {
    const tick = Array.from(
      { length: 32 },
      (_, i) =>
        '<path d="M57 18v' +
        (i % 4 === 0 ? "6" : "3") +
        '" transform="rotate(' +
        i * 11.25 +
        ' 57 57)"/>',
    ).join("");
    return (
      '<svg width="114" height="114" class="wx-compass" viewBox="0 0 114 114" aria-hidden="true"><circle cx="57" cy="57" r="41"/><g>' +
      tick +
      '</g><text x="57" y="12">N</text><text x="57" y="110">S</text><text x="7" y="61">W</text><text x="107" y="61">E</text>' +
      (bearing === null
        ? ""
        : '<path class="wx-needle" d="M57 24 64 63 57 58 50 63Z" transform="rotate(' +
          bearing +
          ' 57 57)"/><circle class="wx-compasshub" cx="57" cy="57" r="3"/>') +
      "</svg>"
    );
  };
  class MiniTrend extends CursorStation {
    get profile() {
      return this.cfg?.presentation === "sky"
        ? { miniEntity: "illuminance" as const, miniHours: 24 }
        : { miniEntity: "wind_speed" as const, miniHours: 6 };
    }
    setConfig(c) {
      if (c?.presentation !== this.cfg?.presentation) {
        clearTimeout(this.miniTimer);
        this.miniKey = "";
        this.mini = null;
      }
      super.setConfig(c);
      void this.refreshMini();
    }
    connectedCallback() {
      super.connectedCallback();
      void this.refreshMini();
    }
    disconnectedCallback() {
      clearTimeout(this.miniTimer);
      this.miniTimer = null;
      this.miniKey = "";
    }
    set hass(h) {
      super.hass = h;
      void this.refreshMini();
    }
    get hass() {
      return super.hass;
    }
    async refreshMini() {
      const c = this.profile,
        id = station(this, c.miniEntity),
        hours = c.miniHours;
      const g = c.miniEntity === "wind_speed" && station(this, "wind_gust");
      const key = id ? [id, g || "", hours].join("|") : "";
      if (!this.isConnected || !id || !this.hass?.callApi) {
        this.miniKey = "";
        this.mini = null;
        this.gust = null;
        clearTimeout(this.miniTimer);
        return;
      }
      if (this.miniKey === key) return;
      clearTimeout(this.miniTimer);
      this.miniKey = key;
      this.mini = null;
      this.gust = null;
      const [record, gust] = await Promise.all([
        observedHistory(this.hass, [id], hours),
        g && observedHistory(this.hass, [g], 25),
      ]);
      if (this.miniKey !== key || !this.isConnected) return;
      this.mini = record;
      this.gust = gust;
      this.update();
      this.miniTimer = setTimeout(
        () => {
          this.miniKey = "";
          void this.refreshMini();
        },
        record.error ? 60000 : 300000,
      );
    }
    chartData() {
      const key = this.profile.miniEntity;
      return {
        record: this.mini,
        keys: [
          [
            station(this, key),
            key === "wind_speed" ? "Wind speed" : "Illuminance",
            value(this, key)?.attributes?.unit_of_measurement ?? "",
          ],
        ],
      };
    }
    miniPlot(label) {
      const c = this.profile,
        r = this.mini,
        points = r?.all?.[station(this, c.miniEntity)] ?? [];
      const values = points.map((v) => v[1]).filter((v) => v !== null);
      if (!r || values.length < 2) return "";
      const min = 0,
        max = Math.max(1, ...values) * 1.08;
      const x = (t) =>
        Math.max(0, Math.min(240, ((t - r.start) / (r.end - r.start)) * 240));
      const y = (v) => 37 - ((v - min) / (max - min)) * 33;
      const d = linePaths(points, x, y);
      return (
        '<div class="wx-mini"><svg width="100%" height="40" viewBox="0 0 240 40" preserveAspectRatio="none" role="img"' +
        plotAttrs +
        ' aria-label="' +
        html(label) +
        '"><path class="wx-mini-grid" d="M0 12H240 M0 24H240 M0 37H240"/><path class="wx-mini-line" d="' +
        d +
        '"/>' +
        cursorMarkup +
        "</svg>" +
        tooltip +
        "<div><span>" +
        c.miniHours +
        "h ago</span><span>Now</span></div></div>"
      );
    }
  }
  function renderWindStation() {
    const calm = windIsCalm(this, "wind_speed");
    const b = calm ? null : number(this, "wind_direction"),
      dir = calm
        ? ""
        : words(value(this, "wind_cardinal")?.state).toUpperCase();
    const e = value(this, "wind_gust"),
      rows = this.gust?.rawById?.[e?.entity_id],
      f = new Intl.DateTimeFormat("sv-SE", {
        timeZone: this.timezone,
        dateStyle: "short",
      }),
      day = f.format(Date.now());
    let peak = -1;
    if (rows)
      for (const [t, v] of [...rows, [Date.parse(e.last_updated), n(e.state)]])
        if (v !== null && Number.isFinite(t) && f.format(t) === day)
          peak = Math.max(peak, v);
    const peakText =
      peak < 0
        ? "—"
        : isCalmWind(peak, e?.attributes?.unit_of_measurement)
          ? "Calm"
          : new Intl.NumberFormat(this.locale, {
              maximumFractionDigits: 1,
            }).format(peak) +
            " " +
            (e?.attributes?.unit_of_measurement ?? "");
    return shell(
      this,
      "Wind",
      "",
      '<div class="wx-wind"><div class="wx-wind-indicator">' +
        compass(b) +
        '<p class="wx-wind-dir"' +
        (calm ? ' aria-hidden="true">' : ">") +
        (calm
          ? ""
          : b === null
            ? "Direction unavailable"
            : html(Math.round(b) + "°" + (dir ? " · From " + dir : ""))) +
        "</p></div><div>" +
        '<strong class="wx-mid">' +
        html(windMeasure(this, "wind_speed")) +
        "</strong>" +
        '<div class="wx-metrics">' +
        decorate("Lull", windMeasure(this, "wind_lull")) +
        decorate("Gust", windMeasure(this, "wind_gust")) +
        decorate("Max Gust", peakText) +
        "</div>" +
        this.miniPlot("Wind speed over 6 hours") +
        "</div></div>",
    );
  }
  const rainBar = (value, max) =>
    value === null
      ? ""
      : '<svg width="100" height="6" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true"><rect class="wx-rain-track" width="100" height="6" rx="2"/><rect class="wx-rain-fill" width="' +
        Math.max(0, Math.min(100, (value / max) * 100)).toFixed(2) +
        '" height="6" rx="2"/></svg>';
  class RainStation extends StationCard {
    static getConfigForm() {
      return stationForm(
        stationFields(rainRoles, ["data_available", "is_raining"]),
      );
    }
    static getDeviceEditorOptions() {
      return stationEditorOptions(rainRoles, ["data_available", "is_raining"]);
    }
    render() {
      const a = number(this, "precipitation_today"),
        b = number(this, "precipitation_yesterday"),
        max = Math.max(0.01, a ?? 0, b ?? 0);
      const active = binary(this, "is_raining"),
        rate = number(this, "precipitation_rate");
      const strikes = number(this, "lightning_strikes_last_3_hours"),
        one = number(this, "lightning_strikes_last_hour");
      const lt = safeForecastTime(
        value(this, "time_of_last_lightning_strike")?.state,
      );
      const label = Number.isFinite(lt)
        ? localDate(
            new Date(lt),
            this.timezone,
            {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            },
            this.locale,
          )
        : "";
      const distance = measure(this, "distance_last_lightning_strike");
      const first =
        (active === "on"
          ? "Raining"
          : active === "off"
            ? "Dry at station"
            : "Rain status unavailable") +
        (rate === null
          ? ""
          : " · " +
            measure(
              this,
              "precipitation_rate",
              rate > 0 && rate < 0.01 ? 3 : 2,
            ));
      const history = label
        ? "Last detected " + label + (distance === "—" ? "" : " · " + distance)
        : "No last-strike reading available";
      return shell(
        this,
        "Rain & lightning",
        "",
        '<div class="wx-rain-pair"><div><strong>' +
          html(measure(this, "precipitation_today", 2)) +
          "</strong><small>Today</small></div><div><strong>" +
          html(measure(this, "precipitation_yesterday", 2)) +
          '</strong><small>Yesterday</small></div><p class="wx-chip">' +
          html(first) +
          "</p></div>" +
          '<div class="wx-rain-comparison">' +
          [
            ["Today", a, "precipitation_today"],
            ["Yesterday", b, "precipitation_yesterday"],
          ]
            .map(
              ([k, v, key]) =>
                "<div><span>" +
                k +
                "</span>" +
                rainBar(v, max) +
                "<strong>" +
                html(measure(this, key, 2)) +
                "</strong></div>",
            )
            .join("") +
          "</div>" +
          '<div class="wx-strikes">' +
          mdi("lightning-bolt-outline") +
          "<div><strong>" +
          html(
            strikes === null
              ? "Strike count unavailable"
              : strikes +
                  " strikes in 3h" +
                  (one === null ? "" : " · " + one + " in 1h"),
          ) +
          "</strong><small>" +
          html(history) +
          "</small></div></div>",
      );
    }
  }
  function renderSkyStation() {
    return shell(
      this,
      "Sky & sunlight",
      "",
      '<div class="wx-sky-grid">' +
        decorate(
          "UV index",
          measure(this, "uv_index", 1).replace(" UV index", ""),
          "white-balance-sunny",
        ) +
        decorate("Solar", measure(this, "solar_radiation", 0), "solar-panel") +
        decorate(
          "Light",
          measure(this, "illuminance", 0),
          "lightbulb-outline",
        ) +
        '</div><div class="wx-more-sky">' +
        decorate("Cloud base", measure(this, "cloud_base", 0)) +
        decorate("Visibility", measure(this, "visibility", 1)) +
        "</div>" +
        this.miniPlot("Illuminance over 24 hours") +
        '<div class="wx-solar">' +
        solar(this) +
        "</div>",
    );
  }
  class StationTrend extends MiniTrend {
    static getStubConfig() {
      return { presentation: "wind" };
    }
    static getConfigForm(config: { presentation?: string } = {}) {
      const sky = config.presentation === "sky";
      return stationForm([
        choice(
          "presentation",
          [
            { value: "wind", label: "Wind" },
            { value: "sky", label: "Sky and sunlight" },
          ],
          true,
        ),
        ...stationFields(sky ? skyRoles : windRoles, ["data_available"], sky),
      ]);
    }
    static getDeviceEditorOptions(config: { presentation?: string } = {}) {
      return stationEditorOptions(
        config.presentation === "sky" ? skyRoles : windRoles,
        ["data_available"],
      );
    }

    setConfig(c) {
      if (!["wind", "sky"].includes(c?.presentation))
        throw Error("Select wind or sky for the station trend.");
      super.setConfig(c);
    }
    render() {
      return this.cfg?.presentation === "sky"
        ? renderSkyStation.call(this)
        : renderWindStation.call(this);
    }
  }
  class CameraStation extends StationCard {
    static getConfigForm() {
      return form(
        [
          device("device", [{ domain: "camera" }]),
          text("title"),
          section(
            "advanced",
            "Advanced camera assignment",
            [entity("entity", ["camera"])],
            true,
          ),
        ],
        { device: "Camera device", entity: "Override camera entity" },
      );
    }
    static getDeviceEditorOptions() {
      return {
        describe: (config, hass) =>
          config.device
            ? describeDeviceRoles(hass, {
                device: config.device,
                roles: { camera: { domains: ["camera"] } },
                overrides: { camera: config.entity },
              })
            : [],
      };
    }

    constructor() {
      super();
      this.mountVersion = 0;
    }
    cameraEntity() {
      return (
        resolveDeviceRoles(this.hass, {
          device: this.cfg?.device,
          roles: { camera: { domains: ["camera"] } },
          overrides: { camera: this.cfg?.entity },
        }).camera ?? null
      );
    }
    syncCamera() {
      const next = this.cameraEntity();
      if (this.cameraBinding === next) return;
      this.cameraBinding = next;
      this.player?.remove();
      this.player = null;
      this.mounting = false;
      ++this.mountVersion;
    }
    setConfig(c) {
      super.setConfig(c);
      void this.mountCamera();
    }
    set hass(h) {
      super.hass = h;
      if (this.player) this.player.hass = h;
    }
    get hass() {
      return super.hass;
    }
    update() {
      this.syncCamera();
      super.update();
      // On phone widths the shared paint gate can create the mount after connection.
      const target = this.cameraMount();
      this.observeMount(target);
      if (target && (!this.player || this.player.parentNode !== target))
        void this.mountCamera();
    }
    connectedCallback() {
      this.sizeObserver ??= new ResizeObserver(() => this.resizePlayer());
      super.connectedCallback();
      // The desktop mount can already exist from a pre-connection render.
      if (this.mountTarget) this.sizeObserver.observe(this.mountTarget);
      void this.mountCamera();
    }
    disconnectedCallback() {
      this.sizeObserver?.disconnect();
      this.mountTarget = null;
      this.player?.remove();
      this.player = null;
      this.mounting = false;
      ++this.mountVersion;
    }
    cameraMount(): HTMLElement | null {
      const target = this.content?.querySelector(".wx-camera-mount");
      return target instanceof HTMLElement ? target : null;
    }
    observeMount(target: HTMLElement | null) {
      if (this.mountTarget === target) return;
      if (this.mountTarget) this.sizeObserver?.unobserve(this.mountTarget);
      this.mountTarget = target;
      if (target) this.sizeObserver?.observe(target);
    }
    ratio() {
      // The Lovelace host can be briefly collapsed while Sections lays it out.
      // The actual full-bleed slot owns the player's native ratio and resize.
      const { clientWidth: w = 0, clientHeight: h = 0 } =
        this.mountTarget ?? {};
      return w > 1 && h > 1 ? w + ":" + h : "16:9";
    }
    nativeConfig(ratio) {
      return {
        type: "picture-entity",
        entity: this.cameraEntity(),
        camera_view: "live",
        show_state: false,
        show_name: false,
        aspect_ratio: ratio,
        fit_mode: "cover",
        tap_action: { action: "more-info" },
      };
    }
    resizePlayer() {
      if (!this.player) return;
      const ratio = this.ratio();
      if (this.lastRatio === ratio) return;
      this.lastRatio = ratio;
      // Native build can return an error-card placeholder without a setConfig method.
      if (typeof this.player.setConfig === "function")
        this.player.setConfig(this.nativeConfig(ratio));
    }
    async mountCamera() {
      const target = this.cameraMount(),
        id = this.cameraEntity();
      if (!this.isConnected || !target) return;
      this.observeMount(target);
      if (!entityId(id, "camera")) {
        target.textContent =
          "Choose a camera device or override the camera entity.";
        return;
      }
      if (this.player) {
        if (this.player.parentNode !== target)
          target.replaceChildren(this.player);
        return;
      }
      if (this.mounting) return;
      this.mounting = true;
      const version = this.mountVersion;
      try {
        const helpers = await (
          window as unknown as Window & {
            loadCardHelpers(): Promise<{
              createCardElement(
                config: object,
              ): HTMLElement & { hass?: unknown };
            }>;
          }
        ).loadCardHelpers();
        if (version !== this.mountVersion || !this.isConnected) return;
        const ratio = this.ratio();
        this.lastRatio = ratio;
        const player = helpers.createCardElement(this.nativeConfig(ratio));
        player.hass = this.hass;
        this.player = player;
        this.cameraMount()?.replaceChildren(player);
      } catch {
        const placeholder = this.cameraMount();
        if (version === this.mountVersion && placeholder)
          placeholder.textContent = "Camera preview unavailable.";
      } finally {
        if (version === this.mountVersion) this.mounting = false;
      }
    }
    render() {
      return renderCardShell(
        {
          className: "wx-media-bleed wx-camera-panel",
          label: this.cfg?.title ?? "Skycam",
          variant: "media",
          inset: "full-bleed",
        },
        '<div class="wx-camera-mount" data-harborline-stop-surface></div>',
      );
    }
  }
  class LocalConditions extends Weather {
    static extraStylesheets = [...Weather.extraStylesheets, cardCSS];
    static getConfigElement() {
      return normalizedEditor(
        this.getConfigForm(),
        [],
        this.getDeviceEditorOptions(),
      );
    }
    static getDeviceEditorOptions() {
      return stationEditorOptions(
        [
          ...Object.values(currentWeatherRoleKeys),
          "humidity",
          "dew_point",
          "sea_level_pressure",
          "pressure_trend",
          "visibility",
          "cloud_base",
        ],
        allWeatherStatusRoles,
        true,
      );
    }
    static getConfigForm() {
      const editor = weatherEditorForm([
        "dew_point",
        "humidity",
        "sea_level_pressure",
        "pressure_trend",
        "visibility",
        "cloud_base",
      ]);
      return {
        ...editor,
        schema: [...editor.schema, flag("show_metric_icons", false)],
        computeHelper: (field: { name: string }) =>
          field.name === "show_metric_icons"
            ? "Show decorative icons beside humidity, dew point and pressure."
            : editor.computeHelper(field),
      };
    }
    render() {
      if (!this.cfg) return "";
      const w = this.weatherData(),
        offline = !this.stationOnline();
      const tempUnit = w.temp.unit;
      const temperature =
        offline || w.temp.value === null ? "—" : this.format(w.temp.value);
      const realized =
        this.state(this.binaryId("is_raining")) === "on"
          ? "Raining"
          : this.state(this.binaryId("is_freezing")) === "on"
            ? "Freezing at station"
            : this.state(this.binaryId("is_raining")) === "off"
              ? "Dry at station"
              : "";
      const state = w.rawCondition,
        ambient = this.ambient(w);
      const showMetricIcons = this.cfg.show_metric_icons === true;
      const p = measure(this, "sea_level_pressure", 2),
        trend = words(value(this, "pressure_trend")?.state);
      const extended = this.cachedOutlook(true)?.text || this.dailySynopsis(w);
      const outlook = extended
        ? '<aside class="wx-outlook wx-extended" aria-label="Extended outlook"><div><span class="eyebrow">Extended outlook</span><br><strong>' +
          html(extended) +
          "</strong></div></aside>"
        : "";
      return shell(
        this,
        this.cfg.title ?? "Current Weather",
        "",
        this.alertMarkup(w) +
          '<div class="wx-conditions"' +
          (ambient ? ' data-ambient-key="' + html(ambient.key) + '"' : "") +
          '><div class="wx-conditions-main"><p class="wx-main-temp">' +
          html(temperature) +
          (temperature === "—" || !tempUnit
            ? ""
            : "<small>" + html(tempUnit) + "</small>") +
          "</p>" +
          '<p class="wx-condition-name">' +
          html(titles[state] ?? "Conditions unavailable") +
          "</p>" +
          (offline
            ? '<p class="micro">' +
              (this.state(this.binaryId("data_available")) === "off"
                ? "Station offline"
                : "Station status unavailable") +
              "</p>"
            : w.apparent.value === null
              ? ""
              : '<p class="micro">' +
                html(
                  "Feels like " +
                    this.format(w.apparent.value) +
                    w.apparent.unit,
                ) +
                "</p>") +
          (realized && !offline
            ? '<p class="wx-chip">' + html(realized) + "</p>"
            : "") +
          "</div>" +
          (ambient
            ? '<div class="wx-hero-visual">' + ambient.backdrop + "</div>"
            : "") +
          '<div class="wx-condition-data">' +
          decorate(
            "Humidity",
            offline ? "—" : measure(this, "humidity", 0),
            showMetricIcons ? "water-percent" : "",
          ) +
          decorate(
            "Dew point",
            offline ? "—" : measure(this, "dew_point", 0),
            showMetricIcons ? "water-outline" : "",
          ) +
          decorate(
            "Sea-level pressure",
            offline
              ? "—"
              : p +
                  (trend === "rising" ? " ↑" : trend === "falling" ? " ↓" : ""),
            showMetricIcons ? "gauge" : "",
          ) +
          "</div></div>" +
          outlook,
        "wx-hero",
      );
    }
  }
  class Forecast extends Weather {
    static extraStylesheets = [cardCSS];
    static getConfigElement() {
      return undefined;
    }
    static getConfigForm() {
      return form([
        choice("period", [
          { value: "hourly", label: "Hourly" },
          { value: "daily", label: "Daily" },
        ]),
        entity("entity", ["weather"], true),
        entity("forecast_entity", ["weather"]),
        text("title"),
      ]);
    }
    render() {
      const now = Date.now(),
        daily = this.cfg?.period !== "hourly",
        key = daily ? "daily" : "hourly";
      const title = daily ? "7-day outlook" : "Next 24 hours";
      const today = this.dayKey(new Date(now)),
        seen = new Set();
      const raw = (this.forecasts?.[key] ?? [])
        .filter((x) => {
          const t = safeForecastTime(x.datetime);
          if (!Number.isFinite(t)) return false;
          if (!daily) return t >= now - 300000 && t <= now + 24 * 3600000;
          const d = this.dayKey(new Date(t));
          if (d < today || seen.has(d)) return false;
          seen.add(d);
          return true;
        })
        .sort(
          (a, b) => safeForecastTime(a.datetime) - safeForecastTime(b.datetime),
        );
      const forecastRows = (
        daily ? raw : raw.filter((_, i) => i % 2 === 0)
      ).slice(0, daily ? 7 : 12);
      const unit = this.weatherData().units || "°";
      const formatTemp = (value, suffix) =>
        n(value) === null ? "—" : this.format(n(value), 0) + suffix;
      const cards = forecastRows
        .map((f) => {
          const date = new Date(f.datetime),
            name = daily
              ? localDate(
                  date,
                  this.timezone,
                  { weekday: "short" },
                  this.locale,
                )
              : localDate(
                  date,
                  this.timezone,
                  { hour: "numeric" },
                  this.locale,
                );
          const high = formatTemp(f.temperature, "°"),
            low = formatTemp(f.templow, "°"),
            precip = n(f.precipitation_probability);
          const shortDate = daily
            ? localDate(
                date,
                this.timezone,
                { month: "numeric", day: "numeric" },
                this.locale,
              )
            : "";
          const pop =
            precip !== null && precip >= 0 && precip <= 100
              ? this.format(precip, 0) + "%"
              : "";
          const header = daily
            ? '<span class="wx-daily-label"><span>' +
              html(name) +
              "</span><small>" +
              html(shortDate) +
              "</small></span>"
            : "<span>" + html(name) + "</span>";
          const chance = daily
            ? '<small class="wx-daily-pop" aria-label="' +
              html(
                pop
                  ? pop + " chance of precipitation"
                  : "Chance of precipitation unavailable",
              ) +
              '">' +
              html(pop || "—") +
              "</small>"
            : "";
          return (
            '<li title="' +
            html(
              (titles[f.condition] ?? "") +
                (pop ? " · " + pop + " chance of precipitation" : ""),
            ) +
            '">' +
            header +
            weatherIcon(f.condition) +
            chance +
            '<span aria-label="' +
            html(
              daily
                ? "Low " +
                    formatTemp(f.templow, unit) +
                    ", high " +
                    formatTemp(f.temperature, unit)
                : formatTemp(f.temperature, unit),
            ) +
            '">' +
            html(daily ? "H " + high + " / L " + low : high) +
            "</span>" +
            (!daily && precip !== null
              ? "<small>" + html(precip + "%") + "</small>"
              : "") +
            "</li>"
          );
        })
        .join("");
      return shell(
        this,
        title,
        "",
        forecastRows.length
          ? '<ul class="wx-forecast ' +
              (daily ? "wx-fcast-daily" : "wx-fcast-hourly") +
              '">' +
              cards +
              "</ul>"
          : '<p class="wx-empty">' +
              (this.request ? "Loading forecast…" : "Forecast unavailable.") +
              "</p>",
      );
    }
  }
  class History extends CursorStation {
    static getConfigForm() {
      return stationForm(stationFields(historyRoles, ["data_available"]));
    }
    static getDeviceEditorOptions() {
      return stationEditorOptions(historyRoles, ["data_available"]);
    }
    chartData() {
      return { record: this.record, keys: this.descriptors() };
    }
    constructor() {
      super();
      this.tab = "thermals";
      this.hours = 24;
      this.record = null;
      this.activeKey = "";
    }
    setConfig(config) {
      this.activeKey = "";
      this.pending = null;
      this.record = null;
      super.setConfig(config);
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
      this.refreshTimer ??= setInterval(() => void this.refresh(), 60000);
    }
    disconnectedCallback() {
      clearInterval(this.refreshTimer);
      this.refreshTimer = null;
      this.activeKey = "";
    }
    descriptors() {
      return series[this.tab][1]
        .map(([key, label]) => [
          station(this, key),
          label,
          value(this, key)?.attributes?.unit_of_measurement ?? "",
          key,
        ])
        .filter((x) => x[0]);
    }
    activate(action) {
      if (action in series) this.tab = action;
      else if (
        action.startsWith("range-") &&
        horizons.includes(Number(action.slice(6)))
      )
        this.hours = Number(action.slice(6));
      else return;
      this.activeKey = "";
      this.record = null;
      this.update();
      void this.refresh();
    }
    async refresh() {
      const ids = this.descriptors().map((d) => d[0]);
      if (!this.isConnected || !this.hass?.callApi || !ids.length) {
        this.activeKey = "";
        this.pending = null;
        this.record = null;
        return;
      }
      const key = this.tab + "|" + this.hours + "|" + ids.join(",");
      if (
        this.activeKey === key &&
        (this.pending || Date.now() < (this.nextCheck ?? 0))
      )
        return;
      if (this.activeKey !== key) this.record = null;
      this.activeKey = key;
      const request = Symbol();
      this.pending = request;
      const result = await observedHistory(this.hass, ids, this.hours);
      if (this.activeKey !== key || this.pending !== request) return;
      this.pending = null;
      this.nextCheck = Date.now() + (result.error ? 60000 : 300000);
      this.record = result;
      this.update();
    }
    choice(key, label, selected) {
      return choiceButton({ value: key, label, selected });
    }
    render() {
      const keys = this.descriptors(),
        now = this.hours;
      const format = (v, d) =>
        d >= 0
          ? new Intl.NumberFormat(this.locale, {
              maximumFractionDigits: d,
            }).format(v)
          : localDate(
              new Date(v),
              this.timezone,
              now >= 168
                ? { weekday: "short", day: "numeric" }
                : { hour: "numeric", minute: "2-digit" },
              this.locale,
            );
      const controls =
        '<div class="wx-history-controls"><div aria-label="Readings">' +
        Object.entries(series)
          .map(([k, [name]]) => this.choice(k, name, k === this.tab))
          .join("") +
        '</div><div aria-label="History range">' +
        horizons
          .map((h) =>
            this.choice("range-" + h, h === 168 ? "7d" : h + "h", now === h),
          )
          .join("") +
        "</div></div>";
      const legend = keys.length
        ? '<div class="wx-legend">' +
          keys
            .map(
              ([, label, , key], i) =>
                '<span class="wx-legend-' +
                i +
                '"><i></i>' +
                html(label) +
                " <strong>" +
                html(
                  this.tab === "wind"
                    ? windMeasure(this, key)
                    : measure(this, key, this.tab === "pressure" ? 2 : 1),
                ) +
                "</strong></span>",
            )
            .join("") +
          "</div>"
        : "";
      return shell(
        this,
        "Station history",
        "",
        controls +
          (keys.length
            ? graph(
                this.record,
                keys,
                format,
                series[this.tab][0] + " · last " + now + " hours",
              ) +
              legend +
              this.chartReadout()
            : '<p class="wx-empty">Choose a station source to see recorded readings.</p>'),
      );
    }
  }
  const cards: [StationCardTag, unknown, string, string][] = [
    [
      "harborline-weather-trend",
      StationTrend,
      "Station trend",
      "Wind and sunlight presentations of one station trend.",
    ],
    [
      "harborline-ui-station-heading",
      StationHeader,
      "Weather page heading",
      "Weather heading with optional station health, location, and battery.",
    ],
    [
      "harborline-ui-station-local",
      LocalConditions,
      "Local conditions",
      "Local temperature, station observations, and current conditions.",
    ],
    [
      "harborline-ui-station-rain",
      RainStation,
      "Station rain & lightning",
      "Rain totals, current rain intensity, and local lightning readings.",
    ],
    [
      "harborline-ui-station-history",
      History,
      "Station history",
      "Historical station readings with selectable measurement and time range.",
    ],
    [
      "harborline-ui-station-camera",
      CameraStation,
      "Sky camera",
      "Read-only preview of a selected Home Assistant camera.",
    ],
    [
      "harborline-ui-station-forecast",
      Forecast,
      "Forecast strip",
      "Weather forecast with hourly or daily presentation.",
    ],
  ];
  for (const [tag, Ctor, name, description] of cards) {
    if (only && only !== tag) continue;
    if (!customElements.get(tag))
      customElements.define(tag, Ctor as CustomElementConstructor);
    window.customCards ??= [];
    if (!window.customCards.some((card) => card.type === tag)) {
      window.customCards.push({
        type: tag,
        name: "Harborline Weather · " + name,
        description,
        preview: tag !== "harborline-ui-station-camera",
      });
    }
  }
}
