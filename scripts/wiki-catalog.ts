import { calendarChild, calendarDrawer } from "./calendar-child.ts";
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
  entities: {
    ...station.entities,
    pressure_trend: id("sensor", "pressure_trend"),
  },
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
  "Start with one Home Assistant weather entity for conditions and forecast, or one compatible local station device for a station-only view. Advanced sources expose optional additional providers and a single override per local reading or status. Use a separate forecast entity only if the provider differs. The visual editor resolves unambiguous compatible device roles; use explicit overrides only when needed. Forecasts require the provider to supply the requested period.",
  "Individual local-station readings override/fill weather data. Displayed units come from the selected entity; unavailable readings stay unavailable rather than becoming zero.",
  "Weather visuals depend on supplied data. Weather cards never change equipment.",
  "With a known supported unit, wind less than 1 knot (or its exact equivalent in mph, km/h or m/s) is Calm; exactly 1 knot is not calm. Unknown or invalid readings are never treated as calm. Direction is hidden only for calm wind. On the Wind card the bearing is displayed beneath the compass, not appended redundantly to speed.",
];
const stations = [
  "Choose a weather station device first, or use explicit readings in Advanced station assignments. A uniquely compatible registry sensor is discovered without saving guessed entity IDs. Optional explicit entities and binary_entities override the derived readings; the advanced example shows those mappings. WeatherFlow Forecast can resolve binary roles on its verified companion registry device; ambiguous or missing roles remain unavailable. A separate station_status_device explicitly selects the status scope.",
  "Legacy station_entity still identifies its own valid reading or registry device, but no longer fabricates sibling IDs from a suffix. If a device exposes multiple compatible readings or registry metadata is missing, leave the role unavailable or choose an explicit override. This does not install a station integration.",
];
const controlNotes = [
  "Choose an alarm device for monitoring (optional for entry-only summaries) and one compatible physical device per lock, door or window. Use Advanced for a manual alarm entity or optional explicit command settings; entry rows include optional override and guard mappings. Device selection alone never grants security commands: explicit same-device actuator bindings, availability, capabilities and confirmation remain required. Unsupported controls are not offered.",
  "Locks require confirmation and recheck explicitly paired contact and sensor health before dispatch; ambiguous, open or unavailable contact guards block the command. Cover closing requires an explicitly configured obstruction sensor with a known clear state. Never substitute a sensor for an obstruction guard or infer a garage lock.",
  "Alarm commands use Home Assistant's native PIN UI when supported. The card does not store or infer a PIN.",
];
export const wikiCards: DocCard[] = [
  card(
    "card",
    "Harborline Card",
    "Layout and Home",
    "A reusable standard, accent, or pill surface for native and supported installed cards.",
    [
      "Choose a surface and optional title. A static card requires no entity or child. Supply details/icon or a pill content entity only where useful; nested cards, wider presentation and drawers are optional editor sections. The child owns its controls and data; the shell does not execute service calls or toggle entities.",
      "Supported native child types include Picture Entity, Tile, Button, Markdown, Entities, Entity, History Graph, Statistic, Sensor, Gauge and native vertical/horizontal stacks, grids and conditionals. Installed custom child cards are optional, including Calendar Card Pro for the accent calendar; Harborline children are rejected in the ordinary nested card slot to avoid recursion. Optional wide_card on a generic pill can mount a registered native/custom leaf without an extra surface. Configure a full presentation explicitly; generic wrapper/header recursion remains blocked. This does not install any dependency.",
      "The default padded content inset is suitable for most controls. Full-bleed retains header padding but extends the child to the shell edges. For example, Mini Graph Card can be installed separately and configured with group: false. See the [embedded-card guide](https://github.com/brentpabst/lovelace-harborline/blob/main/docs/embedded-card.md) for the full example. If a child cannot load, the shell preserves its header and shows unavailable_text.",
      "Opt in to native_controls for shared theme-owned native tile, selector and divider appearance without per-dashboard styling. Optional harborline_presentation on native tiles supports read-only, features-only and inline; these compact variants require explicitly inactive tile/icon actions and compatible features. Native actions and confirmation are unchanged. A static standard or pill shell can use tone: info, success, warning or danger (neutral by default).",
      "Optional water conditions adds a read-only entity-driven temperature hero above standard/accent content; temperature is the only required source. Native HA template attributes or advanced entity overrides provide circulation, confirmed heating, status and estimate. No equipment control or estimation logic runs in the card.",
      "Configure the optional drawer to show a native, installed custom or registered Harborline leaf card. Generic Card and Header wrappers are rejected to avoid recursion. A feature child can retain its ordinary controls and safeguards. An optional compact trigger uses the drawer icon and shared theme controls. See the [configurable drawer guide](https://github.com/brentpabst/lovelace-harborline/blob/main/docs/configurable-drawer.md).",
      "Bind pill_entity to a native HA template/helper entity: its state is subtitle; optional title, icon, compact_subtitle, tone, badge and logos attributes are generic presentation. Two paired logos follow title-label order and may specify exact label; the configured leading icon retains standard spacing and each image has a 5px gap before its label, with 4px margins on either side of the matchup separator. Narrow paired titles can wrap rather than clip; compact_subtitle retains full state access. wide_card mounts one full child above compact_max_width (default 280px), falling back to the pill if unavailable.",
      "Choose tap_action for native Assist, same-origin navigation, more-info, or none; the editor displays only the chosen action's relevant inputs. Existing details_entity remains a legacy more-info fallback. Explicit actions take precedence over whole-card drawer activation. Advanced show_chevron: false places the action on the title. Critical-action confirmations belong to the child. The editor accepts the nested YAML object, not the child’s own visual editor.",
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
      shape("Water conditions", {
        title: "Water Conditions",
        water_conditions: {
          temperature_entity: id("sensor", "water_temperature"),
        },
      }),
      shape("Assist pill", {
        variant: "pill",
        title: "Assist",
        details: "Open Home Assistant Assist",
        icon: "mdi:microphone",
        tap_action: {
          action: "assist",
          pipeline_id: "preferred",
          start_listening: false,
        },
      }),
      shape("Paired-logo pill", {
        variant: "pill",
        title: "Matchup",
        icon: "mdi:hockey-puck",
        pill_entity: id("sensor", "matchup_pill"),
        tap_action: {
          action: "more-info",
          entity: id("sensor", "matchup_pill"),
        },
      }),
      shape("Accent calendar", {
        variant: "accent",
        title: "Coming up",
        details: "Family calendar",
        whole_card_action: true,
        unavailable_text: "Calendar Card Pro unavailable",
        card: calendarChild({ entity: id("calendar", "events") }),
        drawer: calendarDrawer(
          { entity: id("calendar", "events") },
          "wiki-calendar",
          "Calendar",
          "Calendar Card Pro unavailable",
        ),
      }),
      shape("Native camera", {
        title: "Station camera",
        content_inset: "full-bleed",
        compact_media: { aspect_ratio: "4:3" },
        card: {
          type: "picture-entity",
          entity: id("camera", "station_unavailable"),
          show_name: false,
          show_state: false,
          camera_view: "live",
          aspect_ratio: "1.1:1",
          fit_mode: "cover",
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
    "header",
    "Harborline Header",
    "Layout and Home",
    "Reusable view heading with optional clock, greeting, and native status/action slots.",
    [
      "Start with an optional title and subtitle, or enable the optional Clock and greeting section without selecting an entity. Inline readouts, nested status/action cards, drawer and advanced layout are optional editor sections. Configure a nested child type first; its fallback options appear only after selection. Title and subtitle are plain text.",
      "Optional status_items renders read-only binary status and entity value readouts inline; unavailable or unknown values remain unavailable. For a value item, precision is optional (0–6 decimal places); omit it to preserve the raw state. A suffix adds a descriptor after the value and unit: precision: 0 and suffix: battery displays 57.0% as 57% battery. The descriptor names an unavailable value if no label is supplied. For binary status, color_state: true opts into the same semantic on/off colors as the status dot; omit to keep the muted label. Binary show_when can be always (default), on, off or unavailable (including unknown); the strip collapses if all items are hidden. Plain desktop headings can set status_alignment: baseline to align their status text with the title baseline; center is the existing default, and rich clock headings and mobile reflow are unchanged. Optional slots.status accepts a native Tile or Mushroom Entity Card. slots.actions accepts a native Button or Harborline Security Timeline. More-info, navigation and none are supported native actions; choose a fallback native child or a subdued fallback label if an optional resource is unavailable.",
      "Use an optional drawer with a native, installed custom or registered Harborline leaf child, its themed filled or inline trigger, a native action, or a direct URL fragment to open more content without another grid card. Generic Card and Header wrappers are rejected as drawer children. A rich clock heading spaces a visible inline trigger as supporting content. See the [drawer guide](https://github.com/brentpabst/lovelace-harborline/blob/main/docs/configurable-drawer.md).",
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
    "climate",
    "Harborline Climate",
    "Layout and Home",
    "Multi-zone thermostat readings, setpoints and HVAC modes.",
    [
      "Minimum to get started: add one or more thermostat zones, choosing a compatible device or an explicit climate entity per row. A unique device thermostat is discovered automatically; ambiguous devices need an explicit entity override. Controls must still belong to the selected device. Display labels default to the entity friendly name; the card title and labels are optional.",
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
    "tv",
    "Harborline TV",
    "Layout and Home",
    "Compact television status with power, volume, input, and playback controls.",
    [
      "Choose a television device or an explicit media_player entity. A unique player on the device is discovered automatically; ambiguous devices need an explicit entity override. Controls must still belong to the selected device. Supplemental power switches or buttons are optional when turn on or off is not advertised.",
      "Every control follows supported_features, source lists and availability from Home Assistant. Unsupported commands stay hidden or disabled; unavailable values are not invented.",
    ],
    [
      shape("Television", {
        title: "Television",
        entity: id("media_player", "living"),
      }),
      shape("Minimal", {
        entity: id("media_player", "bedroom"),
        show_details: false,
      }),
    ],
  ),
  card(
    "security-summary",
    "Harborline Security Summary",
    "Security",
    "Compact or full summary of configured alarm, doors, windows and locks.",
    controlNotes,
    [
      shape("Summary", { title: "Security", ...secure, compact: false }),
      shape("Compact", { title: "Security", ...secure, compact: true }),
    ],
  ),
  card(
    "security-alarm",
    "Harborline Security Alarm",
    "Security",
    "Dedicated status panel for a configured alarm and supported native keypad.",
    controlNotes,
    [shape("Alarm", { title: "Alarm", ...secure })],
  ),
  card(
    "security-entry",
    "Harborline Security Entry Points",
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
    "Harborline Security Timeline",
    "Security",
    "Read-only, filtered Recorder timeline with event detail drawer.",
    [
      "Choose one physical device or explicit entity for each source row. A single uniquely compatible role/entity pair is inferred; choose a role and/or entity override when ambiguous. Recorder queries are scoped to resolved IDs; optional labels (defaulting to the entity name) and points describe event grouping. Page size and history range are Advanced options.",
      "range_hours supports 6, 12, 24 or 48 hours (default 24). page_size controls lazy loading (4–30, default 12). Recorder retention and source history determine available events; no events or unavailable is not evidence of a secure home.",
    ],
    [shape("Timeline", { title: "Recent activity", ...activity })],
  ),
  card(
    "security-cameras",
    "Harborline Security Cameras",
    "Security",
    "Multi-camera selector with optional automatic motion/detection priority.",
    [
      "Add ordered camera device rows (legacy string entity IDs also work). A unique camera is resolved from its device; explicit entity and signal overrides remain available. Per camera you may add motion sensors and detection sources. Priority ring is preferred to regular detections; labels customize event types.",
      "auto_select defaults on and prioritizes rings, then detections, then motion. Manual selection and Resume automatic controls affect the displayed feed only, not hardware. The Advanced hold time is shown only with automatic selection; event_hold_seconds is bounded from 5–300 seconds and defaults to 40.",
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
    "weather",
    "Harborline Weather",
    "Weather",
    "Current conditions and local-station readings in one card, with independently configured outlook, attributes and contextual rain status.",
    [
      ...weatherNotes,
      "Optional alerts_drawer_id (for example weather-alerts) enables a URL fragment on this Current Weather card: /lovelace/weather#weather-alerts opens the existing alert details once an actual alert is available. Use one unique ID per view. It is independent of show_details; closing clears only the matching fragment.",
      ...stations,
      "show_outlook and show_attributes default true. show_rain_indicator defaults false; enable it to include observed rain status in a single contextual line. Positive daily rainfall is shown regardless of this toggle; measured rate appears during active rain, and the station’s reported intensity (such as Moderate rain or Heavy rain) replaces the generic Raining label when available, and No rain detected is shown only when a wet provider condition differs from a positive local no-rain observation. Missing data is not zero. On narrow cards the rain line stays close to the condition and apparent-temperature text without reducing the illustration. show_details defaults true; disable it on a dedicated Weather view with no redundant details action. Set show_metric_icons true for optional attribute icons. Wind uses an accessible icon and positive daily rainfall is marked with a rain icon. A measured station pressure trend displays ↑ (rising), ↓ (falling), or → (steady) alongside the current pressure independently of the compact 24-hour Recorder sparkline. Unavailable trend or history is omitted.",
    ],
    [
      shape("Current Weather", weatherConfig),
      shape("Compact", { ...weatherConfig, compact: true }),
      shape("Station conditions", {
        ...weatherConfig,
        show_details: false,
        show_rain_indicator: true,
        entities: {
          ...weatherConfig.entities,
          precipitation_intensity: id("sensor", "rain_intensity"),
        },
      }),
    ],
  ),
  card(
    "weather-details",
    "Harborline Weather Details",
    "Weather",
    "Wind/compass or sky and solar trend, selected by presentation.",
    [
      ...stations,
      "Use presentation: wind for speed and the direction the wind comes from; the traditional weather vane points into the wind, with its feathered tail on the downwind side and a matching source cardinal and degree label. Calm and missing direction hide the vane. Lull, Gust and Max Gust (today’s maximum) are displayed in that order. Use presentation: sky for UV, solar and daylight data. Daylight duration and progress use only verified local-day sunrise/sunset times; after a solar event its scheduled instant or witnessed horizon transition is recovered from Home Assistant Recorder history, if available; gaps and unobserved transitions are not treated as daylight events. When no reliable same-day pair exists the card retains its available solar event times without a fabricated progress bar. The history mini-chart retains numeric readings even when the current wind display says Calm; it depends on Recorder availability.",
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
    "air-quality",
    "Harborline Air Quality",
    "Weather",
    "Compact outdoor US AQI category scale and optional pollutant concentration readings.",
    [
      "Select one compatible outdoor US EPA AQI sensor; fresh visual-editor configurations save the US standard automatically. Advanced observations and pollutants expose optional timestamp, concentration, and metadata overrides. AirNow is one example; local or other regional sources may work if they provide the same standard. Do not use indoor relative indexes. The AQI timestamp is read from the sensor’s time attribute or an explicit timestamp sensor; absent, future or more than three-hour-old observations are unavailable. Optional pollutant sensors show only fresh observations in supported native concentration units. Set pollutants_estimated true if the provider derives concentrations from pollutant AQI, and observations_preliminary true for preliminary observations (including AirNow); this is explained in the details drawer. Observation time is displayed compactly beneath the card title. show_source defaults true; set false to keep source attribution in the details drawer rather than the card. A reporting_station_entity sensor is optional. The horizontal scale has six color-coded category ranges; the active range is emphasized and marked at the current value, with inactive ranges faded. The drawer lists all six [EPA AQI categories](https://www.airnow.gov/aqi/aqi-basics/), highlights the current one, and shows available observations, concentrations and metadata. Follow the [AirNow data use guidelines](https://docs.airnowapi.org/docs/DataUseGuidelines.pdf) when publishing AirNow data.",
    ],
    [
      shape("Outdoor air quality", {
        aqi_standard: "us",
        aqi_entity: id("sensor", "outdoor_aqi"),
        pm25_entity: id("sensor", "outdoor_pm25"),
        pm10_entity: id("sensor", "outdoor_pm10"),
        ozone_entity: id("sensor", "outdoor_ozone"),
        pollutants_estimated: true,
        observations_preliminary: true,
        show_source: false,
      }),
    ],
  ),
  card(
    "weather-forecast",
    "Harborline Weather Forecast",
    "Weather",
    "Dedicated hourly or daily forecast from an HA weather provider.",
    [
      "Select one weather source with forecast support. period defaults to daily; choose hourly for short-range conditions. forecast_entity under Advanced may override the forecast source; no forecast is synthesized if the provider is unavailable. The compact hourly strip shows temperature trends and precipitation chance bars; daily shows separate high and low trend lines on a shared scale. Scroll the strip horizontally at narrow widths with touch or keyboard. Missing readings appear as a dash and are not connected across gaps.",
    ],
    [
      shape("Hourly", { entity: weather, period: "hourly" }),
      shape("Daily", { entity: weather, period: "daily" }),
    ],
  ),
  card(
    "weather-rain",
    "Harborline Weather Rain & Lightning",
    "Weather",
    "Local rainfall, rain rate and lightning observations.",
    [
      ...stations,
      "This card shows local measurements, not official warnings. Use Weather alerts for configured warnings. Historical graphs rely on Recorder.",
    ],
    [shape("Rain and lightning", station)],
  ),
  card(
    "moon",
    "Harborline Moon",
    "Weather",
    "Compact lunar phase, illumination and approximate local horizon with astronomy details.",
    [
      "Minimum to get started: add the card; no entity or network service is required. Title is optional. Approximate illumination and coordinates use SunCalc 1.9.0 equations (BSD-2-Clause); primary phase timing uses the principal terms of Meeus, Astronomical Algorithms, chapter 49, checked against [US Naval Observatory phase times](https://aa.usno.navy.mil/data/MoonPhases). The icon uses conventional hemisphere orientation, defaulting north without latitude. HA latitude and longitude enable approximate local horizon, geometric altitude, azimuth clockwise from true north (including compass direction), next rise/set (within 48 hours), and the drawer shows lunar age, distance in the HA configured length unit, and the next full/new moon. The compact lower progress shows the current above-horizon pass or the upcoming pass before moonrise, with estimated rise/set and remaining duration. It does not imply clear skies or actual visibility. Current lunar metrics and the progress update from the clock every second, including while the details drawer stays open; displayed values change at their shown precision, and the card refreshes when returning to a visible tab. Times use HA timezone when available. Horizon assumes sea level and standard refraction, not terrain or weather; missing coordinates or events are unavailable, never fabricated. Calculations are supported for 1900–2100.",
    ],
    [shape("Moon", {})],
  ),
  card(
    "weather-history",
    "Harborline Weather History",
    "Weather",
    "Station metric history and chart interaction.",
    [
      ...stations,
      "Selecting Pressure shows the current station reading and the measured first-to-last Recorder change within the selected view. Missing or insufficient readings leave the trend unavailable.",
      "History is retrieved through Home Assistant Recorder. Each plotted reading must carry its matching current entity unit; earlier different or unidentified units leave chart gaps. Shared comparison plots require one matching unit scale, and mixed rain totals retain their individual readings without comparison bars. Disabled logging, permissions or unavailable readings can result in an empty graph.",
    ],
    [shape("History", station), shape("Pressure", station)],
  ),
  card(
    "weather-alerts",
    "Harborline Weather Alerts",
    "Weather",
    "Conditional banner for a configured alert feed and/or local lightning observations.",
    [
      "Choose an alert feed sensor (NWS-style alert attributes) and/or a local weather station for lightning. Advanced lightning sources includes the optional station-status device. Optional explicit lightning/last-strike/distance overrides remain available. It is hidden when there is no warning, not an always-visible card.",
      "Alerts are displayed from the provider's state. This card uses the shared Harborline pill layout and disclosure action, with alert-specific severity and an optional local lightning row. It does not send notifications, determine personal location, or replace official weather warning services.",
    ],
    [
      shape("Alert", {
        nws: id("sensor", "alert_feed"),
        is_lightning: id("binary_sensor", "lightning"),
      }),
    ],
  ),
  card(
    "team-scoreboard",
    "Harborline Team Scoreboard",
    "Sports",
    "Responsive Team Tracker scoreboard with card, pill, auto or embedded details presentation.",
    [
      "Minimum to get started: select a compatible Team Tracker sensor with team_abbr, opponent_abbr and status data. Full scoreboard is the default; choose another presentation only when needed. The card does not install the feed. Artwork and watch links depend on the configured feed and supported origins.",
      "When home/away metadata identifies the venue roles, every presentation displays Away @ Home, with scores, team colors and shots belonging to the matching team. Unknown or contradictory roles retain the feed order with an unlabelled versus matchup.",
      "presentation: details renders the complete game details without a second header or disclosure, suitable for an existing generic pill drawer. See the configurable drawer guide. show_details toggles the supplemental action in card, pill and auto; team_colors and color_overrides adjust accent colors. The visual editor presents optional team-color map entries as rows under Team colors. Display options expose the allocated-width override only in Auto and do not offer a duplicate details action for Embedded game details. Start row is for Home Assistant Sections layouts.",
    ],
    [
      shape("Scoreboard", {
        title: "Demo game",
        ...team,
        show_details: true,
        presentation: "card",
      }),
      shape("Compact team", { ...team, presentation: "pill" }),
      shape("Auto", { ...team, presentation: "auto" }),
      shape("Embedded details", { ...team, presentation: "details" }),
    ],
  ),
  card(
    "appliances",
    "Harborline Appliances",
    "Appliances",
    "One reusable card for washers, dryers, dishwashers and robot vacuums, with supported progress, telemetry and detail/history views.",
    [
      "Minimum setup: choose the appliance kind and one compatible device or explicit status entity (vacuum entity for vacuum). The title and icon default to the appliance kind; edit them under Display overrides. Only kind-relevant optional cycle or cleaning/maintenance telemetry is shown, regardless of source path. Miele dishwasher, compatible ThinQ aggregate and vacuum device readings are discovered only when uniquely supported; explicit mappings override them. For other dishwasher integrations, select a compatible status sensor and map optional phase, program, timing and supplies explicitly. Entity-only Miele dishwasher configurations also discover compatible, unique read-only consumables on the verified status device; explicit supplies take priority, and controls are never inferred. Availability varies by integration. Unknown phases and inactive cycles are not fabricated.",
      "Optional remote controls must be explicitly selected and remain subject to availability, capability and confirmation checks. Switching device or kind invalidates earlier remote setup; omit controls for read-only use and do not guess command button IDs. Dishwasher supply mappings are optional. Vacuum defaults to read-only. Optional vacuum_controls.cleaning: true enables only supported native cleaning commands and suction settings. Optional vacuum_controls.empty_dustbin, wash_mop and dry_mop accept explicitly selected same-device station buttons with positively verified station roles. Dock commands require docked plus idle, explicit confirmation and fresh HA state at dispatch; missing, disabled and unavailable bindings fail closed. The native more-info link remains available. Map-based cleaning and consumable resets are not provided.",
      "Completion and history require the appropriate status and Recorder data. After a detected completion, Done is held for up to 30 minutes; the washer delayed-start state shows available schedule and settings without claiming an active countdown. No notification or automation is installed by this card. Vacuum displays native vacuum status, battery, map, attached mop, reported cleaning time/area and optional suction, station and consumable readings when reported. No cycle progress, ETA, room or stage sequence is inferred.",
    ],
    ["washer", "dryer", "dishwasher", "vacuum"].flatMap((kind) => {
      if (kind === "vacuum") {
        const config = {
          kind,
          device: device(kind),
          entity: id("vacuum", kind),
          battery_entity: id("sensor", "vacuum_battery"),
          cleaning_duration_entity: id("sensor", "vacuum_duration"),
          area_entity: id("sensor", "vacuum_area"),
          station_entity: id("sensor", "vacuum_station"),
          map_entity: id("select", "vacuum_map"),
          mop_entity: id("binary_sensor", "vacuum_mop"),
        };
        return [
          shape("Vacuum cleaning", config),
          shape("Vacuum docked", config, "idle"),
        ];
      }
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
    weather: [{ entity: weather, station_device: device("station") }],
    "weather-history": [{ station_device: device("station") }],
    "weather-rain": [{ station_device: device("station") }],
    "weather-details": [
      { presentation: "wind", station_device: device("station") },
      {
        presentation: "sky",
        station_device: device("station"),
        sun_entity: id("sun", "daylight"),
      },
    ],
    climate: [{ zones: [{ device: device("studio") }] }],
    tv: [{ device: device("living"), entity: id("media_player", "living") }],
    "security-alarm": [{ alarm_device: device("alarm"), read_only: true }],
    "security-summary": [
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
    "security-entry": [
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
    appliances: ["washer", "dryer", "dishwasher", "vacuum"].map((kind) => ({
      kind,
      device: device(kind),
    })),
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
    .find((card) => card.tag === "harborline-header")!
    .examples.find((example) => example.label === "Nested status and action")!;
  const camera = wikiCards
    .find((card) => card.tag === "harborline-card")!
    .examples.find((example) => example.label === "Native camera")!;
  const calendar = wikiCards
    .find((card) => card.tag === "harborline-card")!
    .examples.find((example) => example.label === "Accent calendar")!;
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
      cards: [{ type: "custom:harborline-header", ...heading.config }],
    },
    {
      type: "panel",
      path: "wiki-native-camera",
      title: "Synthetic camera",
      subview: true,
      cards: [{ type: "custom:harborline-card", ...camera.config }],
    },
    {
      type: "panel",
      path: "wiki-native-calendar",
      title: "Synthetic calendar",
      subview: true,
      cards: [{ type: "custom:harborline-card", ...calendar.config }],
    },
  ];
}
