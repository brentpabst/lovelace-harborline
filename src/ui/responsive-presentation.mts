import { number } from "./editor-schema.mjs";

/** The same configurable cutoff applies to the three adaptive presentations.
 * A half-width phone pill is compact; a narrow full-width desktop rail is not. */
export const defaultCompactWidth = 280;
const minimumCompactWidth = 120;
const maximumCompactWidth = 600;

export function compactMaxWidth(config?: {
  compact_max_width?: unknown;
}): number {
  const width = config?.compact_max_width;
  return typeof width === "number" &&
    Number.isFinite(width) &&
    width >= minimumCompactWidth &&
    width <= maximumCompactWidth
    ? width
    : defaultCompactWidth;
}
export function isCompactWidth(
  width: number,
  config?: { compact_max_width?: unknown },
): boolean {
  return width > 0 && width <= compactMaxWidth(config);
}

export const compactWidthField = () =>
  number("compact_max_width", minimumCompactWidth, maximumCompactWidth);
export const compactWidthHelper =
  "Allocated card width (px) at which to use the compact presentation. Defaults to 280; only used in responsive/auto mode.";
