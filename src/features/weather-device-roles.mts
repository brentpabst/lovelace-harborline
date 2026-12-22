/** A role is semantic, never inferred from an entity ID or another device's name.
 * Distinct measurements (e.g. dew point, feels-like and air temperature;
 * average wind, current wind and gusts) need exact registry metadata.
 */
import {
  describeDeviceRoles,
  discoverDeviceRoles,
  resolveDeviceRoles,
  type DeviceRole,
} from "../device-entities.mjs";
import type { HomeAssistant } from "../types.js";

const normalize = (value: unknown) =>
  typeof value === "string"
    ? value
        .trim()
        .toLowerCase()
        .replace(/[\s_-]+/g, "_")
    : "";

const named = (names: string[]): NonNullable<DeviceRole["match"]> => {
  const allowed = new Set(names.map(normalize));
  return ({ entry, device, state }) => {
    const original =
      entry && "original_name" in entry ? entry.original_name : undefined;
    const known = [entry?.translation_key, original].filter(Boolean);
    if (known.length) return known.some((name) => allowed.has(normalize(name)));
    // The WeatherFlow integrations also ship named descriptions without a
    // translation key. Use an exact shipped label on the already-verified
    // registry device, never a generic or entity-ID-based name inference.
    if (
      !device ||
      !["weatherflow", "weatherflow_forecast"].includes(entry?.platform ?? "")
    )
      return false;
    const friendly = normalize(state.attributes?.friendly_name);
    const labels = [...allowed];
    const names = [device.name, device.name_by_user]
      .map(normalize)
      .filter(Boolean);
    return labels.some(
      (label) =>
        friendly === label ||
        names.some((name) => friendly === name + "_" + label),
    );
  };
};

const sensor = (deviceClass: string): DeviceRole => ({
  domains: ["sensor"],
  deviceClasses: [deviceClass],
});
const measurement = (names: string[], deviceClass?: string): DeviceRole => ({
  domains: ["sensor"],
  ...(deviceClass ? { deviceClasses: [deviceClass] } : {}),
  match: named(names),
});
const status = (names: string[]): DeviceRole => ({
  domains: ["binary_sensor"],
  match: named(names),
});

export const weatherSensorRoles = {
  temperature: measurement(["temperature", "air_temperature"], "temperature"),
  apparent_temperature: measurement(
    ["apparent_temperature", "feels_like", "feels_like_temperature"],
    "temperature",
  ),
  humidity: sensor("humidity"),
  dew_point: measurement(["dew_point", "dew_point_temperature"], "temperature"),
  sea_level_pressure: measurement(
    ["sea_level_pressure", "sea_level_pressure_adjusted"],
    "atmospheric_pressure",
  ),
  pressure_trend: measurement(["pressure_trend"]),
  wind_speed: measurement(["wind_speed", "wind_avg"], "wind_speed"),
  wind_gust: measurement(["wind_gust"], "wind_speed"),
  wind_lull: measurement(["wind_lull"], "wind_speed"),
  wind_direction: measurement(["wind_direction", "wind_bearing"]),
  wind_cardinal: measurement(["wind_cardinal", "wind_direction_cardinal"]),
  precipitation_rate: sensor("precipitation_intensity"),
  precipitation_today: measurement(
    ["precipitation_today", "rain_today", "precip_accum_local_day"],
    "precipitation",
  ),
  precipitation_yesterday: measurement(
    [
      "precipitation_yesterday",
      "rain_yesterday",
      "precip_accum_local_yesterday",
    ],
    "precipitation",
  ),
  precipitation_intensity: measurement([
    "precipitation_intensity",
    "precip_intensity",
  ]),
  lightning_strikes_last_hour: measurement([
    "lightning_strikes_last_hour",
    "lightning_strike_count_last_1hr",
  ]),
  lightning_strikes_last_3_hours: measurement([
    "lightning_strikes_last_3_hours",
    "lightning_strike_count_last_3hr",
  ]),
  distance_last_lightning_strike: measurement(
    ["distance_last_lightning_strike", "lightning_strike_last_distance"],
    "distance",
  ),
  time_of_last_lightning_strike: measurement(
    ["time_of_last_lightning_strike", "lightning_strike_last_epoch"],
    "timestamp",
  ),
  uv_index: measurement(["uv_index", "uv"]),
  illuminance: sensor("illuminance"),
  solar_radiation: sensor("irradiance"),
  cloud_base: measurement(["cloud_base"], "distance"),
  visibility: measurement(["visibility"], "distance"),
  battery: sensor("battery"),
  voltage: sensor("voltage"),
} satisfies Record<string, DeviceRole>;

export const weatherStatusRoles = {
  data_available: status(["data_available"]),
  is_freezing: status(["is_freezing"]),
  is_raining: status(["is_raining"]),
  is_lightning: status(["is_lightning", "lightning_detected"]),
} satisfies Record<string, DeviceRole>;

export type WeatherSensorRole = keyof typeof weatherSensorRoles;
export type WeatherStatusRole = keyof typeof weatherStatusRoles;
type StationConfig = Record<string, unknown>;

export const currentWeatherRoleKeys = {
  temperature: "temperature",
  apparent_temperature: "apparent_temperature",
  wind: "wind_speed",
  wind_cardinal: "wind_cardinal",
  wind_direction: "wind_direction",
  rain_today: "precipitation_today",
  rain: "precipitation_rate",
  rain_intensity: "precipitation_intensity",
  lightning_time: "time_of_last_lightning_strike",
  lightning_distance: "distance_last_lightning_strike",
} as const;

const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

function configuredSensorIds(config: StationConfig, flat: boolean) {
  const explicit = { ...object(config.entities) };
  if (!explicit.apparent_temperature && explicit.feels_like)
    explicit.apparent_temperature = explicit.feels_like;
  if (flat)
    for (const [legacy, role] of Object.entries(currentWeatherRoleKeys))
      if (
        config[legacy] !== undefined &&
        config[legacy] !== null &&
        config[legacy] !== ""
      )
        explicit[role] = config[legacy];
  return explicit;
}
function configuredStatusIds(config: StationConfig, flat: boolean) {
  const explicit = { ...object(config.binary_entities) };
  if (!explicit.is_lightning && explicit.lightning)
    explicit.is_lightning = explicit.lightning;
  if (flat)
    for (const key of Object.keys(weatherStatusRoles))
      if (
        config[key] !== undefined &&
        config[key] !== null &&
        config[key] !== ""
      )
        explicit[key] = config[key];
  return explicit;
}

function resolve(
  hass: HomeAssistant | undefined,
  config: StationConfig,
  flat: boolean,
) {
  const station = config.station_device;
  const legacyAnchor = config.station_entity;
  return {
    sensors: resolveDeviceRoles(hass, {
      device: station,
      roles: weatherSensorRoles,
      overrides: configuredSensorIds(config, flat),
      legacyAnchor,
    }),
    status: resolveDeviceRoles(hass, {
      device: config.station_status_device || station,
      roles: weatherStatusRoles,
      overrides: configuredStatusIds(config, flat),
      legacyAnchor,
    }),
    dataAvailability: discoverDeviceRoles(hass, {
      device: config.station_status_device || station,
      roles: { data_available: weatherStatusRoles.data_available },
      overrides: configuredStatusIds(config, flat),
      legacyAnchor,
    }).data_available,
  };
}
type WeatherBindings = ReturnType<typeof resolve>;
const cache = new WeakMap<
  StationConfig,
  {
    hass: HomeAssistant | undefined;
    states: HomeAssistant["states"] | undefined;
    entities: HomeAssistant["entities"] | undefined;
    devices: HomeAssistant["devices"] | undefined;
    values: Partial<Record<"flat" | "nested", WeatherBindings>>;
  }
>();

/** Preserve legacy precedence and keep auto-discovered IDs runtime-only. */
export function stationBindings(
  hass: HomeAssistant | undefined,
  config: StationConfig = {},
  flat = false,
): WeatherBindings {
  let item = cache.get(config);
  if (
    !item ||
    item.hass !== hass ||
    item.states !== hass?.states ||
    item.entities !== hass?.entities ||
    item.devices !== hass?.devices
  ) {
    item = {
      hass,
      states: hass?.states,
      entities: hass?.entities,
      devices: hass?.devices,
      values: {},
    };
    cache.set(config, item);
  }
  const key = flat ? "flat" : "nested";
  return (item.values[key] ??= resolve(hass, config, flat));
}

export const allWeatherSensorRoles = Object.keys(
  weatherSensorRoles,
) as WeatherSensorRole[];
export const allWeatherStatusRoles = Object.keys(
  weatherStatusRoles,
) as WeatherStatusRole[];

const select = <R extends Record<string, DeviceRole>>(
  map: R,
  keys: (keyof R)[],
) => Object.fromEntries(keys.map((key) => [key, map[key]])) as Partial<R>;

export function stationEditorOptions(
  readings: readonly WeatherSensorRole[],
  statuses: readonly WeatherStatusRole[],
  flat = false,
) {
  return {
    describe: (config: StationConfig, hass: HomeAssistant | undefined) => {
      if (!stationConfigured(config) && !config.station_status_device)
        return [];
      return [
        ...describeDeviceRoles(hass, {
          device: config.station_device,
          legacyAnchor: config.station_entity,
          roles: select(weatherSensorRoles, [...readings]),
          overrides: configuredSensorIds(config, flat),
        }),
        ...describeDeviceRoles(hass, {
          device: config.station_status_device || config.station_device,
          legacyAnchor: config.station_entity,
          roles: select(weatherStatusRoles, [...statuses]),
          overrides: configuredStatusIds(config, flat),
        }),
      ];
    },
  };
}

export function stationConfigured(config: StationConfig = {}) {
  return Boolean(config.station_device || config.station_entity);
}
