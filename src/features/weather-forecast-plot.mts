import { weatherNumber } from "../weather-reading.mjs";

type ForecastReading = {
  temperature?: unknown;
  templow?: unknown;
  precipitation_probability?: unknown;
  gapBefore?: boolean;
};

type PlotPoint = number | null;

// One temperature domain per strip. Each column contributes half of the
// segment on either side; equal-sized columns align the path while scrolling.
export function forecastPlot(rows: ForecastReading[], daily: boolean) {
  const temps = rows.map((row) => weatherNumber(row.temperature));
  const lows = rows.map((row) => (daily ? weatherNumber(row.templow) : null));
  const known = [...temps, ...lows].filter((value) => value !== null);
  const min = known.length ? Math.min(...known) : 0;
  const max = known.length ? Math.max(...known) : 0;
  const y = (value: PlotPoint) =>
    value === null
      ? null
      : min === max
        ? 50
        : (daily ? 75 : 78) - ((value - min) / (max - min)) * (daily ? 50 : 46);
  const high = temps.map(y),
    low = lows.map(y);
  const half = (a: PlotPoint, b: PlotPoint | undefined) =>
    a !== null && b !== null && b !== undefined ? (a + b) / 2 : null;
  function path(values: PlotPoint[], i: number) {
    const middle = values[i] ?? null;
    if (middle === null) return "";
    const left = rows[i].gapBefore ? null : half(middle, values[i - 1]);
    const right = rows[i + 1]?.gapBefore ? null : half(middle, values[i + 1]);
    return (
      (left !== null ? "M0 " + left + " L50 " + middle : "M50 " + middle) +
      (right !== null ? " L100 " + right : "")
    ).replace(/^M50 [\d.]+$/, "");
  }
  return rows.map((row, i) => {
    const top = high[i] ?? null,
      bottom = low[i] ?? null;
    const band: string[] = [];
    if (daily && top !== null && bottom !== null) {
      for (const direction of [-1, 1]) {
        if (rows[direction < 0 ? i : i + 1]?.gapBefore) continue;
        const topEdge = half(top, high[i + direction]);
        const bottomEdge = half(bottom, low[i + direction]);
        if (topEdge !== null && bottomEdge !== null) {
          const edge = direction === -1 ? 0 : 100;
          band.push(
            `M50 ${top} L${edge} ${topEdge} L${edge} ${bottomEdge} L50 ${bottom} Z`,
          );
        }
      }
    }
    const probability = weatherNumber(row.precipitation_probability);
    return {
      high: top,
      low: bottom,
      highPath: path(high, i),
      lowPath: path(low, i),
      bandPath: band.join(" "),
      pop:
        probability !== null && probability >= 0 && probability <= 100
          ? probability
          : null,
    };
  });
}
