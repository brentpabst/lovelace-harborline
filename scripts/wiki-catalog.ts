/** Public documentation metadata. Examples are deliberately fictional. */
type Config = Record<string, unknown>;
type DocCard = {
  tag: string;
  name: string;
  group: string;
  description: string;
  notes: string[];
  examples: {
    label: string;
    config: Config;
    scenario?: "active" | "idle" | "delayed";
  }[];
  alias?: Record<string, string>;
};
const id = (domain: string, name: string) =>
  domain + ".harborline_example_" + name;
const device = (name: string) => "harborline_example_" + name + "_device";
const weather = id("weather", "forecast");
const anchor = id("sensor", "station_temperature");
const station = {
  station_device: device("station"),
  station_status_device: device("station_status"),
  binary_entities: {
    data_available: id("binary_sensor", "station_data"),
    is_raining: id("binary_sensor", "station_rain"),
    is_freezing: id("binary_sensor", "station_freezing"),
    is_lightning: id("binary_sensor", "station_lightning"),
  },
  entities: {
    temperature: anchor,
    wind_speed: id("sensor", "wind_speed"),
    wind_gust: id("sensor", "wind_gust"),
    wind_lull: id("sensor", "wind_lull"),
    wind_direction: id("sensor", "wind_direction"),
    wind_cardinal: id("sensor", "wind_cardinal"),
    humidity: id("sensor", "humidity"),
    dew_point: id("sensor", "dew_point"),
    sea_level_pressure: id("sensor", "pressure"),
    uv_index: id("sensor", "uv_index"),
    solar_radiation: id("sensor", "solar"),
    illuminance: id("sensor", "light"),
    cloud_base: id("sensor", "cloud_base"),
    precipitation_rate: id("sensor", "rain_rate"),
    precipitation_today: id("sensor", "rain_today"),
    precipitation_yesterday: id("sensor", "rain_yesterday"),
    battery: id("sensor", "station_battery"),
    lightning_strikes_last_hour: id("sensor", "lightning_hour"),
    lightning_strikes_last_3_hours: id("sensor", "lightning_3h"),
    distance_last_lightning_strike: id("sensor", "lightning_distance"),
    time_of_last_lightning_strike: id("sensor", "lightning_time"),
  },
};
const weatherConfig = {
  entity: weather,
  ...station,
  sun_entity: id("sun", "daylight"),
};
const activity = {
  sources: [
    {
      device: device("entry"),
      entity: id("binary_sensor", "contact"),
      role: "door",
      label: "Demo entry",
    },
  ],
  range_hours: 24,
};
const alarm = id("alarm_control_panel", "panel");
const groups = {
  locks: [
    { device: device("lock"), entity: id("lock", "entry"), name: "Demo lock" },
  ],
  doors: [
    {
      device: device("entry"),
      entity: id("binary_sensor", "contact"),
      name: "Demo entry",
    },
  ],
  windows: [
    {
      device: device("window"),
      entity: id("binary_sensor", "window"),
      name: "Demo window",
    },
  ],
};
const secure = {
  alarm_device: device("alarm"),
  alarm,
  groups,
  read_only: true,
};
const team = { entity: id("sensor", "scoreboard") };
const shape = (
  name: string,
  config: Config,
  scenario?: "active" | "idle" | "delayed",
) => ({ label: name, config, ...(scenario ? { scenario } : {}) });
const card = (
  tag: string,
  name: string,
  group: string,
  description: string,
  notes: string[],
  examples: DocCard["examples"],
  alias?: DocCard["alias"],
): DocCard => ({
  tag: "harborline-" + tag,
  name,
  group,
  description,
  notes,
  examples,
  ...(alias ? { alias } : {}),
});
const weatherNotes = [
  "Select a Home Assistant weather entity for conditions and a local station device for additional readings; use a separate forecast entity only if the provider differs. The visual editor resolves unambiguous compatible device roles; use explicit overrides only when needed. Forecasts require the provider to supply the requested period.",
  "Individual local-station readings override/fill weather data. Displayed units come from the selected entity; unavailable readings stay unavailable rather than becoming zero.",
  "Weather visuals depend on supplied data. Weather cards never change equipment.",
  "With a known supported unit, wind less than 3 knots (or its exact equivalent in mph, km/h or m/s) is Calm; exactly 3 knots is not calm. Unknown or invalid readings are never treated as calm. Direction is hidden only for calm wind. On the Wind card the bearing is displayed beneath the compass, not appended redundantly to speed.",
];
const stations = [
  "Choose a weather station device first. A uniquely compatible registry sensor is discovered without saving guessed entity IDs. Optional explicit entities and binary_entities override the derived readings; the advanced example shows those mappings. WeatherFlow Forecast can resolve binary roles on its verified companion registry device; ambiguous or missing roles remain unavailable. A separate station_status_device explicitly selects the status scope.",
  "Legacy station_entity still identifies its own valid reading or registry device, but no longer fabricates sibling IDs from a suffix. If a device exposes multiple compatible readings or registry metadata is missing, leave the role unavailable or choose an explicit override. This does not install a station integration.",
];
const controlNotes = [
  "Start with read_only: true. Device selection discovers a uniquely compatible monitored entity, but security control commands require deliberate same-device actuator overrides plus availability, capabilities and confirmation. Unsupported controls are not offered.",
  "Locks require confirmation and recheck explicitly paired contact and sensor health before dispatch; ambiguous, open or unavailable contact guards block the command. Cover closing requires an explicitly configured obstruction sensor with a known clear state. Never substitute a sensor for an obstruction guard or infer a garage lock.",
  "Alarm commands use Home Assistant's native PIN UI when supported. The card does not store or infer a PIN.",
];
export const wikiCards: DocCard[] = [
  card(
    "card",
    "Harborline Card",
    "Layout and Home",
    "A reusable surface for a native or installed third-party Lovelace card.",
    [
      "Choose a title, optional details/icon and the nested card configuration. The nested card owns its controls and data; the shell does not execute service calls or toggle entities.",
      "Supported native child types are Tile, Button, Markdown, Entities, Entity, History Graph, Statistic, Sensor and Gauge. Installed custom child cards are optional; Harborline children are rejected to avoid recursion. This does not install any dependency.",
      "The default padded content inset is suitable for most controls. Full-bleed retains header padding but extends the child to the shell edges. For example, Mini Graph Card can be installed separately and configured with group: false. See the [embedded-card guide](https://github.com/brentpabst/lovelace-harborline/blob/main/docs/embedded-card.md) for the full example. If a child cannot load, the shell preserves its header and shows unavailable_text.",
      "Configure the optional drawer to show a nested Lovelace card. An optional compact trigger uses the drawer icon and shared theme controls. See the [configurable drawer guide](https://github.com/brentpabst/lovelace-harborline/blob/main/docs/configurable-drawer.md).",
      "Use details_entity for native more-info, or tap_action for same-origin navigation, more-info, or none; show_chevron: false places the action on the title. Critical-action confirmations belong to the child. The editor accepts the nested YAML object, not the child’s own visual editor.",
    ],
    [
      shape("Native tile", {
        title: "Room temperature",
        details: "Current reading",
        icon: "mdi:thermometer",
        details_entity: id("sensor", "station_temperature"),
        card: {
          type: "tile",
          entity: id("sensor", "station_temperature"),
          name: "Demo room",
          icon: "mdi:thermometer",
          state_content: ["state"],
          tap_action: { action: "more-info" },
        },
      }),
      shape("Missing optional child", {
        title: "Temperature trend",
        details: "Last 24 hours",
        content_inset: "full-bleed",
        unavailable_text: "Trend chart unavailable",
        card: {
          type: "custom:mini-graph-card",
          entities: [id("sensor", "station_temperature")],
        },
      }),
    ],
  ),
  card(
    "page-heading",
    "Page heading",
    "Layout and Home",
    "Reusable view heading with optional clock, greeting, and native status/action slots.",
    [
      "Use the same heading on different views. Omit clock for a title-only heading; add clock.greeting to enable the clock and greeting. Title and subtitle are plain text.",
      "Optional status_items renders read-only binary status and entity value readouts inline; unavailable or unknown values remain unavailable. Optional slots.status accepts a native Tile or Mushroom Entity Card. slots.actions accepts a native Button or Harborline Security Timeline. More-info, navigation and none are supported native actions; choose a fallback native child or a subdued fallback label if an optional resource is unavailable.",
      "Use an optional drawer, its themed filled or inline trigger, a native action, or a direct URL fragment to open more content without another grid card. See the [drawer guide](https://github.com/brentpabst/lovelace-harborline/blob/main/docs/configurable-drawer.md).",
      "Mushroom is optional; install only the chosen external card. Do not install a second Harborline resource for an already registered timeline.",
    ],
    [
      shape("Title", { title: "Weather" }),
      shape("Clock", {
        title: "Home",
        clock: { greeting: true, sun_entity: id("sun", "daylight") },
      }),
      shape("Nested status and action", {
        title: "Security",
        slots: {
          status: {
            type: "tile",
            entity: id("sensor", "station_battery"),
            name: "Demo station battery",
            tap_action: { action: "more-info" },
          },
          actions: { type: "custom:harborline-security-timeline", ...activity },
        },
      }),
    ],
  ),
  card(
    "ui-home-calendar",
    "Calendar",
    "Layout and Home",
    "Coming-up calendar summary with grouped event dates and a larger agenda drawer.",
    [
      "Select one or more HA calendar entities; choose ordered rows for optional names and colors. The single entity field is the fallback when entities is empty.",
      "days_to_show determines the queried agenda horizon (default 14 days); preview_days controls visible dates in the compact card (default 3 days). The drawer preserves full event grouping. All-day events do not require times.",
      "Global show_time and show_location are opt-out defaults; per-calendar booleans override them. Only configured calendar data is read. Do not include private calendars or event text in shared YAML/screenshots.",
    ],
    [
      shape("Calendar", {
        title: "Coming up",
        entities: [
          {
            entity: id("calendar", "events"),
            name: "Demo calendar",
            color: "#2f6894",
            show_time: true,
            show_location: false,
          },
        ],
        days_to_show: 7,
        whole_card_action: true,
      }),
    ],
  ),
  card(
    "ui-home-assist",
    "Assist",
    "Layout and Home",
    "Compact launcher for Home Assistant's native voice Assist.",
    [
      "Choose a supported Assist pipeline (preferred uses HA's preferred pipeline) and whether to start listening when opened.",
      "Voice permissions, providers and Assist pipeline setup belong to Home Assistant; the card does not install or configure them. The example does not activate listening.",
    ],
    [
      shape("Assist", {
        title: "Assist",
        pipeline_id: "preferred",
        start_listening: false,
      }),
    ],
  ),
  card(
    "ui-home-desktop-climate",
    "Climate zones",
    "Layout and Home",
    "Multi-zone thermostat readings, setpoints and HVAC modes.",
    [
      "Add one or more climate zone rows, select a thermostat device per row, and verify the unique climate entity. An explicit entity override is available; controls must still belong to the selected device. Each label is optional.",
      "Mode and temperature support depend on HA capabilities. Unavailable or unknown values remain unavailable; the UI avoids inventing capabilities. A native Tile is a suitable alternative for a single thermostat or compact layouts.",
    ],
    [
      shape("Climate", {
        title: "Climate",
        zones: [
          {
            device: device("studio"),
            entity: id("climate", "studio"),
            label: "Demo studio",
          },
          {
            device: device("upper"),
            entity: id("climate", "upper"),
            label: "Demo upper level",
          },
          {
            device: device("garage"),
            entity: id("climate", "garage"),
            label: "Demo garage",
          },
        ],
      }),
    ],
  ),
  card(
    "ui-home-security",
    "Security summary",
    "Security",
    "Compact or full summary of configured alarm, doors, windows and locks.",
    controlNotes,
    [
      shape("Summary", { title: "Security", ...secure, compact: false }),
      shape("Compact", { title: "Security", ...secure, compact: true }),
    ],
  ),
  card(
    "ui-security-alarm-panel",
    "Alarm panel",
    "Security",
    "Dedicated status panel for a configured alarm and supported native keypad.",
    controlNotes,
    [shape("Alarm", { title: "Alarm", ...secure })],
  ),
  card(
    "ui-security-entry-points",
    "Entry points",
    "Security",
    "Grouped exterior entry states with attention filtering and guarded actions.",
    controlNotes,
    [
      shape("Entries", {
        title: "Entry points",
        groups,
        read_only: true,
        default_filter: "all",
      }),
    ],
  ),
  card(
    "security-timeline",
    "Security activity",
    "Security",
    "Read-only, filtered Recorder timeline with event detail drawer.",
    [
      "Choose an event role first and then a source device or explicit entity override for each row. Only uniquely compatible roles are resolved, and the Recorder query is scoped to resolved IDs; optional labels and points describe event grouping.",
      "range_hours supports 6, 12, 24 or 48 hours (default 24). page_size controls lazy loading (4–30, default 12). Recorder retention and source history determine available events; no events or unavailable is not evidence of a secure home.",
    ],
    [shape("Timeline", { title: "Recent activity", ...activity })],
  ),
  card(
    "security-cameras",
    "Security cameras",
    "Security",
    "Multi-camera selector with optional automatic motion/detection priority.",
    [
      "Add ordered camera device rows (legacy string entity IDs also work). A unique camera is resolved from its device; explicit entity and signal overrides remain available. Per camera you may add motion sensors and detection sources. Priority ring is preferred to regular detections; labels customize event types.",
      "auto_select defaults on. Manual selection and Resume automatic controls affect the displayed feed only, not hardware. event_hold_seconds is bounded from 5–300 seconds and defaults to 40.",
      "Camera stream availability, stream codecs and authorization are HA/provider/browser concerns. Missing integrations or unsupported playback produce the unavailable view; no credentials or camera URLs are required here.",
    ],
    [
      shape("Cameras", {
        title: "Demo cameras",
        cameras: [
          {
            device: device("camera"),
            entity: id("camera", "optional"),
            name: "Demonstration camera",
            motion: [id("binary_sensor", "motion")],
            detections: [
              {
                entity: id("event", "detection"),
                label: "Detection",
                priority: "detection",
              },
            ],
          },
        ],
        auto_select: false,
      }),
    ],
  ),
  card(
    "ui-home-weather",
    "Current Weather",
    "Weather",
    "Current conditions, brief outlook and optional local-station readings with compact mode.",
    weatherNotes,
    [
      shape("Current Weather", weatherConfig),
      shape("Compact", { ...weatherConfig, compact: true }),
    ],
  ),
  card(
    "ui-station-local",
    "Station conditions",
    "Weather",
    "Current weather with detailed station readings, including humidity and pressure.",
    [
      ...weatherNotes,
      ...stations,
      "Humidity, dew point and sea-level pressure are text-only by default. Enable Show metric icons (show_metric_icons: true) in the visual editor for optional decorative icons; the same readings, units and pressure trend are retained.",
    ],
    [shape("Station conditions", weatherConfig)],
  ),
  card(
    "weather-trend",
    "Weather trend",
    "Weather",
    "Wind/compass or sky and solar trend, selected by presentation.",
    [
      ...stations,
      "Use presentation: wind for speed and direction, with Lull, Gust and Max Gust (today’s maximum) displayed in that order, or presentation: sky for UV, solar and daylight data. The history mini-chart retains numeric readings even when the current wind display says Calm; it depends on Recorder availability.",
    ],
    [
      shape("Wind", { presentation: "wind", ...station }),
      shape("Sky", {
        presentation: "sky",
        ...station,
        sun_entity: id("sun", "daylight"),
      }),
    ],
  ),
  card(
    "ui-station-forecast",
    "Station forecast",
    "Weather",
    "Dedicated hourly or daily forecast from an HA weather provider.",
    [
      "Select a weather source with forecast support. period defaults to daily; choose hourly for short-range conditions. forecast_entity may override the forecast source; no forecast is synthesized if the provider is unavailable.",
    ],
    [
      shape("Hourly", { entity: weather, period: "hourly" }),
      shape("Daily", { entity: weather, period: "daily" }),
    ],
  ),
  card(
    "ui-station-rain",
    "Rain and lightning",
    "Weather",
    "Local rainfall, rain rate and lightning observations.",
    [
      ...stations,
      "This card shows local measurements, not official warnings. Use Weather alerts for configured warnings. Historical graphs rely on Recorder.",
    ],
    [shape("Rain and lightning", station)],
  ),
  card(
    "ui-station-history",
    "Station history",
    "Weather",
    "Station metric history and chart interaction.",
    [
      ...stations,
      "History is retrieved through Home Assistant Recorder; disabled logging, permissions or unavailable readings can result in an empty graph.",
    ],
    [shape("History", station)],
  ),
  card(
    "ui-station-camera",
    "Station camera",
    "Weather",
    "Single camera preview for a configured HA camera.",
    [
      "Choose the camera device or explicit camera entity; this card uses native HA playback and its own unavailable fallback. It does not supply an external camera feed or fetch private camera URLs.",
    ],
    [
      shape("Station camera", {
        title: "Demo camera",
        device: device("camera"),
        entity: id("camera", "optional"),
      }),
    ],
  ),
  card(
    "ui-home-weather-alert-banner",
    "Weather alerts",
    "Weather",
    "Conditional banner for a configured alert feed and/or local lightning observations.",
    [
      "Choose an independent alert feed sensor (NWS-style alert attributes) and/or a local weather station or station-status device for lightning. Optional explicit lightning/last-strike/distance overrides remain available. It is hidden when there is no warning, not an always-visible card.",
      "Alerts are displayed from the provider's state. This card does not send notifications, determine personal location, or replace official weather warning services.",
    ],
    [
      shape("Alert", {
        nws: id("sensor", "alert_feed"),
        is_lightning: id("binary_sensor", "lightning"),
      }),
    ],
  ),
  card(
    "ui-home-team-tracker",
    "Team tracker",
    "Sports",
    "Compact Team Tracker game-state pill with game details.",
    [
      "Requires a configured sensor with compatible Team Tracker attributes. Logos, matchup, clocks and details come from the feed; no extra score fetching occurs. start_row requests a row break in a native Sections composition.",
      "team_colors and optional explicit color_overrides control accent colors. The stored overrides are a map keyed by uppercase team abbreviation, while the visual editor presents rows.",
    ],
    [shape("Compact team", { ...team, team_colors: true })],
  ),
  card(
    "ui-home-team-scoreboard",
    "Team scoreboard",
    "Sports",
    "Full-size game scoreboard with optional game details drawer.",
    [
      "Requires the same compatible Team Tracker sensor as the compact pill. The card does not install the feed. Artwork and watch links depend on the configured feed and supported origins.",
      "show_details toggles the supplemental display; team_colors and color_overrides adjust accent colors. The visual editor presents map entries as rows.",
    ],
    [shape("Scoreboard", { title: "Demo game", ...team, show_details: true })],
  ),
  card(
    "appliance-cycle-card",
    "Appliance cycle",
    "Appliances",
    "One reusable card for washers, dryers and dishwashers, with progress and detail/history views.",
    [
      "Choose kind first (washer, dryer or dishwasher) and then the appliance device. Uniquely compatible status/phase/program/time readings are derived; optional explicit mappings override them. Entity-only Miele dishwasher configurations also discover compatible, unique read-only consumables on the verified status device; explicit supplies take priority, and controls are never inferred. Availability varies by integration. Unknown phases and inactive cycles are not fabricated.",
      "Optional remote controls must be explicitly selected and remain subject to availability, capability and confirmation checks. Switching device or kind invalidates earlier remote setup; omit controls for read-only use and do not guess command button IDs. Dishwasher supply mappings are optional.",
      "Completion and history require the appropriate status and Recorder data. After a detected completion, Done is held for up to 30 minutes; the washer delayed-start state shows available schedule and settings without claiming an active countdown. No notification or automation is installed by this card.",
    ],
    ["washer", "dryer", "dishwasher"].flatMap((kind) => {
      const config = {
        kind,
        device: device(kind),
        title: "Demo " + kind,
        entity: id("sensor", kind),
        phase_entity: id("sensor", kind + "_phase"),
        program_entity: id("sensor", kind + "_program"),
        ...(kind === "dishwasher"
          ? {
              start_entity: id("sensor", "dishwasher_start"),
              end_entity: id("sensor", "dishwasher_end"),
              remaining_entity: id("sensor", "dishwasher_remaining"),
              supplies: {
                rinse_aid: id("sensor", "rinse_aid"),
                powerdisk: id("sensor", "powerdisk"),
              },
            }
          : { completed_entity: id("binary_sensor", kind + "_completed") }),
      };
      const name = kind[0].toUpperCase() + kind.slice(1);
      return [
        shape(name, config),
        shape(name + " idle", config, "idle"),
        ...(kind === "washer"
          ? [shape("Washer delayed", config, "delayed")]
          : []),
      ];
    }),
  ),
  card(
    "ui-live-heading",
    "Legacy live heading",
    "Compatibility",
    "Older Home heading with clock and greeting.",
    [
      "Prefer Page heading with clock configuration for new dashboards. Retains legacy YAML.",
    ],
    [
      shape("Legacy heading", {
        title: "Home",
        sun_entity: id("sun", "daylight"),
      }),
    ],
  ),
  card(
    "ui-home-section-title",
    "Legacy section title",
    "Compatibility",
    "Older section-title component.",
    [
      "Use Home Assistant's native Heading or the shared Page heading for new layouts.",
    ],
    [
      shape("Legacy section", {
        title: "Section title",
        subtitle: "Demo section",
      }),
    ],
  ),
  card(
    "ui-station-heading",
    "Legacy station heading",
    "Compatibility",
    "Older Weather title and optional station health readout.",
    [
      ...stations,
      "For new dashboards use Page heading and its native status slot instead of a special page-level card.",
    ],
    [shape("Legacy station", { title: "Weather", ...station })],
  ),
  card(
    "ui-security-navigation",
    "Legacy security navigation",
    "Compatibility",
    "Older Security heading and nested activity launcher.",
    [
      "Use shared Page heading with an optional action slot for new layouts. Legacy nested activity configuration is preserved.",
    ],
    [
      shape("Legacy security", {
        activity: { type: "custom:harborline-security-timeline", ...activity },
      }),
    ],
  ),
  card(
    "page",
    "Legacy page presentation",
    "Compatibility",
    "Compatibility wrapper for older Home, Security, Weather, Appliances and Section headings.",
    [
      "Set presentation first. Remaining configuration belongs to the selected concrete card. Prefer the shared Page heading for new use.",
    ],
    [
      shape("Home", { presentation: "home", title: "Home" }),
      shape("Security", {
        presentation: "security",
        activity: { type: "custom:harborline-security-timeline", ...activity },
      }),
      shape("Weather", {
        presentation: "weather",
        title: "Weather",
        ...station,
      }),
      shape("Appliances", { presentation: "appliances", title: "Appliances" }),
      shape("Section", { presentation: "section", title: "Section title" }),
    ],
    {
      home: "harborline-ui-live-heading",
      security: "harborline-ui-security-navigation",
      weather: "harborline-ui-station-heading",
      appliances: "harborline-page-heading",
      section: "harborline-ui-home-section-title",
    },
  ),
  card(
    "weather-feature",
    "Weather presentation",
    "Compatibility",
    "Suite wrapper selecting Glimpse or Local weather.",
    [
      "Choose presentation first. Direct Current Weather and Station conditions cards are preferred for independent installation.",
    ],
    [
      shape("Glimpse", { presentation: "glimpse", ...weatherConfig }),
      shape("Local", { presentation: "local", ...weatherConfig }),
    ],
    {
      glimpse: "harborline-ui-home-weather",
      local: "harborline-ui-station-local",
    },
  ),
  card(
    "hockey-feature",
    "Team presentation",
    "Compatibility",
    "Suite wrapper selecting compact Pill or full Card.",
    [
      "Choose presentation first; remaining fields follow the selected Team Tracker presentation. Use a direct card for independent installation.",
    ],
    [
      shape("Pill", { presentation: "pill", ...team }),
      shape("Card", { presentation: "card", ...team }),
    ],
    {
      pill: "harborline-ui-home-team-tracker",
      card: "harborline-ui-home-team-scoreboard",
    },
  ),
];
export function wikiImageKey(tag: string, label: string) {
  return (
    tag.replace(/^harborline-/, "") +
    "-" +
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
  );
}

/** Short device-first examples are distinct from fully explicit illustration bindings. */
export const deviceQuickExamples: Record<
  string,
  { label: string; config: Config }[]
> = Object.fromEntries(
  Object.entries({
    "ui-home-weather": [{ entity: weather, station_device: device("station") }],
    "ui-station-local": [
      { entity: weather, station_device: device("station") },
    ],
    "ui-station-history": [{ station_device: device("station") }],
    "ui-station-rain": [{ station_device: device("station") }],
    "ui-station-heading": [{ station_device: device("station") }],
    "weather-trend": [
      { presentation: "wind", station_device: device("station") },
      {
        presentation: "sky",
        station_device: device("station"),
        sun_entity: id("sun", "daylight"),
      },
    ],
    "ui-station-camera": [{ device: device("camera") }],
    "ui-home-desktop-climate": [{ zones: [{ device: device("studio") }] }],
    "ui-security-alarm-panel": [
      { alarm_device: device("alarm"), read_only: true },
    ],
    "ui-home-security": [
      {
        alarm_device: device("alarm"),
        groups: {
          locks: [{ device: device("lock") }],
          doors: [{ device: device("entry") }],
          windows: [{ device: device("window") }],
        },
        read_only: true,
      },
    ],
    "ui-security-entry-points": [
      {
        groups: {
          locks: [{ device: device("lock") }],
          doors: [{ device: device("entry") }],
        },
        read_only: true,
      },
    ],
    "security-cameras": [{ cameras: [{ device: device("camera") }] }],
    "security-timeline": [
      { sources: [{ role: "door", device: device("entry") }] },
    ],
    "appliance-cycle-card": ["washer", "dryer", "dishwasher"].map((kind) => ({
      kind,
      device: device(kind),
    })),
    "weather-feature": [
      {
        presentation: "glimpse",
        entity: weather,
        station_device: device("station"),
      },
      {
        presentation: "local",
        entity: weather,
        station_device: device("station"),
      },
    ],
  }).map(([tag, examples]) => [
    "harborline-" + tag,
    examples.map((config) => {
      const variant =
        (config as Config).kind ?? (config as Config).presentation;
      return {
        label:
          typeof variant === "string"
            ? variant[0].toUpperCase() +
              variant.slice(1) +
              " device-first quick setup"
            : "Device-first quick setup",
        config,
      };
    }),
  ]),
);

/** Use genuine Lovelace-native context for the two scenes with native Tile children. */
export function nativeWikiViews() {
  const generic = wikiCards
    .find((card) => card.tag === "harborline-card")!
    .examples.find((example) => example.label === "Native tile")!;
  const heading = wikiCards
    .find((card) => card.tag === "harborline-page-heading")!
    .examples.find((example) => example.label === "Nested status and action")!;
  return [
    {
      type: "panel",
      path: "wiki-native-tile",
      title: "Synthetic tile",
      subview: true,
      cards: [{ type: "custom:harborline-card", ...generic.config }],
    },
    {
      type: "panel",
      path: "wiki-native-heading",
      title: "Synthetic heading",
      subview: true,
      cards: [{ type: "custom:harborline-page-heading", ...heading.config }],
    },
  ];
}
