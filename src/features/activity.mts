import {
  form,
  normalizedEditor,
  section,
  text,
  timelineEditorFields,
  timelineRangeAdapter,
  timelineRangeHours as RANGE_HOURS,
  timelineRoleDomains as ROLE_DOMAINS,
} from "../ui/editor-schema.mjs";
import { escapeHtml as escape } from "../ui/markup.mjs";
import type { HomeAssistant, EntityStates } from "../types.js";
import { resolveDeviceRoles } from "../device-entities.mjs";
import {
  activityDeviceRoles,
  describeActivityDevices,
  inferActivityRole,
  smartActivityTypes,
} from "./security-device-roles.mjs";
import { asset } from "../ui/assets.mjs";
import {
  attachHarborlineCardType,
  mobileLayoutReady,
  prepareHarborlineDrawer,
  preserveDrawerPosition,
  DrawerController,
} from "../ui/drawers.mjs";
import {
  cardHeader,
  choiceButton,
  connect,
  renderCardShell,
} from "../ui/chrome.mjs";
/* Reusable read-only Home Assistant Security activity card. */
const FILTERS = Object.freeze({
  all: "All events",
  alarm: "Alarm",
  entry: "Entry points",
  doorbell: "Doorbell",
  person: "Person",
  vehicle: "Vehicle",
  animal: "Animal",
  package: "Package",
  motion: "Motion",
});
const CAMERA_KINDS = Object.freeze({
  doorbell: { title: "Doorbell rang", phrase: "a doorbell ring", icon: "bell" },
  person: {
    title: "Person detected",
    phrase: "a person detection",
    icon: "person",
  },
  vehicle: {
    title: "Vehicle detected",
    phrase: "a vehicle detection",
    icon: "car",
  },
  animal: {
    title: "Animal detected",
    phrase: "an animal detection",
    icon: "paw",
  },
  package: {
    title: "Package detected",
    phrase: "a package detection",
    icon: "box",
  },
  motion: {
    title: "Motion detected",
    phrase: "a motion detection",
    icon: "motion",
  },
});
const SMART_TYPES = smartActivityTypes;
const ALARM_STATES = Object.freeze({
  disarmed: "disarmed",
  armed_home: "armed home",
  armed_away: "armed away",
  armed_night: "armed night",
  armed_vacation: "armed vacation",
  armed_custom_bypass: "armed with custom bypass",
  pending: "pending",
  triggered: "triggered",
});
const DAY = 24 * 3600 * 1000;
const REFRESH = 60 * 1000;
const OVERLAP = 5 * 60 * 1000;
const INITIAL_LIMIT = 12;
const UI_LIMIT = 120;
const MAX_SOURCES = 80;
const EVENT_STAMP =
  /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/i;
const ICONS = Object.freeze({
  shield: "M12 22s7-4 7-11V5l-7-3-7 3v6c0 7 7 11 7 11z",
  lock: "M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5z",
  door: "M5 21h14M7 21V3h10v18m-4-8h1",
  garage: "M3 21V9l9-6 9 6v12M6 21V11h12v10m-12-7h12m-12 3h12",
  window: "M4 4h16v16H4zM12 4v16M4 12h16",
  person: "M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 10v-3c0-4 16-4 16 0v3",
  car: "M4 16v-4l2-5h12l2 5v4M4 16h16v4m-16-4v4m3-7h1m8 0h1",
  paw: "M5 11a2 3 0 1 0 0-6 2 3 0 0 0 0 6zm5-4a2 3 0 1 0 0-6 2 3 0 0 0 0 6zm5 0a2 3 0 1 0 0-6 2 3 0 0 0 0 6zm4 4a2 3 0 1 0 0-6 2 3 0 0 0 0 6zM6 19c0-3 3-7 6-7s6 4 6 7c0 3-4 3-6 1-2 2-6 2-6-1z",
  bell: "M6 10a6 6 0 0 1 12 0v4l2 3H4l2-3zm4 10a2 2 0 0 0 4 0",
  motion: "M3 12h4l3-6 4 12 3-6h4",
  box: "M3 7l9-4 9 4v10l-9 4-9-4zm0 0 9 4 9-4m-9 4v10m-5-16 10 4",
});
const owns = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const available = (s: unknown): s is string =>
  typeof s === "string" && s !== "" && s !== "unavailable" && s !== "unknown";
const clean = (s, n = 120) =>
  typeof s === "string" ? s.trim().slice(0, n) : "";
const icon = (name) =>
  '<svg width="18" height="18" class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="' +
  (ICONS[name] ?? ICONS.shield) +
  '"/></svg>';
const roleIsEntry = (role) =>
  ["lock", "door", "window", "garage"].includes(role);
const fmtRange = (hours) => "Last " + hours + " hours";
const attrs = (row) => row?.a ?? row?.attributes ?? {};
const state = (row) => row?.s ?? row?.state;

export function normalizeSources(items: unknown): TimelineSource[] {
  if (!Array.isArray(items) || !items.length || items.length > MAX_SOURCES) {
    throw new Error(
      "Configure 1–" + MAX_SOURCES + " Security timeline sources.",
    );
  }
  const ids = new Set();
  return items.map((cfg) => {
    const entity = clean(cfg?.entity);
    const role = clean(cfg?.role);
    const label = clean(cfg?.label);
    if (
      !/^[a-z][a-z0-9_]*\.[a-z0-9_]+$/.test(entity) ||
      !label ||
      !owns(ROLE_DOMAINS, role) ||
      !ROLE_DOMAINS[role].includes(entity.split(".")[0]) ||
      ids.has(entity)
    ) {
      throw new Error(
        "Each Security timeline source needs a unique entity, a compatible role, and a label.",
      );
    }
    ids.add(entity);
    return {
      entity,
      role,
      label,
      point: (clean(cfg.point) || label).toLowerCase(),
      event: entity.startsWith("event."),
    };
  });
}

/** Resolve only a unique role-qualified device entity. Never query Recorder for
 * an ambiguous, unbound or unrelated device source. Legacy explicit rows retain
 * their original validation and read-only behavior. */
export function discoverActivitySources(items: unknown, hass?: HomeAssistant) {
  if (!Array.isArray(items) || !items.length || items.length > MAX_SOURCES) {
    throw new Error(
      "Configure 1–" + MAX_SOURCES + " Security timeline sources.",
    );
  }
  let unresolved = 0;
  const rows: unknown[] = [];
  const explicitlyBound = new Set(
    items.filter((row) => !row?.device).map((row) => row?.entity),
  );
  const discovered = new Set<string>();
  for (const row of items) {
    const explicitRole = clean(row?.role);
    const role = explicitRole || inferActivityRole(row ?? {}, hass);
    if (!role) {
      unresolved++;
      continue;
    }
    if (!owns(activityDeviceRoles, role))
      throw new Error("Choose a compatible Security timeline role.");
    if (!row?.device) {
      rows.push({
        ...row,
        role,
        label:
          clean(row.label) ||
          clean(hass?.states?.[row.entity]?.attributes?.friendly_name) ||
          clean(row.entity),
      });
      continue;
    }
    const { entity } = resolveDeviceRoles(hass, {
      device: row.device,
      roles: { entity: activityDeviceRoles[role] },
      overrides: { entity: row.entity },
    });
    if (!entity || explicitlyBound.has(entity) || discovered.has(entity)) {
      unresolved++;
      continue;
    }
    discovered.add(entity);
    rows.push({
      ...row,
      entity,
      role,
      label:
        clean(row.label) ||
        clean(hass?.states?.[entity]?.attributes?.friendly_name) ||
        entity,
    });
  }
  return { sources: rows.length ? normalizeSources(rows) : [], unresolved };
}
function toMs(value: string | number): number {
  if (Number.isFinite(value))
    return Math.abs(value as number) < 1e11
      ? (value as number) * 1000
      : (value as number);
  return typeof value === "string" ? Date.parse(value) : NaN;
}

function transitionTitle(role, current) {
  if (role === "alarm")
    return owns(ALARM_STATES, current)
      ? ["Alarm " + ALARM_STATES[current], "shield"]
      : null;
  if (role === "lock")
    return (
      {
        locked: ["locked", "lock"],
        unlocked: ["unlocked", "lock"],
        jammed: ["reported jammed", "lock"],
      }[current] ?? null
    );
  if (role === "door" || role === "window") {
    return current === "on"
      ? ["opened", role]
      : current === "off"
        ? ["closed", role]
        : null;
  }
  if (role === "garage")
    return current === "open"
      ? ["opened", "garage"]
      : current === "closed"
        ? ["closed", "garage"]
        : null;
  return null;
}

function cameraKind(source, row) {
  const eventType = clean(attrs(row).event_type).toLowerCase();
  if (source.role === "smart")
    return owns(SMART_TYPES, eventType) ? SMART_TYPES[eventType] : null;
  if (source.role === "doorbell" && eventType === "ring") return "doorbell";
  if (source.role === "motion" && eventType === "motion") return "motion";
  if (
    source.role === "package" &&
    (eventType === "package" || eventType === "detected")
  )
    return "package";
  return null;
}

function detect(source, kind, when, key) {
  return {
    key,
    when,
    kind,
    entity: source.entity,
    point: source.point,
    label: source.label,
    title: CAMERA_KINDS[kind].title,
    icon: CAMERA_KINDS[kind].icon,
  };
}

function timelineEvent(source, row, from, to) {
  const raw = state(row);
  const kind = cameraKind(source, row);
  if (!kind || typeof raw !== "string" || !EVENT_STAMP.test(raw)) return null;
  const when = Date.parse(raw);
  if (!Number.isFinite(when) || when <= from || when > to) return null;
  const eventId = clean(attrs(row).event_id, 180);
  // Multiple Protect zones can report one event. Without an ID, merge exact
  // readings from this entity only, never independent events in the same minute.
  const key = eventId
    ? ["protect", source.point, kind, eventId].join("|")
    : ["recorded", source.entity, kind, raw].join("|");
  return {
    ...detect(source, kind, when, key),
    recordState: raw,
    recordAttributes: attrs(row),
  };
}

export function mergeHistory(
  cached: TimelineEvent[],
  added: TimelineEvent[],
  from: number,
  to = Infinity,
): TimelineEvent[] {
  const unique = new Map();
  for (const e of [...cached, ...added]) {
    if (e.when <= from || e.when > to) continue;
    const prev = unique.get(e.key);
    if (!prev || prev.when > e.when) unique.set(e.key, e);
  }
  return Array.from(unique.values()).sort(
    (a, b) =>
      b.when - a.when ||
      a.title.localeCompare(b.title) ||
      a.key.localeCompare(b.key),
  );
}

export function parseHistory(
  raw: RecorderHistory,
  sources: TimelineSource[],
  from: number,
  to: number,
): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  for (const source of sources) {
    const rows =
      owns(raw, source.entity) && Array.isArray(raw[source.entity])
        ? raw[source.entity]
        : [];
    if (source.event) {
      for (const row of rows) {
        const event = timelineEvent(source, row, from, to);
        if (event) events.push(event);
      }
      continue;
    }
    // Recorder can send a synthetic start-time state, used only as a baseline.
    // Reconnecting from unknown/unavailable does not prove real door activity.
    const sorted = rows
      .map((row) => ({
        s: state(row),
        observed: toMs(
          row?.lu ?? row?.lc ?? row?.last_updated ?? row?.last_changed,
        ),
        changed: toMs(
          row?.lc ?? row?.last_changed ?? row?.lu ?? row?.last_updated,
        ),
      }))
      .filter(
        (row) => Number.isFinite(row.changed) && Number.isFinite(row.observed),
      )
      .sort((a, b) => a.observed - b.observed);
    let prev;
    for (const { s, changed: when } of sorted) {
      if (
        available(prev) &&
        available(s) &&
        s !== prev &&
        when > from &&
        when <= to
      ) {
        const key = ["state", source.entity, s, when].join("|");
        if (source.role === "motion" || source.role === "doorbell") {
          if (prev === "off" && s === "on")
            events.push({
              ...detect(source, source.role, when, key),
              recordState: s,
              previous: prev,
            });
        } else {
          const description = transitionTitle(source.role, s);
          if (Array.isArray(description)) {
            const [verb, glyph] = description;
            const kind = source.role === "alarm" ? "alarm" : "entry";
            events.push({
              key,
              when,
              kind,
              entity: source.entity,
              recordState: s,
              previous: prev,
              title: kind === "alarm" ? verb : source.label + " " + verb,
              icon: glyph,
              label: kind === "alarm" ? source.label : FILTERS.entry,
            });
          }
        }
      }
      prev = s;
    }
  }
  return mergeHistory([], events, from, to);
}

export function entryStatus(sources: TimelineSource[], states: EntityStates) {
  const points = new Map();
  for (const source of sources) {
    if (!roleIsEntry(source.role)) continue;
    const reading = states?.[source.entity]?.state;
    const p = points.get(source.point) ?? { alert: false, unknown: false };
    const known =
      source.role === "lock"
        ? ["locked", "unlocked", "jammed"].includes(reading)
        : source.role === "garage"
          ? ["open", "closed"].includes(reading)
          : ["on", "off"].includes(reading);
    p.alert ||= ["unlocked", "jammed", "open", "on"].includes(reading);
    p.unknown ||= !known;
    points.set(source.point, p);
  }
  const summary = { points: points.size, attention: 0, uncertain: 0 };
  for (const p of points.values()) {
    if (p.alert) summary.attention += 1;
    else if (p.unknown) summary.uncertain += 1;
  }
  return summary;
}

function supportedFilter(kind: string, sources: TimelineSource[]) {
  if (kind === "all") return true;
  if (kind === "entry") return sources.some((x) => roleIsEntry(x.role));
  if (kind === "alarm" || kind === "motion" || kind === "doorbell")
    return sources.some((x) => x.role === kind);
  return sources.some((x) => x.role === "smart" || x.role === kind);
}

function digestFor(status, events, done, errors) {
  const fragments = [];
  if (status.attention)
    fragments.push(
      status.attention === 1
        ? "1 entry point needs attention."
        : status.attention + " entry points need attention.",
    );
  if (status.uncertain)
    fragments.push(
      status.uncertain === 1
        ? "1 entry point has an unconfirmed status."
        : status.uncertain + " entry points have unconfirmed status.",
    );
  if (status.points && !status.attention && !status.uncertain)
    fragments.push("Configured entry points report closed or locked.");
  const recent = [];
  for (const event of events) {
    if (
      !owns(CAMERA_KINDS, event.kind) ||
      recent.some((e) => e.kind === event.kind && e.point === event.point)
    )
      continue;
    recent.push(event);
    if (recent.length >= 2) break;
  }
  if (recent.length) {
    fragments.push(
      "Recent recorded camera activity: " +
        recent
          .map((e) => CAMERA_KINDS[e.kind].phrase + " at " + e.label)
          .join(" and ") +
        ".",
    );
  } else if (!done) {
    fragments.push("Loading recorded activity…");
  } else if (errors) {
    fragments.push("Some recent activity could not be checked.");
  } else if (!events.length) {
    fragments.push("No events were recorded in this range.");
  }
  return fragments.join(" ") || "Showing recorded activity for this range.";
}

function formatter(hass: TimelineHass, options: Intl.DateTimeFormatOptions) {
  const locale = hass?.locale?.language || hass?.language || undefined;
  const timeZone = hass?.config?.time_zone;
  try {
    return new Intl.DateTimeFormat(locale, { timeZone, ...options });
  } catch {
    return new Intl.DateTimeFormat(undefined, options);
  }
}

const Base = globalThis.HTMLElement ?? (class {} as typeof HTMLElement);
export class HarborlineSecurityTimeline extends Base {
  declare _detail: HTMLDialogElement;
  declare _body: HTMLDivElement;
  declare _scrollObserver: IntersectionObserver;
  declare _ticker: ReturnType<typeof setInterval>;
  declare _generation: number;
  declare _limit: number;
  declare _range: number;
  declare _nextRefresh: number;
  declare _filter: string;
  declare _detailKey: string;
  declare _markup: string;
  declare _lastStateKey: string;
  declare _errors: Set<string>;
  declare _done: boolean;
  declare _fetching: boolean;
  declare _config: TimelineConfig;
  declare _configuredSources: unknown;
  declare _unresolvedSources: number;
  declare _hass: TimelineHass;
  declare _shown: TimelineEvent[];
  declare _filtered: TimelineEvent[];
  declare _partition: Record<string, TimelineSource[]>;
  declare _records: Record<
    string,
    { events: TimelineEvent[]; through: number }
  >;
  declare _row: (event: TimelineEvent, index: number) => string;
  declare _detailRequest: symbol;
  readonly #eventDrawer: DrawerController;

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    connect(this, this.shadowRoot);
    const link = document.createElement("link");
    link.rel = "stylesheet";
    const href = "__HARBORLINE_CSS__activity-01.css__";
    link.href = href;
    this._body = document.createElement("div");
    const base = document.createElement("link");
    base.rel = "stylesheet";
    base.href = asset("dashboard/styles/cards/base-refined.css");
    this._detail = document.createElement("dialog");
    this._detail.className = "event-dialog";
    this._detail.setAttribute("aria-labelledby", "security-event-title");
    this.#eventDrawer = new DrawerController(this._detail, {
      onClose: () => {
        this._detailRequest = null;
        if (!this.isConnected) return;
        const index =
          this._shown?.findIndex((row) => row.key === this._detailKey) ?? -1;
        const focus =
          index >= 0
            ? this._body.querySelector<HTMLElement>(
                '[data-event-index="' + index + '"]',
              )
            : this._body.querySelector<HTMLElement>(
                '[data-filter="' + this._filter + '"]',
              );
        this._observeMore();
        return focus;
      },
    });
    const scrollStyle = document.createElement("style");
    scrollStyle.textContent =
      typeof IntersectionObserver === "function"
        ? "[data-scroll-sentinel]{min-block-size:1px;position:relative}[data-scroll-sentinel] button:not(:focus){position:absolute;clip-path:inset(50%);inline-size:1px;block-size:1px;min-block-size:0;padding:0;overflow:hidden}"
        : "";
    this.shadowRoot.append(base, link, scrollStyle, this._body, this._detail);
    this._generation = 0;
    this._records = {};
    this._filter = "all";
    this._hass = null;
    this._markup = null;
    this._scrollObserver = null;
    this.shadowRoot.addEventListener("change", (e) => {
      if ((e.target as HTMLSelectElement).matches("[data-range]"))
        this._setRange(Number((e.target as HTMLSelectElement).value));
    });
    this.shadowRoot.addEventListener("click", (e) => {
      const button = (e.target as Element).closest("button");
      if (!button || button.disabled) return;
      const filter = button.dataset.filter;
      if (button.matches("[data-event-index]")) {
        const index = Number(button.dataset.eventIndex);
        const event = this._shown?.[index];
        if (event) void this._openRecord(event);
      } else if (owns(FILTERS, filter)) {
        this._filter = filter;
        this._limit = this._config.pageSize;
        this._render();
      } else if (button.matches("[data-more]")) {
        if (this._config.embedded) this._appendOlder(true);
        else {
          this._limit = Math.min(UI_LIMIT, this._limit + this._config.pageSize);
          this._render();
        }
      } else if (button.matches("[data-retry]")) {
        void this._refresh(true);
      }
    });
  }
  static getConfigForm() {
    const [sources, ...historyOptions] = timelineEditorFields();
    return form(
      [
        sources,
        text("title"),
        section("advanced", "Advanced history options", historyOptions, true),
      ],
      { range_hours: "Default history hours" },
      {
        range_hours: "Supported ranges: 6, 12, 24 and 48 hours.",
        sources:
          "Choose one compatible device or explicit entity per source. A unique source role is inferred; choose a role or entity override when ambiguous. Optional display label and related location group events from the same physical point. The timeline only reads Recorder history.",
        page_size: "Events per page (default 12).",
      },
    );
  }
  static getEditorAdapters() {
    return [timelineRangeAdapter(["range_hours"])];
  }
  static getConfigElement() {
    return normalizedEditor(this.getConfigForm(), this.getEditorAdapters(), {
      describe: (config, hass) => describeActivityDevices(config.sources, hass),
    });
  }
  static getStubConfig() {
    return { sources: [] };
  }
  setConfig(config: {
    sources: unknown;
    page_size?: number;
    range_hours?: number | string;
    title?: string;
    presentation?: string;
  }) {
    const { sources, unresolved } =
      config?.presentation !== "drawer" &&
      Array.isArray(config?.sources) &&
      config.sources.length === 0
        ? { sources: [], unresolved: 0 }
        : discoverActivitySources(config?.sources, this._hass);
    this._configuredSources = config?.sources;
    this._unresolvedSources = unresolved;
    const pageSize = Number.isInteger(config?.page_size)
      ? Math.min(30, Math.max(4, config.page_size))
      : INITIAL_LIMIT;
    this._config = {
      sources,
      title: clean(config?.title) || "Recent activity",
      pageSize,
      embedded: config?.presentation === "drawer",
    };
    const range = Number(config?.range_hours);
    this._range = RANGE_HOURS.includes(range) ? range : 24;
    this._partition = {
      state: sources.filter((x) => !x.event),
      event: sources.filter((x) => x.event),
    };
    this._filter = "all";
    this._reset();
    this._render();
    void this._refresh();
  }
  set hass(hass: TimelineHass) {
    const first = !this._hass && !!hass;
    this._hass = hass;
    this.toggleAttribute("harborline-ui-dark", hass?.themes?.darkMode === true);
    if (!this._config) return;
    if (
      Array.isArray(this._configuredSources) &&
      this._configuredSources.some(
        (row) => row?.device || !row?.role || !row?.label,
      )
    ) {
      const assigned = discoverActivitySources(this._configuredSources, hass);
      if (
        assigned.unresolved !== this._unresolvedSources ||
        JSON.stringify(assigned.sources) !==
          JSON.stringify(this._config.sources)
      ) {
        if (this._detail.open) this._detail.close();
        this._config.sources = assigned.sources;
        this._unresolvedSources = assigned.unresolved;
        this._partition = {
          state: assigned.sources.filter((x) => !x.event),
          event: assigned.sources.filter((x) => x.event),
        };
        this._filter = "all";
        this._reset();
        this._render();
        void this._refresh();
        return;
      }
    }
    const current = this._config.sources
      .filter((x) => roleIsEntry(x.role))
      .map((x) => hass?.states?.[x.entity]?.state ?? "")
      .join("|");
    if (first || current !== this._lastStateKey) {
      this._lastStateKey = current;
      this._render();
    }
    if (first) void this._refresh();
  }
  connectedCallback() {
    attachHarborlineCardType(this.shadowRoot);
    this._render();
    void this._refresh();
    clearInterval(this._ticker);
    this._ticker = setInterval(() => {
      if (document.visibilityState !== "hidden" && this.getClientRects().length)
        void this._refresh();
    }, REFRESH);
  }
  disconnectedCallback() {
    this._scrollObserver?.disconnect();
    this._scrollObserver = undefined;
    clearInterval(this._ticker);
    this._detailRequest = null;
    this.#eventDrawer.cancel();
    if (this._detail.open) this._detail.close();
  }
  getCardSize() {
    return 7;
  }

  async _openRecord(event: TimelineEvent) {
    this._detailKey = event.key;
    const ticket = Symbol();
    this._detailRequest = ticket;
    const now = Date.now();
    const fmt = formatter(this._hass, {
      dateStyle: "medium",
      timeStyle: "medium",
    });
    const query = new URLSearchParams({
      entity_id: event.entity,
      start_date: new Date(event.when - 15 * 60000).toISOString(),
      end_date: new Date(Math.min(now, event.when + 15 * 60000)).toISOString(),
      back: "1",
    });
    const protect =
      owns(CAMERA_KINDS, event.kind) && event.entity.startsWith("event.");
    const field = (name, val) =>
      "<dt>" + escape(name) + "</dt><dd>" + escape(val) + "</dd>";
    const show = (meta, note) => {
      const knownId = clean(meta.event_id, 180);
      const blocked =
        /(?:token|password|secret|^code$|^pin$|keyring|license_plate|face_name|person_name)/i;
      const printed = Object.entries(meta)
        .filter(([k, v]) => !blocked.test(k) && v != null)
        .slice(0, 30)
        .map(([key, v]) => {
          const labels = {
            event_type: "Detection type",
            event_source: "Protect event source",
            event_id: "Protect event ID",
            smart_detect_types: "Protect detection types",
            friendly_name: "Entity name",
          };
          const val = typeof v === "object" ? JSON.stringify(v) : String(v);
          return field(labels[key] ?? key, val?.slice(0, 600));
        })
        .join("");
      const match = protect
        ? knownId
          ? "This detection has a Protect event ID. Playback is not linked here."
          : "No Protect event ID is available for this exact detection. This is the Home Assistant record, not a video clip."
        : "";
      preserveDrawerPosition(this._detail, () => {
        this._detail.innerHTML =
          '<h2 id="security-event-title">' +
          escape(event.title) +
          "</h2><dl>" +
          field("Recorded", fmt.format(event.when)) +
          field("Entity", event.entity) +
          (event.previous
            ? field("State", event.previous + " → " + event.recordState)
            : "") +
          printed +
          "</dl>" +
          (note
            ? '<p class="record-note" role="status">' + escape(note) + "</p>"
            : "") +
          (match ? '<p class="record-note">' + escape(match) + "</p>" : "") +
          '<div class="record-actions"><a href="/history?' +
          escape(query.toString()) +
          '">Open HA History ↗</a><form method="dialog"><button autofocus>Close</button></form></div>';
        prepareHarborlineDrawer(
          this._detail,
          true,
          this._hass?.themes?.darkMode,
        );
      });
    };
    const cached = { ...event.recordAttributes };
    if (protect) {
      const current = this._hass?.states?.[event.entity];
      if (
        Date.parse(current?.state ?? "") === event.when &&
        clean(current?.attributes?.event_type) === clean(cached.event_type)
      ) {
        for (const key of ["event_id", "event_source", "smart_detect_types"]) {
          if (!cached[key] && current.attributes?.[key])
            cached[key] = current.attributes?.[key];
        }
      }
    }
    show(cached, protect ? "" : "Loading recorded attributes…");
    const opened = await this.#eventDrawer.open({
      current: () => this._detailRequest === ticket && this.isConnected,
    });
    if (!opened && (!this._detail.open || this._detailRequest !== ticket))
      return;
    if (protect) return;
    try {
      const result = await this._hass.callWS({
        type: "history/history_during_period",
        entity_ids: [event.entity],
        start_time: new Date(event.when - 3000).toISOString(),
        end_time: new Date(Math.min(now, event.when + 3000)).toISOString(),
        include_start_time_state: false,
        significant_changes_only: false,
        minimal_response: false,
        no_attributes: false,
      });
      if (this._detailRequest !== ticket || !this._detail.open) return;
      const row = (result?.[event.entity] ?? []).find(
        (x) =>
          state(x) === event.recordState &&
          Math.abs(
            toMs(x?.lc ?? x?.last_changed ?? x?.lu ?? x?.last_updated) -
              event.when,
          ) < 100,
      );
      show(
        row ? attrs(row) : {},
        row ? "" : "No additional attributes were retained for this change.",
      );
      this._detail.querySelector("button")?.focus({ preventScroll: true });
    } catch {
      if (this._detailRequest === ticket && this._detail.open)
        show({}, "Couldn’t load additional recorded attributes.");
    }
  }

  _setRange(value) {
    if (!RANGE_HOURS.includes(value) || value === this._range) return;
    this._range = value;
    this._reset();
    this._render();
    void this._refresh();
  }
  _reset() {
    this._generation++;
    this._records = {};
    this._errors = new Set();
    this._done = false;
    this._limit = this._config.pageSize;
    this._nextRefresh = 0;
    this._fetching = false;
  }
  _from(now = Date.now()) {
    return now - (this._range * DAY) / 24;
  }
  _visibleEvents(now) {
    return mergeHistory(
      this._records.state?.events ?? [],
      this._records.event?.events ?? [],
      this._from(now),
      now,
    );
  }
  async _refresh(force = false) {
    if (
      !this.isConnected ||
      !this._config?.sources.length ||
      this._fetching ||
      (!force && Date.now() < this._nextRefresh)
    )
      return;
    if (!this._hass) return;
    if (typeof this._hass.callWS !== "function") {
      this._errors = new Set(
        Object.keys(this._partition).filter((k) => this._partition[k].length),
      );
      this._done = true;
      this._render();
      return;
    }
    const seq = this._generation;
    const now = Date.now();
    const from = this._from(now);
    const callWS = this._hass.callWS.bind(this._hass);
    this._nextRefresh = now + REFRESH;
    this._fetching = true;
    this._render();
    try {
      await Promise.all(
        Object.entries(this._partition)
          .filter(([, sources]) => sources.length)
          .map(async ([group, sources]) => {
            const p = this._records[group];
            const start = Math.max(from, p ? p.through - OVERLAP : from);
            try {
              const raw = await callWS({
                type: "history/history_during_period",
                start_time: new Date(start).toISOString(),
                end_time: new Date(now).toISOString(),
                entity_ids: sources.map((x) => x.entity),
                include_start_time_state: true,
                significant_changes_only: group === "state",
                minimal_response: group === "state",
                no_attributes: group === "state",
              });
              if (seq !== this._generation) return;
              if (!raw || typeof raw !== "object" || Array.isArray(raw))
                throw new Error("Unexpected Recorder response");
              const fresh = parseHistory(raw, sources, start, now);
              this._records[group] = {
                events: mergeHistory(p?.events ?? [], fresh, from, now),
                through: now,
              };
              this._errors.delete(group);
            } catch {
              if (seq === this._generation) this._errors.add(group);
            }
          }),
      );
    } finally {
      if (seq === this._generation) {
        this._done = true;
        this._fetching = false;
        this._render();
      }
    }
  }
  _observeMore() {
    this._scrollObserver?.disconnect();
    const marker = this._body.querySelector("[data-scroll-sentinel]");
    if (
      !marker ||
      !this.isConnected ||
      typeof IntersectionObserver !== "function"
    )
      return;
    this._scrollObserver ??= new IntersectionObserver(
      (entries) => {
        if (
          this.isConnected &&
          !this._detail.open &&
          entries.some(
            (entry) =>
              entry.isIntersecting &&
              entry.target ===
                this._body.querySelector("[data-scroll-sentinel]"),
          )
        ) {
          this._appendOlder();
        }
      },
      {
        root:
          this.closest("[data-harborline-drawer-body]") ??
          this.closest("dialog"),
        rootMargin: "0px 0px 140px 0px",
      },
    );
    this._scrollObserver.observe(marker);
  }
  _appendOlder(keyboardOrClick = false) {
    const list = this._body.querySelector(".timeline");
    const footer = this._body.querySelector("[data-scroll-sentinel]");
    if (
      !list ||
      !footer ||
      !this._shown ||
      this._shown.length >= this._filtered.length
    )
      return;
    const start = this._shown.length;
    this._limit = start + this._config.pageSize;
    const older = this._filtered.slice(start, this._limit);
    list.insertAdjacentHTML(
      "beforeend",
      older.map((event, offset) => this._row(event, start + offset)).join(""),
    );
    this._shown.push(...older);
    // Keep current rows and scroll position intact. Moving focus is only for the manual fallback.
    if (keyboardOrClick)
      list
        .querySelector<HTMLElement>('[data-event-index="' + start + '"]')
        ?.focus();
    if (this._shown.length >= this._filtered.length) {
      this._scrollObserver?.disconnect();
      footer.replaceWith(this._makeEndNote());
    } else this._observeMore();
  }
  _makeEndNote() {
    const note = document.createElement("p");
    note.className = "footnote";
    note.textContent =
      "End of recorded activity for this filter and time range.";
    return note;
  }

  _render() {
    if (!this.isConnected && matchMedia("(max-width:700px)").matches) return;
    const gate = mobileLayoutReady;
    if (gate && !gate(this.shadowRoot, () => this._render())) return;
    if (!this._config || !this._body) return;
    const now = Date.now();
    const all = this._visibleEvents(now);
    const errors = this._errors.size;
    const status = entryStatus(this._config.sources, this._hass?.states);
    const text = this._config.sources.length
      ? digestFor(status, all, this._done, errors)
      : "Choose activity sources in the editor.";
    const selectable = supportedFilter(this._filter, this._config.sources);
    const filtered = all.filter(
      (e) => this._filter === "all" || this._filter === e.kind,
    );
    const shortened = filtered.slice(0, this._limit);
    const hour = formatter(this._hass, { hour: "numeric", minute: "2-digit" });
    const day = formatter(this._hass, { month: "short", day: "numeric" });
    const fullTime = formatter(this._hass, {
      dateStyle: "full",
      timeStyle: "short",
    });
    const today = day.format(now);
    const buttons = (keys) =>
      keys
        .map((key) =>
          choiceButton({
            value: key,
            label: FILTERS[key],
            selected: this._filter === key,
            kind: "filter",
          }),
        )
        .join("");
    const row = (e, index) => {
      const d = day.format(e.when);
      return (
        '<li class="event"><time datetime="' +
        new Date(e.when).toISOString() +
        '" aria-label="' +
        escape(fullTime.format(e.when)) +
        '">' +
        escape(hour.format(e.when)) +
        (d === today ? "" : "<small>" + escape(d) + "</small>") +
        '</time><span class="bubble">' +
        icon(e.icon) +
        '</span><span class="event-details"><strong>' +
        escape(e.title) +
        "</strong><small>" +
        escape(e.label) +
        '</small></span><button type="button" class="event-open" data-event-index="' +
        index +
        '" aria-label="Details for ' +
        escape(e.title) +
        '" aria-haspopup="dialog">Details ›</button></li>'
      );
    };
    const rows = shortened.map(row).join("");
    const anyLoaded = Object.keys(this._records).length > 0;
    const empty = !selectable
      ? this._unresolvedSources
        ? "Select compatible entities for the unmatched devices."
        : "No sources are configured for this filter."
      : !this._done
        ? "Loading activity from Home Assistant…"
        : errors
          ? anyLoaded
            ? "No matching events in the available history."
            : "Recorded activity is unavailable."
          : "No recorded events match this filter and range.";
    const retry =
      errors && this._done
        ? '<div class="notice" role="status"><span>' +
          (anyLoaded
            ? "Some history couldn’t be refreshed."
            : "Couldn’t load history.") +
          '</span><button type="button" data-retry' +
          (this._fetching ? " disabled" : "") +
          ">" +
          (this._fetching ? "Retrying…" : "Retry") +
          "</button></div>"
        : "";
    // Drawer chrome already supplies the outer surface and title. Reuse the same feed body.
    const embedded = this._config.embedded;
    const hasOlder = filtered.length > shortened.length;
    const more = !hasOlder
      ? ""
      : embedded
        ? '<div data-scroll-sentinel><button type="button" class="more" data-more>Load older events</button></div>'
        : this._limit < UI_LIMIT
          ? '<button type="button" class="more" data-more>Show more</button>'
          : "";
    const note =
      embedded && rows && !hasOlder && !this._fetching
        ? "End of recorded activity for this filter and time range."
        : !embedded && filtered.length > UI_LIMIT && this._limit >= UI_LIMIT
          ? "Showing the most recent " +
            UI_LIMIT +
            " matching events. Narrow the range to see fewer events."
          : "Only activity recorded by Home Assistant is shown.";
    const content =
      '<div class="digest"><h3 class="label">At a glance</h3><p>' +
      escape(text) +
      "</p></div>" +
      (this._unresolvedSources
        ? '<div class="notice" role="status"><span>Some selected devices need compatible entity overrides; their activity is not included.</span></div>'
        : "") +
      '<div class="controls"><label class="rangeline"><span>Show events from</span><select data-range aria-label="Activity time range">' +
      RANGE_HOURS.map(
        (h) =>
          '<option value="' +
          h +
          '"' +
          (h === this._range ? " selected" : "") +
          ">" +
          fmtRange(h) +
          "</option>",
      ).join("") +
      '</select></label><div class="filters main-filters" role="group" aria-label="Activity categories">' +
      buttons(["all", "alarm", "entry"]) +
      '</div><div class="filters type-filters" role="group" aria-label="Camera detection types">' +
      buttons([
        "doorbell",
        "person",
        "vehicle",
        "animal",
        "package",
        "motion",
      ]) +
      "</div></div>" +
      retry +
      (rows
        ? '<ul class="timeline" aria-label="Recorded events">' + rows + "</ul>"
        : '<p class="empty" role="status">' + empty + "</p>") +
      more +
      (embedded && hasOlder ? "" : '<p class="footnote">' + note + "</p>");
    const markup = embedded
      ? '<section aria-label="Recorded activity feed">' + content + "</section>"
      : renderCardShell(
          {
            className: "card activity-surface",
            label: this._config.title,
            header: cardHeader({ title: this._config.title }),
          },
          content,
        );
    const focus = this.shadowRoot.activeElement as HTMLElement;
    const eventToFocus = focus?.matches("[data-event-index]")
      ? this._shown?.[Number(focus.dataset.eventIndex)]?.key
      : undefined;
    this._shown = shortened;
    this._filtered = filtered;
    this._row = row;
    if (markup === this._markup) {
      this._observeMore();
      return;
    }
    const filterToFocus = focus?.dataset?.filter;
    const rangeToFocus = focus?.matches("[data-range]");
    const moreToFocus = focus?.matches("[data-more]");
    const retryToFocus = focus?.matches("[data-retry]");
    this._body.innerHTML = this._markup = markup;
    const eventIndex =
      eventToFocus === undefined
        ? -1
        : shortened.findIndex((event) => event.key === eventToFocus);
    const next =
      eventIndex >= 0
        ? this._body.querySelector<HTMLElement>(
            '[data-event-index="' + eventIndex + '"]',
          )
        : filterToFocus && owns(FILTERS, filterToFocus)
          ? this._body.querySelector<HTMLElement>(
              '[data-filter="' + filterToFocus + '"]',
            )
          : rangeToFocus
            ? this._body.querySelector<HTMLElement>("[data-range]")
            : moreToFocus
              ? (this._body.querySelector<HTMLElement>("[data-more]") ??
                this._body.querySelector<HTMLElement>(
                  '[data-filter="' + this._filter + '"]',
                ))
              : retryToFocus
                ? this._body.querySelector<HTMLElement>(
                    "[data-retry]:not([disabled])",
                  )
                : null;
    next?.focus({ preventScroll: true });
    this._observeMore();
  }
}

if (
  globalThis.customElements &&
  !customElements.get("harborline-security-timeline")
) {
  customElements.define(
    "harborline-security-timeline",
    HarborlineSecurityTimeline,
  );
  globalThis.customCards ??= [];
  globalThis.customCards.push({
    type: "harborline-security-timeline",
    name: "Harborline Security Timeline",
    description:
      "Read-only security activity from explicitly configured Home Assistant Recorder sources.",
    preview: true,
  });
}

interface TimelineSource {
  entity: string;
  role: string;
  label: string;
  point: string;
  event: boolean;
}
interface TimelineEvent {
  key: string;
  entity: string;
  when: number;
  kind: string;
  title: string;
  icon: string;
  label: string;
  point?: string;
  recordState: string;
  recordAttributes?: Record<string, unknown>;
  previous?: string;
}
interface TimelineConfig {
  sources: TimelineSource[];
  title: string;
  pageSize: number;
  embedded: boolean;
}
interface RecorderEntry {
  s?: string;
  state?: string;
  a?: Record<string, unknown>;
  attributes?: Record<string, unknown>;
  lc?: string | number;
  lu?: string | number;
  last_changed?: string | number;
  last_updated?: string | number;
}
type RecorderHistory = Record<string, RecorderEntry[]>;
type TimelineHass = HomeAssistant;
