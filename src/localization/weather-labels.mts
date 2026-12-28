import { translate } from "./locale.mjs";
import type { TranslationKey } from "./catalogs.mjs";
const known = [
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

/** Translate only the known compass points. */
export function compassDirection(locale: string, direction: string): string {
  return known.includes(direction)
    ? translate(locale, ("wx.direction." + direction) as TranslationKey)
    : direction;
}

/** A clockwise true-north bearing, converted to the nearest 16-point compass label. */
export function compassBearing(locale: string, bearing: number): string {
  if (!Number.isFinite(bearing)) return "";
  const normalized = ((bearing % 360) + 360) % 360;
  return compassDirection(locale, known[Math.round(normalized / 22.5) % 16]);
}
