import { translate } from "./locale.mjs";
import type { TranslationKey } from "./catalogs.mjs";
/** Translate only the known meteorological compass points. */
export function compassDirection(locale: string, direction: string): string {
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
  return known.includes(direction)
    ? translate(locale, ("wx.direction." + direction) as TranslationKey)
    : direction;
}
