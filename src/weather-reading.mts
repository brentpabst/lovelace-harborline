// Shared scalar normalization; provider lookup, unit conversion and formatting stay with the card.
export function weatherNumber(value: unknown): number | null {
  if (value === "" || value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export const isCalmWind = (value: unknown): boolean => value === 0;
