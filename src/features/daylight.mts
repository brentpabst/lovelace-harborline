type SunObservation = {
  state?: string;
  attributes?: Record<string, unknown>;
  last_updated?: string;
  last_changed?: string;
};

// Only use today's event instants provided by HA. Once an event passes,
// next_rising/next_setting refer to a later day; recover the previous scheduled
// instant from Recorder's actual Sun attributes or a witnessed horizon transition,
// not by subtracting 24 hours.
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
    if (Number.isFinite(selected)) return selected;
    // Native Sun excludes next_* attributes from Recorder. A transition
    // can supply the actual event, but an initial snapshot or a gap around
    // an unavailable state/restart cannot. Sun normally reports frequently;
    // require consecutive opposite states with a bounded observation gap.
    const target = key === "next_rising" ? "above_horizon" : "below_horizon";
    const opposite =
      target === "above_horizon" ? "below_horizon" : "above_horizon";
    const candidates = new Set<number>();
    for (let i = 1; i < history.length; i++) {
      const previous = history[i - 1],
        row = history[i];
      if (previous.state !== opposite || row.state !== target) continue;
      const previousReport = date(
        previous.last_updated ?? previous.last_changed,
      );
      const report = date(row.last_updated ?? row.last_changed);
      const changed = date(row.last_changed ?? row.last_updated);
      if (
        Number.isFinite(previousReport) &&
        Number.isFinite(report) &&
        Number.isFinite(changed) &&
        previousReport < changed &&
        changed <= report &&
        report <= now &&
        report - previousReport <= 3600000 &&
        formatter.format(changed) === today
      )
        candidates.add(changed);
    }
    return candidates.size === 1 ? [...candidates][0] : NaN;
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
