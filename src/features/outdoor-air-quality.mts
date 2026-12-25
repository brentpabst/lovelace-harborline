import { weatherNumber } from "../weather-reading.mjs";

const levels = [
  [50, "Good"],
  [100, "Moderate"],
  [150, "Unhealthy for Sensitive Groups"],
  [200, "Unhealthy"],
  [300, "Very Unhealthy"],
  [500, "Hazardous"],
] as const;
type ReadingState = {
  state?: unknown;
  attributes?: Record<string, unknown>;
  last_updated?: string;
  last_reported?: string;
};
type AqConfig = {
  aqi_entity?: string;
  aqi_standard?: string;
  aq_observation_entity?: string;
  pm25_entity?: string;
  pm10_entity?: string;
  ozone_entity?: string;
  reporting_station_entity?: string;
};
type AqClient = {
  states?: Record<string, ReadingState | undefined>;
  entities?: Record<string, { platform?: string; device_id?: string | null }>;
};
const maxAgeMs = 3 * 3600000;
const timestamp = (input: unknown) =>
  typeof input === "string" && /T.*(?:Z|[+-]\d\d:\d\d)$/i.test(input)
    ? Date.parse(input)
    : NaN;
const fresh = (date: number, now: number) =>
  Number.isFinite(date) && date <= now && now - date <= maxAgeMs;
function sensor(hass: AqClient | undefined, id: string | undefined) {
  return id?.startsWith("sensor.") ? hass?.states?.[id] : undefined;
}
export function readOutdoorAqi(
  cfg: AqConfig,
  hass: AqClient | undefined,
  now = Date.now(),
) {
  const aqi = sensor(hass, cfg.aqi_entity);
  const raw = weatherNumber(aqi?.state);
  const platform = cfg.aqi_entity
    ? hass?.entities?.[cfg.aqi_entity]?.platform
    : undefined;
  const observedAt = timestamp(
    cfg.aq_observation_entity
      ? sensor(hass, cfg.aq_observation_entity)?.state
      : aqi?.attributes?.time,
  );
  const value =
    cfg.aqi_standard === "us" &&
    platform !== "ecobee" &&
    aqi?.attributes?.device_class === "aqi" &&
    raw !== null &&
    Number.isInteger(raw) &&
    raw >= 0 &&
    raw <= 500 &&
    fresh(observedAt, now)
      ? raw
      : null;
  const level =
    value === null ? null : levels.findIndex(([max]) => value <= max);
  const source = aqi?.attributes?.attribution ?? aqi?.attributes?.friendly_name;
  const reportingStation = cfg.reporting_station_entity
    ? sensor(hass, cfg.reporting_station_entity)?.state
    : aqi?.attributes?.reporting_station;
  const pollutants: { label: string; value: number; unit: string }[] = [];
  for (const [id, label, deviceClass, units] of [
    [cfg.pm10_entity, "PM10", "pm10", ["µg/m³", "μg/m³"]],
    [cfg.pm25_entity, "PM2.5", "pm25", ["µg/m³", "μg/m³"]],
    [cfg.ozone_entity, "Ozone", "ozone", ["ppm", "ppb", "µg/m³", "μg/m³"]],
  ] as const) {
    const s = sensor(hass, id);
    const amount = weatherNumber(s?.state);
    const unit = s?.attributes?.unit_of_measurement;
    const pollutantTime = timestamp(
      s?.attributes?.time ?? s?.last_reported ?? s?.last_updated,
    );
    if (
      value !== null &&
      amount !== null &&
      amount >= 0 &&
      (s?.attributes?.device_class === deviceClass ||
        // HA AirNow's ozone sensor has a native ppm unit but lacks a device class.
        (deviceClass === "ozone" &&
          !s?.attributes?.device_class &&
          id &&
          (hass?.entities?.[id]?.platform === "airnow" ||
            s?.attributes?.attribution === "Data provided by AirNow"))) &&
      typeof unit === "string" &&
      (units as readonly string[]).includes(unit) &&
      fresh(pollutantTime, now)
    ) {
      pollutants.push({ label, value: amount, unit });
    }
  }
  return {
    value,
    level,
    category: level === null ? null : levels[level][1],
    observedAt: Number.isFinite(observedAt) ? observedAt : null,
    source: typeof source === "string" ? source : null,
    reportingStation:
      typeof reportingStation === "string" &&
      reportingStation.trim() &&
      !["unavailable", "unknown"].includes(
        reportingStation.trim().toLowerCase(),
      )
        ? reportingStation
        : null,
    pollutants,
  };
}
