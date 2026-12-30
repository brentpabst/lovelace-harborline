/** Home Assistant entity supported_features bit flags (HA Core 2026.12.3). */

export const ClimateEntityFeature = {
  TARGET_TEMPERATURE: 1,
  TARGET_TEMPERATURE_RANGE: 2,
} as const;

export const CoverEntityFeature = {
  CLOSE: 2,
} as const;

export const CameraEntityFeature = {
  STREAM: 2,
} as const;

export const AlarmControlPanelEntityFeature = {
  ARM_HOME: 1,
  ARM_AWAY: 2,
} as const;

export const MAX_SUPPORTED_FEATURES_MASK = 0x7fffffff;

/** Accept only a non-negative safe integer feature mask from HA state attributes. */
export function supportedFeaturesMask(value: unknown): number | undefined {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value > MAX_SUPPORTED_FEATURES_MASK
  )
    return undefined;
  return value;
}

export function featureMaskIncludes(mask: unknown, bit: number): boolean {
  const parsed = supportedFeaturesMask(mask);
  return (
    parsed !== undefined &&
    Number.isSafeInteger(bit) &&
    bit > 0 &&
    (parsed & bit) === bit
  );
}

export function featureMaskIncludesAll(
  mask: unknown,
  required: number,
): boolean {
  const parsed = supportedFeaturesMask(mask);
  return (
    parsed !== undefined &&
    Number.isSafeInteger(required) &&
    required >= 0 &&
    (parsed & required) === required
  );
}
