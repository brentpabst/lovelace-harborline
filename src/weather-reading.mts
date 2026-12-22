// Shared scalar normalization and wind display classification; provider lookup and rendering stay with the card.
export function weatherNumber(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim()))
    return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

// Compare the unrounded reading in its own unit against exactly three knots.
// An unrecognized unit or invalid/negative reading is not evidence of calm.
export function isCalmWind(value: unknown, unit: unknown): boolean {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    typeof unit !== "string"
  )
    return false;
  const metersPerHour = 3 * 1852;
  switch (unit.trim().toLowerCase()) {
    case "kn":
    case "kt":
    case "kts":
    case "knot":
    case "knots":
      return value < 3;
    case "mph":
    case "mi/h":
      return value < metersPerHour / 1609.344;
    case "km/h":
    case "kph":
      return value < metersPerHour / 1000;
    case "m/s":
      return value < metersPerHour / 3600;
    default:
      return false;
  }
}
