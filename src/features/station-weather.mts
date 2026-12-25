import { daylightWindow } from "./daylight.mjs";
import { forecastPlot } from "./weather-forecast-plot.mjs";
import {
  currentWeatherEditorOptions,
  weatherEditorForm,
} from "./current-weather.mjs";
import {
  choice,
  device,
  entity,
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
/** Compare measured pressure endpoints at the card's existing 2-decimal precision.
 * An unavailable terminal sample or a single timestamp cannot establish a trend. */
export function pressureHistoryChange(points: Point[] | undefined) {
  if (!points || points.length < 2) return null;
  const first = points[0];
  const last = points[points.length - 1];
  if (
    !Number.isFinite(first[0]) ||
    !Number.isFinite(last[0]) ||
    last[0] <= first[0] ||
    first[1] === null ||
    last[1] === null ||
    !Number.isFinite(first[1]) ||
    !Number.isFinite(last[1]) ||
    first[1] <= 0 ||
    last[1] <= 0
  )
    return null;
  const difference = last[1] - first[1];
  const delta =
    (Math.round(Math.abs(difference) * 100) / 100) * Math.sign(difference) || 0;
  return {
    direction: delta > 0 ? "Rising" : delta < 0 ? "Falling" : "Steady",
    delta,
  } as const;
}
type ObservationUnits = Record<string, string | undefined>;
type Observations = ReturnType<typeof recorderHistoryGroups>[number];
const verifiedUnit = (unit: unknown): string | undefined =>
  typeof unit === "string" && unit.trim() ? unit.trim() : undefined;

/** Raw Recorder rows are measured in their historical unit, not necessarily
 * today's preferred entity unit. Unknown or changed units must break a path,
 * not silently alter its value. Retain every verified same-unit observation. */
export function verifiedObservationSeries(
  group: Observations,
  unit: string | undefined,
  start: number,
  end: number,
) {
  const expected = verifiedUnit(unit);
  const stride = Math.max(1, Math.ceil(group.length / 400));
  const raw: Point[] = [],
    points: Point[] = [];
  let unverified = false;
  for (let i = 0; i < group.length; i++) {
    const row = group[i],
      t = Date.parse(row.last_updated || row.last_changed);
    if (!Number.isFinite(t) || t > end) continue;
    let value = n(row.state);
    if (
      value !== null &&
      (!expected ||
        verifiedUnit(row.attributes?.unit_of_measurement) !== expected)
    ) {
      unverified = true;
      value = null;
    }
    const point: Point = [Math.max(start, t), value];
    raw.push(point);
    if (i % stride === 0 || i === group.length - 1 || value === null)
      points.push(point);
  }
  return { raw, points, unverified };
}

/** Comparisons are meaningful only on one verified unit scale. The individual
 * values may still be displayed, with their own reported units. */
export function comparableWeatherUnit(units: readonly unknown[]) {
  const first = verifiedUnit(units[0]);
  return first && units.every((unit) => verifiedUnit(unit) === first)
    ? first
    : undefined;
}
export function weatherObservationKey(hours: number, units: ObservationUnits) {
  return JSON.stringify([hours, Object.entries(units)]);
}
export function matchingObservationUnits(
  record: { units?: ObservationUnits } | undefined,
  units: ObservationUnits,
) {
  return (
    !!record?.units &&
    weatherObservationKey(0, record.units) === weatherObservationKey(0, units)
  );
}
function observationUnits(
  ids: string[],
  lookup: (
    id: string,
  ) => { attributes?: { unit_of_measurement?: string } } | undefined,
): ObservationUnits {
  return Object.fromEntries(
    ids.map((id) => [
      id,
      verifiedUnit(lookup(id)?.attributes?.unit_of_measurement),
    ]),
  );
}
type HistoryRecord = {
  all: Record<string, Point[]>;
  rawById?: Record<string, Point[]>;
  units: ObservationUnits;
  unverified: string[];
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
  | "harborline-weather"
  | "harborline-weather-rain"
  | "harborline-weather-history"
  | "harborline-weather-forecast"
  | "harborline-weather-details";

export function registerStationCards(
  { Base, Weather, html, localDate }: StationDependencies,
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
    "weather-windy":
      '<path d="M3 8h11a2 2 0 1 0-2-2M3 12h16a2 2 0 1 1-2 2M3 16h9a2 2 0 1 1-2 2"/>',
    "weather-rainy":
      '<path d="M6 15h12a3.5 3.5 0 0 0 .2-7A6 6 0 0 0 6 7a4 4 0 0 0 0 8Zm3 3-1 3m5-3-1 3m5-3-1 3"/>',
  };
  lineIcons["weather-sunny"] = lineIcons["white-balance-sunny"];
  const mdi = (name, iconClass = "wx-line-icon") =>
    Object.hasOwn(lineIcons, name)
      ? '<svg width="18" height="18" class="' +
        iconClass +
        '" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' +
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
      states?: Record<
        string,
        { attributes?: { unit_of_measurement?: string } }
      >;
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
    const units = observationUnits(ids, (id) => hass.states?.[id]);
    const key = weatherObservationKey(hours, units),
      cached = histCache.get(key);
    if (cached?.until > Date.now()) return cached.request;
    const end = Date.now(),
      start = end - hours * 3600000;
    const path = recorderHistoryPath(start, ids, {
      end,
      // Keep full row attributes to verify the unit at observation time.
      // Keep HA's significant-changes default, window, and grouping unchanged.
      encodeStart: true,
    });
    const request = Promise.resolve()
      .then(() => hass.callApi("GET", path))
      .then((rows) => {
        const all: Record<string, Point[]> = {},
          rawById: Record<string, Point[]> = {},
          unverified: string[] = [];
        for (const group of recorderHistoryGroups(rows)) {
          const id = group?.[0]?.entity_id;
          if (!ids.includes(id)) continue;
          const series = verifiedObservationSeries(
            group,
            units[id],
            start,
            end,
          );
          all[id] = series.points;
          rawById[id] = series.raw;
          if (series.unverified) unverified.push(id);
        }
        return { all, rawById, units, unverified, start, end, error: false };
      })
      .catch(() => {
        if (histCache.get(key)?.request === request) histCache.delete(key);
        return { all: {}, units, unverified: [], start, end, error: true };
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
    const units = comparableWeatherUnit(rows.map((row) => row[2]));
    if (!units)
      return '<p class="wx-empty">History comparison unavailable for different or unknown units.</p>';
    if (!values.length)
      return record.unverified.length
        ? '<p class="wx-empty">No recorded readings with verified current units.</p>'
        : '<p class="wx-empty">No recorded readings in this time range.</p>';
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
    const digitRange = ceil - floor < 1 ? 2 : ceil - floor < 10 ? 1 : 0;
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
  const decorate = (label, value, mark = "", trailing = "") =>
    '<div class="wx-reading">' +
    (mark ? mdi(mark) : "") +
    "<span>" +
    html(label) +
    "</span><strong>" +
    html(value) +
    trailing +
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
    const sun = card.entity(card.cfg.sun_entity ?? "sun.sun");
    if (!sun || !["above_horizon", "below_horizon"].includes(sun.state))
      return "";
    const attrs = sun.attributes;
    return [
      ["next_rising", "Next sunrise", "weather-sunset-up"],
      ["next_setting", "Next sunset", "weather-sunset-down"],
    ]
      .map(([key, label, g]) => {
        const t = safeForecastTime(attrs?.[key]);
        return Number.isFinite(t)
          ? '<span title="' +
              label +
              '">' +
              mdi(g) +
              " " +
              html(
                localDate(
                  new Date(t),
                  card.timezone,
                  { weekday: "short", hour: "numeric", minute: "2-digit" },
                  card.locale,
                ),
              ) +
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
        ],
        true,
      ),
    ];
  };
  const stationForm = (schema) =>
    form(
      schema,
      {
        station_device: "Weather station device",
        station_status_device: "Separate station status device (optional)",
        station_entity: "Legacy station anchor (optional)",
        presentation: "Details type",
        precipitation_rate: "Measured rain rate",
        precipitation_today: "Rain accumulated today",
        precipitation_yesterday: "Rain accumulated yesterday",
        is_raining: "Observed raining status",
        sea_level_pressure: "Sea-level pressure (not station pressure)",
        wind_direction: "Wind direction from",
      },
      {
        station_device:
          "Choose one station for compatible readings; expand Advanced station assignments for manual sources or ambiguous roles. History uses Home Assistant Recorder.",
      },
    );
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
        : '<path class="wx-needle" d="M57 28 62 57 57 54 52 57Z" transform="rotate(' +
          bearing +
          ' 57 57)"/>') +
      "</svg>"
    );
  };
  class MiniTrend extends CursorStation {
    // Solar event attributes in Recorder are independent of illuminance history.
    private solarHistory?: ReturnType<typeof recorderHistoryGroups>[number];
    private solarHistoryKey = "";
    private solarHistoryUntil = 0;
    async refreshSolar() {
      if (
        !this.isConnected ||
        this.cfg?.presentation !== "sky" ||
        !this.hass?.callApi
      )
        return;
      const id = this.cfg.sun_entity ?? "sun.sun";
      const sun = this.entity(id);
      const time = Date.now();
      const day = new Intl.DateTimeFormat("sv-SE", {
        timeZone: this.timezone,
        dateStyle: "short",
      }).format(time);
      const key = [
        id,
        day,
        this.timezone,
        sun?.state,
        sun?.attributes?.next_rising,
        sun?.attributes?.next_setting,
      ].join("|");
      if (key === this.solarHistoryKey && time < this.solarHistoryUntil) return;
      if (this.solarHistoryKey !== key) this.solarHistory = undefined;
      this.solarHistoryKey = key;
      this.solarHistoryUntil = time + 300000;
      if (!sun || !["above_horizon", "below_horizon"].includes(sun.state))
        return;
      if (daylightWindow(time, this.timezone, sun, [])) return;
      try {
        // Native Recorder omits Sun's schedule attributes; the REST API
        // defaults to significant changes only, leaving long gaps between
        // opposite horizon states. Request the full observations so the
        // daylight fallback can establish an actual adjacent transition.
        const path = recorderHistoryPath(time - 36 * 3600000, [id], {
          end: time,
          encodeStart: true,
          significantChangesOnly: "0",
        });
        const groups = recorderHistoryGroups(
          await this.hass.callApi("GET", path),
        );
        if (!this.isConnected || key !== this.solarHistoryKey) return;
        this.solarHistory =
          groups.find((group) => group[0]?.entity_id === id) ?? [];
        this.update();
      } catch {
        if (key === this.solarHistoryKey) this.solarHistoryUntil = time + 60000;
      }
    }
    daylightDisplay() {
      const id = this.cfg.sun_entity ?? "sun.sun";
      const sun = this.entity(id);
      const history =
        this.solarHistory?.[0]?.entity_id === id ? this.solarHistory : [];
      const window = daylightWindow(Date.now(), this.timezone, sun, history);
      if (!window)
        return (
          '<div class="wx-daylight"><div class="wx-daylight-label"><span>Daylight unavailable</span></div><div class="wx-solar">' +
          solar(this) +
          "</div></div>"
        );
      const duration = (minutes) =>
        Math.floor(minutes / 60) + "h " + (minutes % 60) + "m";
      const status =
        window.phase === "before"
          ? "Before sunrise"
          : window.phase === "after"
            ? "After sunset"
            : duration(window.remainingMinutes) + " remaining";
      const percent = window.progress.toFixed(2);
      return (
        '<div class="wx-daylight"><div class="wx-daylight-label"><strong>Daylight · ' +
        html(duration(window.totalMinutes)) +
        "</strong><span>" +
        html(status) +
        '</span></div><svg class="wx-daylight-bar" viewBox="0 0 100 4" preserveAspectRatio="none" role="progressbar" aria-label="Daylight elapsed" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
        percent +
        '"><rect class="wx-daylight-track" width="100" height="4" rx="1"/><rect class="wx-daylight-fill" width="' +
        percent +
        '" height="4" rx="1"/></svg><div class="wx-daylight-label"><span title="Sunrise">' +
        mdi("weather-sunset-up") +
        " " +
        html(period(this, new Date(window.rise))) +
        '</span><span title="Sunset">' +
        mdi("weather-sunset-down") +
        " " +
        html(period(this, new Date(window.set))) +
        "</span></div></div>"
      );
    }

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
      void this.refreshSolar();
    }
    connectedCallback() {
      super.connectedCallback();
      void this.refreshMini();
      void this.refreshSolar();
    }
    disconnectedCallback() {
      clearTimeout(this.miniTimer);
      this.miniTimer = null;
      this.miniKey = "";
      this.solarHistoryKey = "";
      this.solarHistory = undefined;
    }
    set hass(h) {
      super.hass = h;
      void this.refreshMini();
      void this.refreshSolar();
    }
    get hass() {
      return super.hass;
    }
    async refreshMini() {
      const c = this.profile,
        id = station(this, c.miniEntity),
        hours = c.miniHours;
      const g = c.miniEntity === "wind_speed" && station(this, "wind_gust");
      const key = id
        ? weatherObservationKey(
            hours,
            observationUnits(g ? [id, g] : [id], (id) => this.entity(id)),
          )
        : "";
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
        record: matchingObservationUnits(
          this.mini,
          observationUnits([station(this, key)], (id) => this.entity(id)),
        )
          ? this.mini
          : undefined,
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
        r = this.chartData().record,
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
    const speed = number(this, "wind_speed");
    const rawBearing = number(this, "wind_direction");
    // Meteorological bearing is the direction the wind comes FROM.
    const b =
      calm ||
      speed === null ||
      speed < 0 ||
      rawBearing === null ||
      rawBearing < 0 ||
      rawBearing > 360
        ? null
        : rawBearing % 360;
    const dir =
      b === null
        ? ""
        : [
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
          ][Math.round(b / 22.5) % 16];
    const e = value(this, "wind_gust"),
      rows =
        matchingObservationUnits(
          this.gust,
          observationUnits([e?.entity_id], (id) => this.entity(id)),
        ) && !this.gust?.unverified?.includes(e?.entity_id)
          ? this.gust?.rawById?.[e?.entity_id]
          : undefined,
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
            : html("From " + dir + " · " + (Math.round(b) % 360) + "°")) +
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
      const rainUnits = [
        ...(a === null
          ? []
          : [
              value(this, "precipitation_today")?.attributes
                ?.unit_of_measurement,
            ]),
        ...(b === null
          ? []
          : [
              value(this, "precipitation_yesterday")?.attributes
                ?.unit_of_measurement,
            ]),
      ];
      const comparable = comparableWeatherUnit(rainUnits);
      const bindings = stationBindings(this.hass, this.cfg);
      const unavailable =
        ["unavailable", "ambiguous", "invalid-override"].includes(
          bindings.dataAvailability.status,
        ) ||
        (bindings.status.data_available &&
          this.state(bindings.status.data_available) !== "on");
      const active = unavailable ? undefined : binary(this, "is_raining"),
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
            ? "No rain detected"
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
          (comparable
            ? '<div class="wx-rain-comparison">' +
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
              "</div>"
            : rainUnits.length > 1
              ? '<p class="wx-empty">Rain comparison unavailable for different or unknown units.</p>'
              : "") +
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
        (this.daylightDisplay() ||
          '<div class="wx-solar">' + solar(this) + "</div>"),
    );
  }
  class WeatherDetails extends MiniTrend {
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
            { value: "sky", label: "Sky & Sunlight" },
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
        throw Error("Select Wind or Sky & Sunlight for Weather Details.");
      super.setConfig(c);
    }
    render() {
      return this.cfg?.presentation === "sky"
        ? renderSkyStation.call(this)
        : renderWindStation.call(this);
    }
  }
  class LocalConditions extends Weather {
    private pressureRecord?: HistoryRecord;
    private pressureKey?: string;
    private pressureUntil = 0;
    private pressureRequest?: symbol;

    disconnectedCallback() {
      super.disconnectedCallback();
      this.pressureRequest = undefined;
      this.pressureKey = undefined;
      this.pressureRecord = undefined;
      this.pressureUntil = 0;
    }
    async refresh() {
      await Promise.all([super.refresh(), this.refreshPressure()]);
    }
    async refreshPressure() {
      // Scope the shared Recorder cache to the same bound pressure entity as the
      // reading; neither forecast nor current readings are used as history.
      const id =
        this.cfg &&
        this.hass &&
        this.cfg.show_attributes !== false &&
        station(this, "sea_level_pressure");
      const unit =
        id &&
        value(this, "sea_level_pressure")?.attributes?.unit_of_measurement;
      const key = id && unit ? [id, unit].join("|") : undefined;
      if (this.pressureKey !== key) {
        this.pressureKey = key;
        this.pressureRecord = undefined;
        this.pressureRequest = undefined;
        this.pressureUntil = 0;
      }
      if (
        !this.isConnected ||
        !key ||
        !id ||
        !this.hass?.callApi ||
        this.pressureRequest ||
        Date.now() < this.pressureUntil
      )
        return;
      const token = Symbol();
      this.pressureRequest = token;
      const record = await observedHistory(this.hass, [id], 24);
      if (!this.isConnected || this.pressureRequest !== token) return;
      this.pressureRequest = undefined;
      this.pressureRecord = record;
      this.pressureUntil = Date.now() + (record.error ? 60000 : 300000);
      this.update();
    }
    pressureSparkline() {
      const id = station(this, "sea_level_pressure");
      const unit = value(this, "sea_level_pressure")?.attributes
        ?.unit_of_measurement;
      const record = this.pressureRecord;
      if (
        !id ||
        !unit ||
        this.pressureKey !== [id, unit].join("|") ||
        !record ||
        !matchingObservationUnits(record, { [id]: unit }) ||
        record.error ||
        record.end <= record.start ||
        !(number(this, "sea_level_pressure") > 0)
      )
        return "";
      const points = (record.all[id] ?? []).map(([t, v]): Point => [
        t,
        Number.isFinite(t) &&
        t >= record.start &&
        t <= record.end &&
        v !== null &&
        Number.isFinite(v) &&
        v > 0
          ? v
          : null,
      ]);
      const values = points.filter(
        ([t, v]) => Number.isFinite(t) && v !== null,
      );
      if (new Set(values.map(([t]) => t)).size < 2) return "";
      const readings = values.map(([, v]) => v!);
      const low = Math.min(...readings),
        high = Math.max(...readings);
      const path = linePaths(
        points,
        (t) =>
          1 +
          38 *
            Math.max(
              0,
              Math.min(1, (t - record.start) / (record.end - record.start)),
            ),
        (v) => (high === low ? 8 : 14 - (12 * (v - low)) / (high - low)),
      );
      if (!path.includes("L")) return "";
      return (
        '<svg class="wx-pressure-sparkline" viewBox="0 0 40 16" role="img" aria-label="Sea-level pressure over 24 hours" preserveAspectRatio="none"><path d="' +
        path +
        '"/></svg>'
      );
    }
    static extraStylesheets = [...Weather.extraStylesheets, cardCSS];
    static getConfigElement() {
      return normalizedEditor(
        (config) => this.getConfigForm(config),
        [],
        this.getDeviceEditorOptions(),
      );
    }
    static getDeviceEditorOptions() {
      return currentWeatherEditorOptions([
        ...Object.values(currentWeatherRoleKeys),
        "humidity",
        "dew_point",
        "sea_level_pressure",
        "pressure_trend",
        "visibility",
        "cloud_base",
      ]);
    }
    static getConfigForm(config = {}) {
      return weatherEditorForm(
        [
          "dew_point",
          "humidity",
          "sea_level_pressure",
          "pressure_trend",
          "visibility",
          "cloud_base",
        ],
        config,
        true,
      );
    }
    card(w, dialog = false) {
      if (!this.cfg) return "";
      const offline = !this.stationOnline();
      const tempUnit = w.temp.unit;
      const temperature =
        offline || w.temp.value === null ? "—" : this.format(w.temp.value);
      const showApparent = this.hasDistinctApparentTemperature(w);
      const rainParts: string[] = this.rainContextParts(w);
      const rainContext = rainParts
        .map(
          (part, index) =>
            (w.todayRain.value > 0 && index === rainParts.length - 1
              ? mdi("weather-rainy", "wx-rain-icon")
              : "") + html(part),
        )
        .join(" · ");
      const freezing =
        this.cfg.show_rain_indicator === true &&
        w.freezing &&
        w.rainObservation !== "on";
      const state = w.rawCondition,
        ambient = dialog ? null : this.ambient(w);
      const showMetricIcons = this.cfg.show_metric_icons === true;
      const p = measure(this, "sea_level_pressure", 2),
        trend = words(value(this, "pressure_trend")?.state);
      const short = this.cachedOutlook()?.text || this.outlook(w)?.text;
      const extended =
        this.cachedOutlook(true)?.text ||
        [short?.trim().replace(/([^.!?])$/, "$1."), this.dailySynopsis(w)]
          .filter(Boolean)
          .join(" ");
      const outlook =
        !dialog && this.cfg.show_outlook !== false && extended
          ? '<aside class="wx-outlook wx-extended" aria-label="What Changes Next"><div><span class="eyebrow">What Changes Next</span><strong>' +
            html(extended) +
            "</strong></div></aside>"
          : "";
      const calm = isCalmWind(w.wind.value, w.wind.unit);
      const wind =
        w.wind.value === null
          ? "—"
          : calm
            ? "Calm"
            : [
                this.format(w.wind.value) +
                  (w.wind.unit ? " " + w.wind.unit : ""),
                w.direction,
              ]
                .filter(Boolean)
                .join(" ");
      const high = n(w.daily?.temperature),
        low = n(w.daily?.templow);
      const extrema = [
        high === null ? "" : "H " + this.format(high, 0) + "°",
        low === null ? "" : "L " + this.format(low, 0) + "°",
      ]
        .filter(Boolean)
        .join(" · ");
      const hasAttributes = this.cfg.show_attributes !== false;
      // Move, never duplicate, wind into the metric grid when no forecast range is available.
      const windInMetrics = !extrema && hasAttributes;
      const windMarkup =
        '<p class="wx-condition-wind" aria-label="' +
        html(calm ? "Wind: calm" : "Wind " + wind) +
        '">' +
        (windInMetrics
          ? mdi("weather-windy", "wx-wind-icon") +
            "<strong>" +
            html(wind) +
            "</strong>"
          : mdi("weather-windy", "wx-wind-icon") + html(wind)) +
        "</p>";
      const summary = windInMetrics
        ? ""
        : '<div class="wx-condition-summary">' +
          (extrema
            ? '<p class="wx-condition-range" aria-label="Forecast high and low">' +
              html(extrema) +
              "</p>"
            : "") +
          windMarkup +
          "</div>";
      const title = this.cfg.title ?? "Current Weather";
      const header = this.cardHeader({
        title: this.cfg.show_heading === false && !dialog ? null : title,
        kind: "eyebrow",
        action: dialog || this.cfg.show_details === false ? null : "weather",
        actionLabel: this.detailsPath
          ? "Open Weather dashboard"
          : "Weather details",
        popup: !this.detailsPath,
      });
      return renderCardShell(
        {
          className:
            "card wx-panel wx-hero weather" +
            (dialog ? " weather-in-dialog" : ambient ? " weather-ambient" : ""),
          label: title,
          header,
          activation:
            !dialog &&
            this.cfg.show_details !== false &&
            this.cfg.whole_card_action === true
              ? "card"
              : "button",
          leading: this.alertMarkup(w),
          data: ambient ? { "data-ambient-key": ambient.key } : undefined,
        },
        '<div class="wx-conditions"' +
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
            : !showApparent
              ? ""
              : '<p class="micro">' +
                html(
                  "Feels like " +
                    this.format(w.apparent.value) +
                    w.apparent.unit,
                ) +
                "</p>") +
          (freezing ? '<p class="micro">Freezing at station</p>' : "") +
          "</div>" +
          (ambient
            ? '<div class="wx-hero-visual"' +
              (this.cfg.show_details === false
                ? " data-harborline-weather-dedicated"
                : "") +
              ">" +
              ambient.backdrop +
              "</div>"
            : "") +
          '<div class="wx-condition-readings">' +
          (rainContext
            ? '<p class="micro wx-rain-context" role="group" aria-label="Local rain">' +
              rainContext +
              "</p>"
            : "") +
          summary +
          (hasAttributes
            ? '<div class="wx-condition-data' +
              (windInMetrics ? " wx-condition-data-with-wind" : "") +
              '">' +
              (windInMetrics ? windMarkup : "") +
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
                      (trend === "rising"
                        ? " ↑"
                        : trend === "falling"
                          ? " ↓"
                          : ""),
                showMetricIcons ? "gauge" : "",
                offline || p === "—" ? "" : this.pressureSparkline(),
              ) +
              "</div>"
            : "") +
          "</div></div>" +
          outlook,
      );
    }
  }
  class Forecast extends Weather {
    static extraStylesheets = [cardCSS];
    static getConfigElement() {
      return undefined;
    }
    static getConfigForm() {
      return form(
        [
          entity("entity", ["weather"], true),
          {
            ...choice("period", [
              { value: "daily", label: "Daily" },
              { value: "hourly", label: "Hourly" },
            ]),
            default: "daily",
          },
          text("title"),
          section(
            "advanced",
            "Advanced sources",
            [entity("forecast_entity", ["weather"])],
            true,
          ),
        ],
        {
          entity: "Forecast source",
          forecast_entity: "Separate forecast source",
        },
        {
          entity:
            "Select a weather entity that supplies the selected forecast period.",
          forecast_entity:
            "Only override if the forecast provider differs from the primary source.",
        },
      );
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
      const points = forecastPlot(
        forecastRows.map((row, index) => {
          const prior = forecastRows[index - 1];
          const a = prior ? safeForecastTime(prior.datetime) : null;
          const b = safeForecastTime(row.datetime);
          const gapBefore =
            a !== null &&
            (daily
              ? Date.parse(this.dayKey(new Date(b))) -
                  Date.parse(this.dayKey(new Date(a))) !==
                86400000
              : b - a > 2 * 3600000 + 300000);
          return { ...row, gapBefore };
        }),
        daily,
      );
      const cards = forecastRows
        .map((f, index) => {
          const point = points[index];
          const marker = (value, position, role) =>
            '<span class="wx-forecast-plot-value wx-fcast-' +
            role +
            '" style="--wx-point:' +
            (position ?? (daily ? (role === "low" ? 75 : 25) : 50)) +
            '%">' +
            html(value) +
            "</span>" +
            (position === null
              ? ""
              : '<span aria-hidden="true" class="wx-forecast-dot wx-fcast-' +
                role +
                '" style="--wx-point:' +
                position +
                '%"></span>');
          const path = (d, role) =>
            d
              ? '<path class="wx-forecast-trend-line wx-fcast-' +
                role +
                '" d="' +
                d +
                '"/>'
              : "";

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
            precip = point.pop;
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
          const chance =
            '<div class="wx-forecast-chance" aria-label="' +
            html(
              pop
                ? pop + " chance of precipitation"
                : "Chance of precipitation unavailable",
            ) +
            '">' +
            (daily
              ? ""
              : '<span class="wx-forecast-pop-track">' +
                (precip === null
                  ? ""
                  : '<span aria-hidden="true" class="wx-forecast-pop-bar" style="--wx-pop:' +
                    precip +
                    '%"></span>') +
                "</span>") +
            "<small>" +
            html(pop || "—") +
            "</small></div>";
          const condition = titles[f.condition];
          return (
            '<li title="' +
            html(
              (condition ?? "Condition unavailable") +
                (pop ? " · " + pop + " chance of precipitation" : ""),
            ) +
            '">' +
            header +
            (condition
              ? weatherIcon(f.condition)
              : '<span aria-label="Condition unavailable">—</span>') +
            '<div class="wx-forecast-plot wx-forecast-values" role="group" aria-label="' +
            html(
              daily
                ? "Low " +
                    formatTemp(f.templow, unit) +
                    ", high " +
                    formatTemp(f.temperature, unit)
                : formatTemp(f.temperature, unit),
            ) +
            '">' +
            '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' +
            (point.bandPath
              ? '<path class="wx-forecast-band" d="' + point.bandPath + '"/>'
              : "") +
            path(point.highPath, "high") +
            path(point.lowPath, "low") +
            "</svg>" +
            marker(high, point.high, "high") +
            (daily ? marker(low, point.low, "low") : "") +
            "</div>" +
            chance +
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
              '" tabindex="0" aria-label="' +
              html(
                title +
                  ", temperature and precipitation chance; scroll to see more",
              ) +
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
      const keys = this.descriptors();
      const units = observationUnits(
        keys.map((key) => key[0]),
        (id) => this.entity(id),
      );
      return {
        record: matchingObservationUnits(this.record, units)
          ? this.record
          : undefined,
        keys,
      };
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
      const key =
        this.tab +
        "|" +
        weatherObservationKey(
          this.hours,
          observationUnits(ids, (id) => this.entity(id)),
        );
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
    pressureSummary() {
      const id = station(this, "sea_level_pressure");
      const reading = value(this, "sea_level_pressure");
      const current = n(reading?.state);
      const unit = reading?.attributes?.unit_of_measurement;
      const available =
        current !== null &&
        current > 0 &&
        typeof unit === "string" &&
        unit.length > 0;
      const record = this.chartData().record;
      const change =
        available &&
        id &&
        record &&
        !record.error &&
        !record.unverified.includes(id)
          ? pressureHistoryChange(record.rawById?.[id] ?? record.all?.[id])
          : null;
      const delta = change
        ? new Intl.NumberFormat(this.locale, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
            signDisplay: "exceptZero",
          }).format(change.delta) +
          " " +
          unit
        : "";
      const range = this.hours === 168 ? "7-day" : this.hours + "-hour";
      return (
        '<div class="wx-pressure-summary"><div><span>Sea-level pressure</span><strong>' +
        html(available ? measure(this, "sea_level_pressure", 2) : "—") +
        "</strong></div><div><strong>" +
        html(change ? change.direction : "Trend unavailable") +
        "</strong><span>" +
        html(
          change
            ? delta + " · " + range + " recorded change"
            : "Needs recorded readings",
        ) +
        "</span></div></div>"
      );
    }
    render() {
      const { record, keys } = this.chartData(),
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
      const legend =
        keys.length && this.tab !== "pressure"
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
          (this.tab === "pressure" ? this.pressureSummary() : "") +
          (keys.length
            ? graph(
                record,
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
      "harborline-weather-details",
      WeatherDetails,
      "Harborline Weather Details",
      "Choose Wind or Sky & Sunlight for station details.",
    ],
    [
      "harborline-weather",
      LocalConditions,
      "Harborline Weather",
      "Current conditions, wind, station observations and outlook.",
    ],
    [
      "harborline-weather-rain",
      RainStation,
      "Harborline Weather Rain & Lightning",
      "Rain totals, current rain intensity, and local lightning readings.",
    ],
    [
      "harborline-weather-history",
      History,
      "Harborline Weather History",
      "Historical station readings with selectable measurement and time range.",
    ],
    [
      "harborline-weather-forecast",
      Forecast,
      "Harborline Weather Forecast",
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
        name,
        description,
        preview: true,
      });
    }
  }
}
