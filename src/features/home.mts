import { escapeHtml as html } from "../ui/markup.mjs";
import { isEntityId as entityId } from "../entity-id.mjs";
import { asset } from "../ui/assets.mjs";
import {
  composedElements,
  connect,
  cardHeader,
  pill,
  renderCardShell,
} from "../ui/chrome.mjs";
import {
  attachHarborlineCardType,
  mobileLayoutReady,
  prepareHarborlineDrawer,
  drawerReady,
} from "../ui/drawers.mjs";
import { registerSecurityCard } from "./home-security.mjs";
import { registerStationCards } from "./station-weather.mjs";
import { createCurrentWeather } from "./current-weather.mjs";
// Navy Home Cards. Generated with npm run build.
// base.js
declare global {
  interface Window {
    customCards?: {
      type: string;
      name: string;
      description?: string;
      preview?: boolean;
    }[];
  }
}
const unavailable = (value) =>
  value == null || ["", "unknown", "unavailable"].includes(value);
function localDate(
  now: Date,
  timeZone: string,
  options: Intl.DateTimeFormatOptions,
  locale = "en-US",
) {
  try {
    return new Intl.DateTimeFormat(locale, { timeZone, ...options }).format(
      now,
    );
  } catch {
    return new Intl.DateTimeFormat("en-US", options).format(now);
  }
}
const paths = {
  cloud:
    '<path d="M7 19h11a4 4 0 0 0 .5-8A6.5 6.5 0 0 0 6 10a4.6 4.6 0 0 0 1 9Z"/>',
  rain: '<path d="M6.5 16h12a3.5 3.5 0 0 0 .2-7A6.2 6.2 0 0 0 7 8a4 4 0 0 0-.5 8ZM8 19l-1 2m6-2-1 2m6-2-1 2"/>',
  sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/>',
  moon: '<path d="M20 15A8 8 0 0 1 9 4a8.5 8.5 0 1 0 11 11Z"/>',
  lock: '<rect x="4" y="10" width="16" height="12" rx="2"/><path d="M7 10V7a5 5 0 0 1 10 0v3"/>',
  camera:
    '<rect x="2" y="6" width="13" height="12" rx="1"/><path d="m15 10 7-4v12l-7-4"/>',
  light: '<path d="M8 18h8M9 22h6M6.6 14.5A7 7 0 1 1 17.4 14.5L16 16H8Z"/>',
  arrow: '<path d="M3 12h17m-6-6 6 6-6 6"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
};
const icon = (name) =>
  `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${Object.hasOwn(paths, name) ? paths[name] : paths.cloud}</svg>`;
const homeAsset = (path) => new URL(path, new URL(asset("dashboard/"))).href;

const activeSectionStyles = new WeakMap<
  ShadowRoot,
  { link: HTMLLinkElement; owners: Set<NavyCard> }
>();
function syncSectionStyles(card: NavyCard) {
  if (!card.isConnected || card.cfg?.sections_style !== "even-gutters") {
    clearSectionStyles(card);
    return;
  }
  if (card.sectionStylesRoot) return;
  for (
    let root = card.getRootNode();
    root instanceof ShadowRoot;
    root = root.host.getRootNode()
  ) {
    if (root.host.localName !== "hui-sections-view") continue;
    let entry = activeSectionStyles.get(root);
    if (!entry) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = homeAsset("styles/theme/sections-gutters.css");
      entry = { link, owners: new Set() };
      activeSectionStyles.set(root, entry);
      root.append(link);
    }
    entry.owners.add(card);
    card.sectionStylesRoot = root;
    break;
  }
}
function clearSectionStyles(card: NavyCard) {
  const root = card.sectionStylesRoot;
  if (!root) return;
  const entry = activeSectionStyles.get(root);
  entry?.owners.delete(card);
  if (entry && entry.owners.size === 0) {
    entry.link.remove();
    activeSectionStyles.delete(root);
  }
  card.sectionStylesRoot = undefined;
}

function shadowStyles(root, paths) {
  const links = paths.map((path) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = homeAsset(path);
    return link;
  });
  root.prepend(...links);
}

interface NavyCardHooks {
  activate?(action: string): void;
  details?(action: string): {
    title: string;
    body: string;
    focusHeading?: boolean;
  };
  render(): string;
}
class NavyCard extends HTMLElement {
  declare static extraStylesheets?: string[];
  declare static cardSurface?: boolean;
  declare static getStubConfig?: () => object;
  declare sectionStylesRoot: ShadowRoot;
  declare content: HTMLDivElement;
  declare dialog: HTMLDialogElement;
  declare cfg: Record<string, any>;
  declare _hass: import("../types.js").HomeAssistant;
  declare previousDetail: string;
  declare previous: string;
  declare returnAction: string;
  declare drawerTicket: symbol;
  static stylesheet = null;
  static rows = 3;
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `<div id="content"></div><dialog aria-labelledby="dialog-title"></dialog>`;

    shadowStyles(
      this.shadowRoot,
      [
        "styles/cards/base-refined.css",
        (this.constructor as typeof NavyCard).stylesheet,
        ...((this.constructor as typeof NavyCard).extraStylesheets ?? []),
        "styles/cards/card-header.css",
        "__HARBORLINE_CSS__home-01.css__",
        (this.constructor as typeof NavyCard).cardSurface &&
          "styles/cards/card-surface-v3.css",
      ].filter(Boolean),
    );
    connect(this, this.shadowRoot);
    this.content = this.shadowRoot.querySelector<HTMLDivElement>("#content");
    this.dialog = this.shadowRoot.querySelector("dialog");
    this.dialog.addEventListener("close", () => {
      if (this.dialog.open) return;
      this.previousDetail = null;
      this.dialog.replaceChildren();
      this.focusAction(this.returnAction);
    });
    this.dialog.addEventListener("click", (e) => {
      if (e.target === this.dialog) this.dialog.close();
    });
    this.content.addEventListener("click", (e) => {
      const button = (e.target as Element).closest<HTMLButtonElement>(
        "button[data-action]",
      );
      if (button && !button.disabled)
        (this as this & NavyCardHooks).activate?.(button.dataset.action);
    });
  }
  setConfig(config) {
    this.cfg = { ...config };
    this.update();
  }
  set hass(value) {
    this._hass = value;
    this.toggleAttribute(
      "harborline-ui-dark",
      value?.themes?.darkMode === true,
    );
    this.update();
  }
  get hass() {
    return this._hass;
  }
  getCardSize() {
    return (this.constructor as typeof NavyCard).rows;
  }
  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: "auto", min_rows: 1 };
  }
  static get observedAttributes() {
    return ["compact"];
  }
  attributeChangedCallback() {
    this.update();
  }
  connectedCallback() {
    attachHarborlineCardType(this.shadowRoot);
    this.update();
  }
  get compact() {
    return this.hasAttribute("compact") || this.cfg?.compact === true;
  }
  get timezone() {
    return this.hass?.config?.time_zone;
  }
  get locale() {
    return this.hass?.locale?.language ?? this.hass?.language ?? "en-US";
  }
  entity(id) {
    return entityId(id) ? this.hass?.states?.[id] : undefined;
  }
  state(id) {
    return this.entity(id)?.state;
  }
  moreInfo(id) {
    if (!unavailable(this.state(id)))
      this.dispatchEvent(
        new CustomEvent("hass-more-info", {
          detail: { entityId: id },
          bubbles: true,
          composed: true,
        }),
      );
  }
  action(key, body, css = "pill", disabled = false) {
    return `<button type="button" class="${css}" data-action="${key}" ${disabled ? "disabled" : ""}>${body}</button>`;
  }
  homeStatusPill(action, config) {
    return pill(this, action, config, icon);
  }
  cardHeader(config) {
    return cardHeader(this, config, icon);
  }
  focusAction(key) {
    [...this.content.querySelectorAll<HTMLButtonElement>("button[data-action]")]
      .find(
        (b) =>
          b.dataset.action === key && !b.disabled && b.getClientRects().length,
      )
      ?.focus({ preventScroll: true });
  }
  open(key) {
    this.returnAction = key;
    this.syncDialog();
    if (this.dialog.open || !this.isConnected) return;
    const ticket = (this.drawerTicket = Symbol());
    const ready = drawerReady;
    if (this.dialog.classList.contains("harborline-detail-drawer")) {
      ready(this.dialog).then(() => {
        if (
          this.drawerTicket === ticket &&
          !this.dialog.open &&
          this.isConnected
        )
          this.dialog.showModal();
      });
    } else this.dialog.showModal();
  }
  syncDialog() {
    const data = (this as this & NavyCardHooks).details?.(this.returnAction);
    if (!data) return;
    const markup = `<h2 id="dialog-title"${data.focusHeading ? ' tabindex="-1" autofocus' : ""}>${html(data.title)}</h2>${data.body}<form method="dialog"><button class="pill" type="submit">Close</button></form>`;
    const drawerAllowed =
      this.returnAction !== "security-alarm" &&
      !String(this.returnAction ?? "").endsWith("-confirm");
    if (markup === this.previousDetail) {
      prepareHarborlineDrawer(
        this.dialog,
        drawerAllowed,
        this.hass?.themes?.darkMode,
      );
      return;
    }
    this.previousDetail = markup;
    const active = this.shadowRoot.activeElement;
    const hadFocus = this.dialog.contains(active);
    this.dialog.innerHTML = markup;
    prepareHarborlineDrawer(
      this.dialog,
      drawerAllowed,
      this.hass?.themes?.darkMode,
    );
    if (hadFocus) {
      const nextFocus =
        data.focusHeading && active?.id === "dialog-title"
          ? "#dialog-title"
          : active?.classList.contains("harborline-drawer-dismiss") &&
              drawerAllowed
            ? ".harborline-drawer-dismiss"
            : "button:not(.harborline-drawer-dismiss)";
      this.dialog
        .querySelector<HTMLElement>(nextFocus)
        ?.focus({ preventScroll: true });
    }
  }
  update() {
    if (!this.cfg || !this.content) return;
    if (!this.isConnected && matchMedia("(max-width:700px)").matches) return;
    if (!mobileLayoutReady(this.shadowRoot, () => this.update())) return;
    if (this.dialog.open) this.syncDialog();
    const result = (this as this & NavyCardHooks).render();
    if (result === this.previous) return;
    this.previous = result;
    const action = (this.shadowRoot.activeElement as HTMLElement)?.dataset
      .action;
    this.content.innerHTML = result;
    if (action && !this.dialog.open) this.focusAction(action);
  }
}

// cards/calendar.js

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
// A standalone title uses the same card-header CSS as Security and the other panels.
class NavySectionTitle extends NavyCard {
  static rows = 1;
  static stylesheet = "__HARBORLINE_CSS__home-02.css__";
  render() {
    if (!this.cfg?.title) return "";
    return this.cardHeader({
      title: this.cfg.title,
      subtitle: this.cfg.subtitle,
    });
  }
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
    return {
      schema: [
        { name: "title", selector: { text: {} } },
        {
          name: "entities",
          required: true,
          selector: {
            entity: { filter: [{ domain: "calendar" }], multiple: true },
          },
        },
        {
          name: "days_to_show",
          selector: { number: { min: 1, max: 31, step: 1, mode: "box" } },
        },
      ],
      computeLabel: ({ name }: { name: string }) =>
        ({ entities: "Calendars", days_to_show: "Days to show" })[name],
      computeHelper: ({ name }: { name: string }) =>
        name === "days_to_show" ? "Defaults to 14 days." : undefined,
      assertConfig: (cfg: Record<string, unknown>) => {
        if (
          cfg.entity !== undefined ||
          (cfg.entities !== undefined &&
            (!Array.isArray(cfg.entities) ||
              !cfg.entities.every((source) => entityId(source, "calendar"))))
        ) {
          throw new Error(
            "Use YAML to edit the legacy single calendar or per-calendar display options.",
          );
        }
      },
    };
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
      body: `<p class="micro">Next ${this.days} days</p><div class="agenda dialog-rows">${this.notice()}${this.rows()}</div>`,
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
        opensOnClick: wholeCard,
      },
      `${this.cardHeader({ title: heading ? label : null, kind: "eyebrow", action: "calendar", actionLabel: "View calendar", disabled: !this.sources?.length, wholeCard })}${heading ? `<h2>${html(title)}</h2>` : ""}<div class="events">${this.notice()}${this.rows(previewDays, 3)}</div>`,
    );
  }
}

// cards/weather.js

const NavyWeather = createCurrentWeather(NavyCard, {
  html,
  localDate,
  entityId,
});

/* Mobile team glance. Use Team Tracker's entity state, not a second ESPN fetch. */
export interface TeamMark {
  abbr: string;
  name?: string;
  logo?: string;
}
export interface TeamGame {
  title: string;
  subtitle: string;
  matchup: string;
  when: string;
  venue?: string;
  network?: string;
  score?: string;
  clock?: string;
  label?: string;
  teams?: TeamMark[];
  separator?: string;
}
class NavyTeamTracker extends NavyCard {
  declare pillGridItem: HTMLElement;
  declare failedLogos: Set<string>;
  declare scoreboardDetailsStyled: boolean;
  static stylesheet = "__HARBORLINE_CSS__home-03.css__";
  static rows = 1;
  static getStubConfig() {
    return { entity: "sensor.harborline_example_team" };
  }
  setConfig(cfg) {
    this.toggleAttribute("native-pill-width", cfg.grid_options?.columns === 6);
    super.setConfig(cfg);
    this.updatePillRow();
  }
  connectedCallback() {
    super.connectedCallback();
    this.updatePillRow();
  }
  disconnectedCallback() {
    this.pillGridItem?.removeAttribute("data-harborline-pill-row-start");
    this.pillGridItem = null;
  }
  updatePillRow() {
    if (!this.isConnected) return;
    if (!this.pillGridItem) {
      if (this.cfg?.start_row !== true) return;
      for (const node of composedElements(this)) {
        const item = node.closest?.<HTMLElement>(".card"),
          root = item?.getRootNode() as ShadowRoot;
        if (root?.host?.localName !== "hui-grid-section") continue;
        if (!root.querySelector("link[data-harborline-pill-row]")) {
          const link = document.createElement("link");
          link.rel = "stylesheet";
          link.href = homeAsset("__HARBORLINE_CSS__home-04.css__");
          link.dataset.harborlinePillRow = "";
          root.append(link);
        }
        this.pillGridItem = item;
        break;
      }
    }
    this.pillGridItem?.toggleAttribute(
      "data-harborline-pill-row-start",
      this.cfg?.start_row === true,
    );
  }

  constructor() {
    super();
    this.failedLogos = new Set();
    this.content.addEventListener(
      "error",
      (event) => {
        const image = event.target as HTMLImageElement;
        if (image?.matches?.("img.team-logo")) {
          this.failedLogos.add(image.src);
          image.remove();
        }
      },
      true,
    );
  }

  logoURL(value) {
    if (typeof value !== "string") return null;
    try {
      const url = new URL(value);
      if (
        url.origin !== "https://a.espncdn.com" ||
        url.username ||
        url.password ||
        !/^\/(?:i\/teamlogos\/|guid\/)/.test(url.pathname) ||
        !/\.png$/i.test(url.pathname)
      )
        return null;
      url.search = "";
      url.hash = "";
      return this.failedLogos.has(url.href) ? null : url.href;
    } catch {
      return null;
    }
  }

  teamMark(team: TeamMark) {
    const logo = this.logoURL(team.logo);
    if (!logo) return '<span class="team-mark">' + html(team.abbr) + "</span>";
    return (
      '<span class="team-mark" role="img" aria-label="' +
      html(team.name || team.abbr) +
      '">' +
      '<img class="team-logo" width="16" height="16" src="' +
      html(logo) +
      '" alt="" referrerpolicy="no-referrer">' +
      '<span class="team-mark-abbr" aria-hidden="true">' +
      html(team.abbr) +
      "</span></span>"
    );
  }

  game(): TeamGame {
    const state = entityId(this.cfg?.entity, "sensor")
      ? this.entity(this.cfg.entity)
      : null;
    const a = state?.attributes ?? {};
    const title =
      this.cfg?.title || a.team_name || a.team_abbr || "Team Tracker";
    const fallback = (subtitle) => ({
      title,
      subtitle,
      matchup: "",
      when: "",
      venue: "",
      network: "",
    });
    if (unavailable(state?.state)) return fallback("Scores unavailable");
    if (state.state === "NOT_FOUND") {
      const message = String(a.api_message ?? "");
      return fallback(
        /error|failed|timeout|exception|invalid|unavailable|unable|connection|non-?200/i.test(
          message,
        )
          ? "Scores unavailable"
          : "No game listed",
      );
    }
    if (state.state === "BYE") return fallback("Off this week");
    const id = state.state;
    if (!["PRE", "IN", "POST"].includes(id))
      return fallback("Scores unavailable");

    const separator = a.team_homeaway === "away" ? "@" : "vs";
    const teams =
      a.team_abbr && a.opponent_abbr
        ? [
            {
              abbr: a.team_abbr,
              name: a.team_long_name || a.team_name,
              logo: a.team_logo,
            },
            {
              abbr: a.opponent_abbr,
              name: a.opponent_long_name || a.opponent_name,
              logo: a.opponent_logo,
            },
          ]
        : [];
    const matchup = teams.length
      ? a.team_abbr + " " + separator + " " + a.opponent_abbr
      : a.event_name || title;
    const date = a.date ? new Date(a.date) : null;
    const validDate = date && Number.isFinite(date.getTime());
    let shortTime = "";
    let when = "";
    if (validDate) {
      const hour = localDate(
        date,
        this.timezone,
        { hour: "numeric", minute: "2-digit" },
        this.locale,
      );
      shortTime =
        localDate(date, this.timezone, { weekday: "short" }, this.locale) +
        " " +
        hour.replace(/:00(?=\s|$)/, "");
      when = localDate(
        date,
        this.timezone,
        {
          weekday: "long",
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
        },
        this.locale,
      );
    }
    const hasScore = (value) =>
      (typeof value === "number" || typeof value === "string") &&
      String(value).trim() !== "" &&
      Number.isFinite(Number(value));
    const score =
      (id === "IN" || id === "POST") &&
      hasScore(a.team_score) &&
      hasScore(a.opponent_score)
        ? a.team_score + "–" + a.opponent_score
        : "";
    const clockText =
      id === "IN" && typeof a.clock === "string" ? a.clock.trim() : "";
    const quarter = Number(a.quarter);
    const clock =
      !clockText ||
      /^(?:[-—]|n\/a|none|null|unknown|unavailable)$/i.test(clockText)
        ? ""
        : a.sport === "hockey" &&
            /^[0-9]{1,2}:[0-9]{2}$/.test(clockText) &&
            Number.isInteger(quarter) &&
            quarter > 0
          ? (["", "1st", "2nd", "3rd"][quarter] ||
              (quarter === 4 ? "OT" : quarter - 3 + "OT")) +
            " " +
            clockText
          : clockText;
    const label = id === "IN" ? "Live" : id === "POST" ? "Final" : "Upcoming";
    const subtitle =
      id === "PRE"
        ? shortTime || "Time TBD"
        : label + (score ? " · " + score : "");
    return {
      title: matchup,
      subtitle,
      matchup,
      when,
      score,
      clock,
      label,
      venue: a.venue,
      network: a.tv_network,
      teams,
      separator,
    };
  }

  render() {
    const game = this.game();
    const sport = this.entity(this.cfg.entity)?.attributes?.sport;
    const glyph =
      {
        hockey: "hockey-puck",
        football: "football",
        basketball: "basketball",
        baseball: "baseball",
        soccer: "soccer",
      }[sport] || "scoreboard-outline";
    const titleVisual = game.teams?.some((t) => this.logoURL(t.logo))
      ? '<span class="team-matchup">' +
        game.teams
          .map((t) => this.teamMark(t))
          .join("<span>" + html(game.separator) + "</span>") +
        "</span>"
      : null;
    const subtitle = [game.subtitle, game.clock].filter(Boolean).join(" · ");
    return this.homeStatusPill("team-tracker", {
      title: game.title,
      titleVisual,
      subtitle,
      glyph: '<ha-icon icon="mdi:' + glyph + '"></ha-icon>',
    });
  }

  activate(action) {
    if (action === "team-tracker") this.open(action);
  }

  details() {
    const g = this.game();
    const scoreboard = customElements.get(
      "harborline-ui-home-team-scoreboard",
    ) as typeof import("./hockey.mjs").NavyTeamScoreboard;
    const modal = scoreboard?.modalFor?.(this, g);
    if (modal) {
      if (!this.scoreboardDetailsStyled) {
        shadowStyles(this.shadowRoot, [scoreboard.stylesheet]);
        this.scoreboardDetailsStyled = true;
        this.dialog.addEventListener(
          "error",
          (event) => {
            const image = event.target as HTMLImageElement;
            if (image?.matches?.("img.team-logo")) {
              this.failedLogos.add(image.src);
              image.remove();
            }
          },
          true,
        );
      }
      return modal;
    }
    const status = [g.label, g.score, g.clock].filter(Boolean).join(" · ");
    const rows = [
      [null, status || g.subtitle],
      ["Start", g.when],
      ["Venue", g.venue],
      ["Watch", g.network],
    ];
    return {
      title: g.matchup || g.title,
      focusHeading: true,
      body: rows
        .filter(([, v]) => v)
        .map(
          ([k, v]) =>
            "<p>" +
            (k ? "<strong>" + html(k) + ":</strong> " : "") +
            html(v) +
            "</p>",
        )
        .join(""),
    };
  }
}

/* A shared-styled Home pill backed by the same HA action as the native shortcut card. */
class NavyAssistPill extends NavyCard {
  static rows = 1;
  static getStubConfig() {
    return { pipeline_id: "preferred", start_listening: false };
  }
  render() {
    return this.homeStatusPill("assist", {
      title: this.cfg?.title || "Assist",
      subtitle: "Open Home Assistant Assist",
      glyph: '<ha-icon icon="mdi:microphone"></ha-icon>',
    });
  }
  activate(key) {
    if (key !== "assist") return;
    this.dispatchEvent(
      new CustomEvent("hass-action", {
        bubbles: true,
        composed: true,
        detail: {
          action: "tap",
          config: {
            tap_action: {
              action: "assist",
              pipeline_id: this.cfg.pipeline_id || "preferred",
              start_listening: this.cfg.start_listening === true,
            },
          },
        },
      }),
    );
  }
}

const cards: [
  string,
  CustomElementConstructor & { getStubConfig?: () => object },
  string,
  string,
][] = [
  [
    "section-title",
    NavySectionTitle,
    "Section title",
    "Reusable title and optional subtitle using the shared card typography.",
  ],
  [
    "team-tracker",
    NavyTeamTracker,
    "Team Tracker",
    "Mobile game schedule and score pill.",
  ],
  [
    "assist",
    NavyAssistPill,
    "Assist",
    "Open the native Home Assistant voice assistant.",
  ],
  [
    "calendar",
    NavyCalendar,
    "Calendar",
    "Upcoming events from one or more Home Assistant calendars.",
  ],
  [
    "weather",
    NavyWeather as unknown as CustomElementConstructor,
    "Weather",
    "Conditions and optional local station readings.",
  ],
];
window.customCards ??= [];
for (const [key, ctor, name, description] of cards) {
  const type = "harborline-ui-home-" + key;
  if (!customElements.get(type)) {
    if (!ctor.getStubConfig)
      ctor.getStubConfig = () => (key === "alerts" ? { show_clear: true } : {});
    customElements.define(type, ctor);
  }
  if (!window.customCards.some((c) => c.type === type))
    window.customCards.push({
      type,
      name: "Navy Home · " + name,
      description,
      preview: key !== "alerts",
    });
}

registerStationCards({
  Base: NavyCard,
  Weather: NavyWeather,
  html,
  localDate,
  entityId,
  syncSectionStyles,
  clearSectionStyles,
});

registerSecurityCard({ Base: NavyCard, html, entityId });
export type { NavyCard, NavyTeamTracker };
