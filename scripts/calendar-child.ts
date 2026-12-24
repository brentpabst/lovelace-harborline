/** Offline authoring for optional Calendar Card Pro v7.1.0.
 * It is not a Harborline resource and is never bundled or registered here. */
import type { JsonObject } from "./release-model.ts";
type Config = Record<string, unknown>;
const agendaBackground =
  "var(--harborline-hero-background, var(--harborline-ui-hero-background, #203a60))";
const agendaInk =
  "var(--harborline-hero-text, var(--harborline-ui-hero-text, #fffdf8))";
const agendaMuted = "var(--harborline-ui-hero-muted, #c4d4eb)";
const agendaLine = "var(--harborline-ui-hero-line, #29466d)";
const clampInt = (
  input: unknown,
  fallback: number,
  min: number,
  max: number,
) =>
  Number.isFinite(Number(input)) && input != null
    ? Math.min(max, Math.max(min, Math.trunc(Number(input))))
    : fallback;
export function calendarChild(cfg: Config, agenda = false): JsonObject {
  const raw = cfg.entities ?? (cfg.entity ? [cfg.entity] : []);
  if (!Array.isArray(raw)) throw Error("Calendar entities must be an array.");
  const entities = [
    ...new Map(
      raw.map((entry) => {
        const e = (
          typeof entry === "string" ? { entity: entry } : entry
        ) as Config;
        if (
          !e ||
          typeof e.entity !== "string" ||
          !/^calendar\.[a-z0-9_]+$/.test(e.entity)
        )
          throw Error("Invalid calendar entity");
        const source: JsonObject = { entity: e.entity };
        for (const key of ["name", "color"])
          if (typeof e[key] === "string") source[key] = e[key];
        for (const key of ["show_time", "show_location"])
          if (typeof e[key] === "boolean") source[key] = e[key];
        return [e.entity, source] as const;
      }),
    ).values(),
  ];
  const days = clampInt(cfg.days_to_show, 7, 1, 31);
  // The compact event cap, not the query window, controls the preview height.
  const previewDays = Math.min(days, clampInt(cfg.preview_days, days, 1, 31));
  return {
    type: "custom:calendar-card-pro",
    entities,
    view: "list",
    days_to_show: agenda ? days : previewDays,
    background_color: agenda ? agendaBackground : "transparent",
    vertical_line_width: "0px",
    today_indicator: false,
    day_separator_width: "1px",
    day_separator_color: agenda ? agendaLine : "var(--divider-color)",
    // Embedded Home preview: the outer accent shell already has its own padding.
    // CCP's documented spacing option accepts CSS lengths; in pinned v7.1.0
    // -12px reduces its built-in 16px vertical padding to 4px. Keep the date
    // column legible and spend that recovered space on the visible event rows.
    weekday_font_size: agenda ? "12px" : "13px",
    day_font_size: agenda ? "12px" : "16px",
    ...(agenda
      ? {
          event_color: agendaInk,
          weekday_color: agendaMuted,
          day_color: agendaMuted,
          month_color: agendaMuted,
          time_color: agendaMuted,
          location_color: agendaMuted,
          today_date_font_weight: "bold",
        }
      : {
          today_date_font_weight: "bold",
          additional_card_spacing: "-12px",
          event_spacing: "7px",
          day_spacing: "8px",
        }),
    month_font_size: "12px",
    event_font_size: "19px",
    show_time: cfg.show_time !== false,
    show_location: cfg.show_location !== false,
    show_past_events: true,
    past_event_opacity: 100,
    show_labels: false,
    show_description: false,
    show_countdown: false,
    show_now_indicator: false,
    show_single_allday_time: true,
    show_multiday_allday_time: true,
    split_multiday_events: false,
    toolbar: { show: false },
    tap_action: { action: "none" },
    hold_action: { action: "none" },
    event_tap_action: { action: "none" },
    event_hold_action: { action: "none" },
    allow_event_edit: false,
    allow_event_delete: false,
    open_links: false,
    title_max_lines: agenda ? 0 : 1,
    list: {
      date_vertical_alignment: "top",
      ...(agenda ? {} : { compact_events_to_show: 3 }),
    },
  };
}

/** Compose a read-only external agenda in the same generic drawer as other features. */
export function calendarDrawer(
  cfg: Config,
  id: string,
  title: unknown,
  unavailableText: string,
): JsonObject {
  const card = calendarChild(cfg, true);
  const days = card.days_to_show;
  return {
    id,
    title: typeof title === "string" && title.trim() ? title : "Calendar",
    subtitle: `Next ${days} ${days === 1 ? "day" : "days"}`,
    icon: "mdi:calendar-outline",
    trigger_label: "View calendar",
    unavailable_text: unavailableText,
    card,
  };
}
