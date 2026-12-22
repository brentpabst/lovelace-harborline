import {
  asObjectField,
  choice,
  entity,
  entityRows,
  flag,
  form,
  normalizedEditor,
  number,
  records,
  section,
  text,
} from "../ui/editor-schema.mjs";
import { escapeHtml as html } from "../ui/markup.mjs";
import { isEntityId as entityId } from "../entity-id.mjs";
import { renderCardShell } from "../ui/chrome.mjs";
import {
  HarborlineCard as NavyCard,
  clearSectionStyles,
  localDate,
  registerStandardHomeCard,
  syncSectionStyles,
} from "../ui/lovelace-card.mjs";

// Calendar HTML is reduced to plain text without instantiating external content.
const calendarText = (text) =>
  typeof text === "string"
    ? text
        .replace(
          /<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)\s*>/gi,
          " ",
        )
        .replace(/<[^>]*>/g, " ")
        .replace(
          /&(?:amp|lt|gt|quot|apos|nbsp|#39);/g,
          (s) =>
            ({
              "&amp;": "&",
              "&lt;": "<",
              "&gt;": ">",
              "&quot;": '"',
              "&apos;": "'",
              "&nbsp;": " ",
              "&#39;": "'",
            })[s],
        )
        .replace(/\s+/g, " ")
        .trim()
    : "";
const datePart = (v) =>
  typeof v === "string" ? v : (v?.dateTime ?? v?.date_time ?? v?.date);
const dateKey = (d, tz) =>
  localDate(
    d,
    tz,
    { year: "numeric", month: "2-digit", day: "2-digit" },
    "sv-SE",
  );
function upcoming(events, now, tz, locale) {
  const today = dateKey(now, tz);
  const nextDay = new Date(today + "T00:00:00Z");
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  const tomorrow = nextDay.toISOString().slice(0, 10);
  return events
    .flatMap((event) => {
      const start = datePart(event?.start),
        end = datePart(event?.end);
      const allDay =
        typeof start === "string" && /^\d{4}-\d\d-\d\d$/.test(start);
      const d = new Date(allDay ? start + "T12:00:00Z" : start);
      if (!start || !Number.isFinite(+d)) return [];
      const key = allDay ? start : dateKey(d, tz);
      const endDateForDay = new Date(end);
      if (key < today) {
        if (allDay) {
          if (!(end > today)) return [];
        } else {
          if (!end || !Number.isFinite(+endDateForDay)) return [];
          const endKey = dateKey(endDateForDay, tz);
          const endsAtMidnight =
            localDate(endDateForDay, tz, {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
              hourCycle: "h23",
            }) === "00:00:00";
          if (endKey < today || (endKey === today && endsAtMidnight)) return [];
        }
      }
      const dayKey = key < today ? today : key;
      const timeOptions: Intl.DateTimeFormatOptions = {
        hour: "numeric",
        minute: "2-digit",
      };
      let time;
      if (allDay) {
        // Calendar date-only DTEND is exclusive; display the last occupied day.
        const exclusive =
          typeof end === "string" && /^\d{4}-\d\d-\d\d$/.test(end)
            ? new Date(end + "T12:00:00Z")
            : null;
        if (
          exclusive &&
          Number.isFinite(+exclusive) &&
          +exclusive - +d > 86400000
        ) {
          exclusive.setUTCDate(exclusive.getUTCDate() - 1);
          time =
            "All day · through " +
            localDate(
              exclusive,
              "UTC",
              { weekday: "short", month: "short", day: "numeric" },
              locale,
            );
        } else {
          time = "All day";
        }
      } else {
        const startText = localDate(d, tz, timeOptions, locale);
        const endDate = new Date(end);
        let endText = "";
        if (end && Number.isFinite(+endDate) && endDate > d) {
          const sameDay = dateKey(endDate, tz) === key;
          endText = localDate(
            endDate,
            tz,
            sameDay
              ? timeOptions
              : { month: "short", day: "numeric", ...timeOptions },
            locale,
          );
        }
        time =
          endText && endText !== startText
            ? startText + " – " + endText
            : startText;
      }
      return [
        {
          ts: +d,
          key: dayKey,
          allDay,
          source: event.navySource,
          options: event.navyOptions,
          location: calendarText(event.location),
          summary: event.summary ?? "Event",
          label:
            dayKey === today
              ? "Today"
              : dayKey === tomorrow
                ? "Tomorrow"
                : localDate(
                    d,
                    allDay ? "UTC" : tz,
                    { weekday: "short", month: "short", day: "numeric" },
                    locale,
                  ),
          time,
        },
      ];
    })
    .sort(
      (a, b) =>
        a.key.localeCompare(b.key) ||
        Number(b.allDay) - Number(a.allDay) ||
        a.ts - b.ts,
    );
}
class NavyCalendar extends NavyCard {
  declare timer: ReturnType<typeof setInterval>;
  declare request: symbol;
  declare events: any[];
  declare sources: { entity: string; name?: string; color?: string }[];
  declare days: number;
  declare next: number;
  declare failedCount: number;
  declare sourceKey: string;
  static cardSurface = true;
  static rows = 6;
  static stylesheet = "styles/cards/calendar-swoosh.css";
  static getConfigForm() {
    return form(
      [
        text("title"),
        entity("entity", ["calendar"]),
        records(
          "entities",
          {
            entity: asObjectField(
              entity("entity", ["calendar"], true),
              "Calendar",
            ),
            name: asObjectField(text("name"), "Display name"),
            color: asObjectField(
              { name: "color", selector: { text: { type: "color" } } },
              "Color",
            ),
            show_time: asObjectField(
              choice("show_time", [
                { value: "inherit", label: "Use card setting" },
                { value: "show", label: "Show" },
                { value: "hide", label: "Hide" },
              ]),
              "Show time",
            ),
            show_location: asObjectField(
              choice("show_location", [
                { value: "inherit", label: "Use card setting" },
                { value: "show", label: "Show" },
                { value: "hide", label: "Hide" },
              ]),
              "Show location",
            ),
          },
          "entity",
        ),
        number("days_to_show", 1, 31),
        number("preview_days", 1, 31),
        section(
          "display",
          "Display",
          [
            flag("show_heading", true),
            flag("show_time", true),
            flag("show_location", true),
            flag("whole_card_action", false),
            text("label"),
            choice("sections_style", [
              { value: "even-gutters", label: "Even Sections gutters" },
            ]),
          ],
          true,
        ),
      ],
      {
        entity: "Single calendar (fallback)",
        entities: "Calendar sources",
        days_to_show: "Days to show",
      },
      {
        entity:
          "Used when no calendar sources are configured. Add sources below for per-calendar display options.",
      },
    );
  }
  static getEditorAdapters() {
    return [
      {
        path: ["entities"],
        project: (value: unknown) => {
          const rows = entityRows(["entities"]).project(value);
          return Array.isArray(rows)
            ? rows.map((row) => ({
                ...row,
                show_time:
                  typeof row.show_time === "boolean"
                    ? row.show_time
                      ? "show"
                      : "hide"
                    : "inherit",
                show_location:
                  typeof row.show_location === "boolean"
                    ? row.show_location
                      ? "show"
                      : "hide"
                    : "inherit",
              }))
            : rows;
        },
        restore: (value: unknown) =>
          Array.isArray(value)
            ? value.map((row) => {
                const result = { ...row };
                for (const key of ["show_time", "show_location"]) {
                  if (row[key] === "show" || row[key] === "hide")
                    result[key] = row[key] === "show";
                  else delete result[key];
                }
                return result;
              })
            : value,
      },
    ];
  }
  static getConfigElement() {
    return normalizedEditor(this.getConfigForm(), this.getEditorAdapters());
  }
  setConfig(c) {
    const sourceList = c?.entities ?? (c?.entity ? [c.entity] : []);
    const options = Array.isArray(sourceList)
      ? sourceList.map((src) =>
          typeof src === "string" ? { entity: src } : src,
        )
      : null;
    if (!options || options.some((src) => !entityId(src?.entity, "calendar"))) {
      throw Error("Calendar sources must point to calendar.* entities.");
    }
    const sources = [
      ...new Map(options.map((src) => [src.entity, src])).values(),
    ];
    const sourceKey = JSON.stringify(sources);
    const days = Math.max(
      1,
      Math.min(31, Math.trunc(Number(c?.days_to_show) || 14)),
    );
    if (sourceKey !== this.sourceKey || days !== this.days) {
      this.request = null;
      this.events = null;
      this.next = 0;
      this.failedCount = 0;
    }
    this.sources = sources;
    this.sourceKey = sourceKey;
    this.days = days;
    super.setConfig(c);
    syncSectionStyles(this);
    void this.refresh();
  }
  set hass(h) {
    super.hass = h;
    void this.refresh();
  }
  get hass() {
    return super.hass;
  }
  connectedCallback() {
    super.connectedCallback();
    syncSectionStyles(this);
    void this.refresh();
    this.timer ??= setInterval(() => {
      this.update();
      void this.refresh();
    }, 30000);
  }
  disconnectedCallback() {
    clearSectionStyles(this);
    clearInterval(this.timer);
    this.timer = undefined;
    this.request = null;
  }
  async refresh() {
    if (
      !this.isConnected ||
      !this.hass?.callApi ||
      !this.sources?.length ||
      this.request ||
      Date.now() < (this.next ?? 0)
    )
      return;
    const token = Symbol();
    this.request = token;
    const start = new Date(Date.now() - 86400000),
      end = new Date(Date.now() + (this.days + 1) * 86400000);
    const params = new URLSearchParams({
      start: start.toISOString(),
      end: end.toISOString(),
    });
    const result = await Promise.allSettled(
      this.sources.map(async (options) => {
        const id = options.entity;
        const events = await this.hass.callApi(
          "GET",
          `calendars/${encodeURIComponent(id)}?${params}`,
        );
        if (!Array.isArray(events)) throw Error("Unexpected calendar response");
        const navySource =
          this.hass.states?.[id]?.attributes?.friendly_name || id;
        return events
          .filter((event) => event && typeof event === "object")
          .map((event) => ({ ...event, navySource, navyOptions: options }));
      }),
    );
    if (this.request !== token) return;
    this.failedCount = result.filter((r) => r.status === "rejected").length;
    this.events = result.flatMap((r) =>
      r.status === "fulfilled" ? r.value : [],
    );
    this.next = Date.now() + (this.failedCount ? 60000 : 300000);
    this.request = null;
    this.update();
  }
  rows(days = this.days, limit = Infinity) {
    const now = new Date(),
      today = dateKey(now, this.timezone);
    const cutoff = new Date(today + "T00:00:00Z");
    cutoff.setUTCDate(cutoff.getUTCDate() + days);
    const lastKey = cutoff.toISOString().slice(0, 10);
    const items = upcoming(this.events ?? [], now, this.timezone, this.locale)
      .filter((e) => e.key < lastKey)
      .slice(0, limit);
    if (!items.length)
      return `<p class="empty">${!this.sources?.length ? "Choose a calendar entity." : this.failedCount === this.sources.length ? "Calendars temporarily unavailable." : this.events ? `Nothing scheduled in the next ${days} days.` : "Loading upcoming events…"}</p>`;
    const groups = new Map();
    for (const e of items) {
      const opts = e.options || {};
      const when =
        (opts.show_time ?? this.cfg.show_time) !== false ? e.time : "";
      const location =
        (opts.show_location ?? this.cfg.show_location) !== false
          ? e.location
          : "";
      const detail = [when, location].filter(Boolean).join(" · ");
      if (!groups.has(e.key))
        groups.set(e.key, {
          label: e.label,
          monthDay: ["Today", "Tomorrow"].includes(e.label)
            ? e.key.slice(5).replace("-", "/")
            : "",
          events: [],
        });
      groups
        .get(e.key)
        .events.push(
          `<div class="event" role="listitem"><div class="event-content"><span class="event-name" title="${html(e.summary + (e.source ? " · " + e.source : ""))}">${html(e.summary)}</span>${detail ? `<span class="event-detail" title="${html(detail)}">${html(detail)}</span>` : ""}</div></div>`,
        );
    }
    return Array.from(
      groups.values(),
      (g) =>
        `<section class="event-day" aria-label="${html(g.label)}"><h3 class="event-date">${html(g.label)}${g.monthDay ? `<br><small>${html(g.monthDay)}</small>` : ""}</h3><div class="day-events" role="list">${g.events.join("")}</div></section>`,
    ).join("");
  }
  notice() {
    return this.failedCount && this.failedCount < this.sources.length
      ? `<p class="micro">Some calendars are temporarily unavailable.</p>`
      : "";
  }
  details() {
    return {
      title: this.cfg.label ?? "Family calendar",
      body: `<p class="micro">Next ${this.days} days</p><div class="agenda dialog-rows" data-harborline-drawer-body>${this.notice()}${this.rows()}</div>`,
    };
  }
  activate(key) {
    this.open(key);
  }
  render() {
    const label = this.cfg.label ?? "Family calendar",
      title = this.cfg.title ?? "Coming up";
    const previewDays = Math.min(
      this.days,
      Math.max(1, Math.trunc(Number(this.cfg.preview_days) || 3)),
    );
    const heading = this.cfg.show_heading !== false;
    const wholeCard =
      this.cfg.whole_card_action === true && !!this.sources?.length;
    return renderCardShell(
      {
        className: `agenda ${this.compact ? "compact" : ""}`,
        variant: "hero",
        label,
        activation: wholeCard ? "card" : "button",
        header: this.cardHeader({
          title: heading ? label : null,
          kind: "eyebrow",
          action: "calendar",
          actionLabel: "View calendar",
          disabled: !this.sources?.length,
        }),
      },
      `${heading ? `<h2>${html(title)}</h2>` : ""}<div class="events">${this.notice()}${this.rows(previewDays, 3)}</div>`,
    );
  }
}

registerStandardHomeCard(
  "calendar",
  NavyCalendar,
  "Calendar",
  "Upcoming events from one or more Home Assistant calendars.",
);
