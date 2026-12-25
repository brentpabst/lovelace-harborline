type SunObservation = {
  state?: string;
  attributes?: Record<string, unknown>;
  last_updated?: string;
  last_changed?: string;
};

// Only use today's event instants provided by HA. Once an event passes,
// next_rising/next_setting refer to a later day; recover the previous scheduled
// instant from Recorder's actual Sun attributes, not by subtracting 24 hours.
export function daylightWindow(
  now: number,
  timezone: string,
  current: SunObservation | undefined,
  history: readonly SunObservation[],
) {
  if (
    !current ||
    !["above_horizon", "below_horizon"].includes(current.state ?? "")
  )
    return null;
  const formatter = new Intl.DateTimeFormat("sv-SE", {
    timeZone: timezone,
    dateStyle: "short",
  });
  const today = formatter.format(now);
  const date = (value: unknown) =>
    typeof value === "string" ? Date.parse(value) : NaN;
  const event = (key: "next_rising" | "next_setting") => {
    const currentEvent = date(current.attributes?.[key]);
    if (
      Number.isFinite(currentEvent) &&
      formatter.format(currentEvent) === today
    )
      return currentEvent;
    let selected = NaN,
      newest = -Infinity;
    for (const row of history) {
      const reported = date(row.last_updated ?? row.last_changed);
      const time = date(row.attributes?.[key]);
      if (
        ["above_horizon", "below_horizon"].includes(row.state ?? "") &&
        Number.isFinite(time) &&
        Number.isFinite(reported) &&
        reported <= now &&
        reported <= time &&
        formatter.format(time) === today &&
        reported >= newest
      ) {
        selected = time;
        newest = reported;
      }
    }
    return selected;
  };
  const rise = event("next_rising"),
    set = event("next_setting");
  if (!Number.isFinite(rise) || !Number.isFinite(set) || set <= rise)
    return null;
  const phase = now < rise ? "before" : now >= set ? "after" : "daylight";
  // A timestamp window in disagreement with the actual sun state is not reliable.
  if ((phase === "daylight") !== (current.state === "above_horizon"))
    return null;
  return {
    rise,
    set,
    phase,
    totalMinutes: Math.round((set - rise) / 60000),
    remainingMinutes: Math.max(
      0,
      Math.ceil((set - Math.max(now, rise)) / 60000),
    ),
    progress: Math.max(0, Math.min(100, ((now - rise) / (set - rise)) * 100)),
  };
}
