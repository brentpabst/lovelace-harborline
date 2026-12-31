/** Public, fictional inputs. No entity or credential from an existing installation. */
import { stringify } from "yaml";
export const image = "ghcr.io/home-assistant/home-assistant:2026.12.3";
export const route = "lovelace-harborline";
export const demoCalendar = {
  entity: "calendar.harborline_example_events",
  name: "Harborline Example Events",
  allDaySummary: "Fixture all-day event",
  timedSummary: "Fixture timed event",
};
const station = "sensor.harborline_example_station_";
const sensor = "sensor.harborline_example_";
export type State = { state: string; attributes: Record<string, unknown> };
/** Fictional media_player rows shared by HA E2E and Wiki gallery captures. */
export const demoMediaPlayerStates = {
  living: {
    state: "playing",
    attributes: {
      friendly_name: "Demo living room TV",
      media_title: "Fixture feature",
      source: "HDMI 1",
      source_list: ["HDMI 1", "HDMI 2", "Netflix", "Plex"],
      sound_mode: "Movie",
      sound_mode_list: ["Standard", "Movie", "Music"],
      volume_level: 0.42,
      is_volume_muted: false,
      supported_features: 90045,
    },
  },
  bedroom: {
    state: "off",
    attributes: {
      friendly_name: "Demo bedroom TV",
      supported_features: 384,
      source_list: [],
    },
  },
} as const satisfies Record<string, State>;
const numeric = (state: number, unit: string): State => ({
  state: String(state),
  attributes: { unit_of_measurement: unit, state_class: "measurement" },
});
export function fixtures(now = Date.now()): Record<string, State> {
  return {
    [sensor + "outdoor_aqi"]: {
      state: "42",
      attributes: {
        device_class: "aqi",
        time: new Date(now - 3600000).toISOString(),
        attribution: "Fixture regional observation",
      },
    },
    [sensor + "outdoor_aqi_observed"]: {
      state: new Date(now - 3600000).toISOString(),
      attributes: {
        device_class: "timestamp",
        friendly_name: "Demo AQI observation time",
      },
    },
    [sensor + "outdoor_pm25"]: {
      state: "7.5",
      attributes: {
        device_class: "pm25",
        unit_of_measurement: "µg/m³",
        time: new Date(now - 3600000).toISOString(),
      },
    },
    [sensor + "outdoor_pm10"]: {
      state: "14",
      attributes: {
        device_class: "pm10",
        unit_of_measurement: "µg/m³",
        time: new Date(now - 3600000).toISOString(),
      },
    },
    [sensor + "outdoor_ozone"]: {
      state: "0.032",
      attributes: {
        device_class: "ozone",
        unit_of_measurement: "ppm",
        time: new Date(now - 3600000).toISOString(),
      },
    },
    [sensor + "security_pill"]: {
      state: "Secure & Disarmed",
      attributes: { tone: "success", icon: "mdi:shield-home" },
    },
    [sensor + "weather_pill"]: {
      state: "66°F · Partly cloudy",
      attributes: { title: "Weather", icon: "mdi:weather-partly-cloudy" },
    },
    [sensor + "hockey_pill"]: {
      state: "Sat 7 PM",
      attributes: {
        title: "OWL vs FOX",
        logos: [
          { url: "/local/fixture-pill-logo.svg", alt: "Owl club" },
          { url: "/local/fixture-pill-logo.svg", alt: "Fox club" },
        ],
        badge: "Live",
        matchup: "OWL vs FOX",
        score: "3–2",
        shots: "12–10",
        clock: "2nd · 04:21",
        start: "Saturday 7 PM",
        venue: "Fixture Arena",
        watch: "ESPN",
        latest: "OWL shot blocked <fixture>",
      },
    },
    [sensor + "hockey_game"]: {
      state: "IN",
      attributes: {
        sport: "hockey",
        team_abbr: "OWL",
        opponent_abbr: "FOX",
        team_long_name: "Owl club",
        opponent_long_name: "Fox club",
        team_logo: "https://a.espncdn.com/i/teamlogos/fixture/owl.png",
        opponent_logo: "https://a.espncdn.com/i/teamlogos/fixture/fox.png",
        team_score: 3,
        opponent_score: 2,
        team_shots_on_target: 12,
        opponent_shots_on_target: 10,
        clock: "04:21",
        quarter: 2,
        date: "2026-12-26T19:00:00Z",
        venue: "Fixture Arena",
        tv_network: "ESPN+",
        last_play: "OWL shot blocked <fixture>",
        event_url: "https://www.espn.com/nhl/game/_/gameId/123",
      },
    },
    [sensor + "hockey_no_game"]: { state: "NOT_FOUND", attributes: {} },
    [sensor + "hockey_no_game_pill"]: {
      state: "No game listed",
      attributes: { title: "Hockey" },
    },
    [sensor + "washer"]: {
      state: "running",
      attributes: { friendly_name: "Demo washer", remaining_time: 32 },
    },
    [sensor + "washer_phase"]: {
      state: "wash",
      attributes: { friendly_name: "Demo washer phase" },
    },
    [sensor + "washer_program"]: { state: "Normal", attributes: {} },
    [sensor + "dryer"]: {
      state: "off",
      attributes: { friendly_name: "Demo dryer" },
    },
    [sensor + "dryer_phase"]: { state: "idle", attributes: {} },
    [sensor + "dishwasher"]: {
      state: "off",
      attributes: { friendly_name: "Demo dishwasher" },
    },
    [sensor + "dishwasher_phase"]: { state: "idle", attributes: {} },
    [sensor + "rinse_aid"]: numeric(71, "%"),
    [sensor + "powerdisk"]: numeric(42, "%"),
    [station + "battery"]: numeric(63, "%"),
    [sensor + "cold_storage_temperature"]: numeric(39, "°F"),
    [sensor + "freezer_temperature"]: numeric(0, "°F"),
    "camera.harborline_example_station_unavailable": {
      state: "unavailable",
      attributes: { friendly_name: "Fixture unavailable sky camera" },
    },
    "climate.harborline_example_unavailable": {
      state: "unavailable",
      attributes: { supported_features: 0 },
    },
    [sensor + "alert_feed"]: { state: "0", attributes: { Alerts: [] } },
    [station + "precipitation_rate"]: numeric(0, "in/h"),
    [station + "precipitation_today"]: numeric(0.31, "in"),
    [station + "temperature"]: numeric(66, "°F"),
    [station + "wind_speed"]: numeric(8, "mph"),
    [station + "wind_gust"]: numeric(14, "mph"),
    [station + "dew_point"]: numeric(52, "°F"),
    [station + "humidity"]: numeric(56, "%"),
    [station + "pressure"]: numeric(29.98, "inHg"),
    [station + "illuminance"]: {
      state: "420",
      attributes: {
        unit_of_measurement: "lx",
        device_class: "illuminance",
        state_class: "measurement",
      },
    },
    "binary_sensor.harborline_example_sample_contact": {
      state: "off",
      attributes: { device_class: "door", friendly_name: "Demo contact" },
    },
    "alarm_control_panel.harborline_example_panel": {
      state: "disarmed",
      attributes: { friendly_name: "Demo alarm", supported_features: 0 },
    },
    "input_select.harborline_example_control_mode": {
      state: "Pool",
      attributes: { options: ["Pool", "Spa"], friendly_name: "Fixture mode" },
    },
    "climate.harborline_example_studio": {
      state: "heat",
      attributes: {
        friendly_name: "Demo climate",
        temperature: 68,
        current_temperature: 66,
        min_temp: 60,
        max_temp: 80,
        hvac_modes: ["off", "heat"],
        supported_features: 1,
      },
    },
    "climate.harborline_example_loft": {
      state: "cool",
      attributes: {
        friendly_name: "Demo loft",
        temperature: 72,
        current_temperature: 74,
        min_temp: 60,
        max_temp: 80,
        hvac_modes: ["off", "cool"],
        supported_features: 1,
      },
    },
    "media_player.harborline_example_living": {
      ...demoMediaPlayerStates.living,
    },
    "media_player.harborline_example_bedroom": {
      ...demoMediaPlayerStates.bedroom,
    },
    "media_player.harborline_example_unavailable": {
      state: "unavailable",
      attributes: {
        friendly_name: "Fixture unavailable TV",
        supported_features: 0,
      },
    },
    "sun.harborline_example_daylight": {
      state: "above_horizon",
      attributes: {
        next_rising: new Date(now + 15 * 3600000).toISOString(),
        next_setting: new Date(now + 3 * 3600000).toISOString(),
      },
    },
    [sensor + "heading_quote"]: {
      state: "ready",
      attributes: {
        q: "Small things make a good day.",
        a: "Harborline fixture",
      },
    },
  };
}
export function configuration(
  themes: Record<string, unknown>,
  now = Date.now(),
) {
  const times = (count: number, step: number) =>
    Array.from({ length: count }, (_, i) => ({
      datetime: new Date(now + (i + 1) * step).toISOString(),
      condition: i % 3 === 0 ? "rainy" : "partlycloudy",
      temperature: Math.round(18 + 3 * Math.sin(i / 3)),
      precipitation_probability: i % 3 === 0 ? 65 : 20,
      ...(step >= 86400000 ? { templow: 11 + (i % 4) } : {}),
    }));
  return stringify({
    homeassistant: {
      name: "Harborline Test",
      latitude: 0,
      longitude: 0,
      elevation: 0,
      time_zone: "UTC",
      country: "US",
      unit_system: "us_customary",
    },
    http: {},
    api: {},
    frontend: { themes },
    recorder: { commit_interval: 1 },
    history: {},
    lovelace: {
      resource_mode: "yaml",
      resources: [{ url: "/local/harborline/harborline.js", type: "module" }],
      dashboards: {
        [route]: {
          mode: "yaml",
          title: "Harborline demo",
          show_in_sidebar: true,
          filename: "harborline.json",
        },
      },
    },
    template: [
      {
        weather: [
          {
            name: "Harborline Example Forecast",
            default_entity_id: "weather.harborline_example_forecast",
            unique_id: "harborline_example_forecast",
            condition: "{{ 'partlycloudy' }}",
            temperature: "{{ 18 }}",
            temperature_unit: "°C",
            humidity: "{{ 56 }}",
            forecast_hourly: "{{ " + JSON.stringify(times(24, 3600000)) + " }}",
            forecast_daily: "{{ " + JSON.stringify(times(7, 86400000)) + " }}",
          },
        ],
      },
    ],
  });
}
