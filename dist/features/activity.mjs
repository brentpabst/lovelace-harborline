import { asset, isDashboardRoute } from "../ui/assets.mjs";
import { attachHarborlineCardType, mobileLayoutReady, prepareHarborlineDrawer, drawerReady } from "../ui/drawers.mjs";
import { choiceButton } from "../ui/chrome.mjs";
import { connect } from "../ui/chrome.mjs";
/* Reusable read-only Home Assistant Security activity card. */
const RANGE_HOURS = [6, 12, 24, 48];
const ROLE_DOMAINS = Object.freeze({
  alarm: ["alarm_control_panel"], lock: ["lock"], garage: ["cover"],
  door: ["binary_sensor"], window: ["binary_sensor"],
  smart: ["event"], motion: ["event", "binary_sensor"],
  doorbell: ["event", "binary_sensor"], package: ["event"],
});
const FILTERS = Object.freeze({
  all: "All events", alarm: "Alarm", entry: "Entry points",
  doorbell: "Doorbell", person: "Person", vehicle: "Vehicle",
  animal: "Animal", package: "Package", motion: "Motion",
});
const CAMERA_KINDS = Object.freeze({
  doorbell: { title: "Doorbell rang", phrase: "a doorbell ring", icon: "bell" },
  person: { title: "Person detected", phrase: "a person detection", icon: "person" },
  vehicle: { title: "Vehicle detected", phrase: "a vehicle detection", icon: "car" },
  animal: { title: "Animal detected", phrase: "an animal detection", icon: "paw" },
  package: { title: "Package detected", phrase: "a package detection", icon: "box" },
  motion: { title: "Motion detected", phrase: "a motion detection", icon: "motion" },
});
const SMART_TYPES = Object.freeze({ person: "person", vehicle: "vehicle", car: "vehicle", animal: "animal", pet: "animal", package: "package" });
const ALARM_STATES = Object.freeze({
  disarmed: "disarmed", armed_home: "armed home", armed_away: "armed away",
  armed_night: "armed night", armed_vacation: "armed vacation",
  armed_custom_bypass: "armed with custom bypass", pending: "pending", triggered: "triggered",
});
const DAY = 24 * 3600 * 1000;
const REFRESH = 60 * 1000;
const OVERLAP = 5 * 60 * 1000;
const INITIAL_LIMIT = 12;
const UI_LIMIT = 120;
const MAX_SOURCES = 80;
const EVENT_STAMP = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/i;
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
const available = (s) => typeof s === "string" && s !== "" && s !== "unavailable" && s !== "unknown";
const clean = (s, n = 120) => typeof s === "string" ? s.trim().slice(0, n) : "";
const escape = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const icon = (name) => '<svg width="18" height="18" class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="' + (ICONS[name] ?? ICONS.shield) + '"/></svg>';
const roleIsEntry = (role) => ["lock", "door", "window", "garage"].includes(role);
const fmtRange = (hours) => "Last " + hours + " hours";
const attrs = (row) => row?.a ?? row?.attributes ?? {};
const state = (row) => row?.s ?? row?.state;

export function normalizeSources(items) {
  if (!Array.isArray(items) || !items.length || items.length > MAX_SOURCES) {
    throw new Error("Configure 1–" + MAX_SOURCES + " Security timeline sources.");
  }
  const ids = new Set();
  return items.map((cfg) => {
    const entity = clean(cfg?.entity);
    const role = clean(cfg?.role);
    const label = clean(cfg?.label);
    if (!/^[a-z][a-z0-9_]*\.[a-z0-9_]+$/.test(entity) || !label || !owns(ROLE_DOMAINS, role)
        || !ROLE_DOMAINS[role].includes(entity.split(".")[0]) || ids.has(entity)) {
      throw new Error("Each Security timeline source needs a unique entity, a compatible role, and a label.");
    }
    ids.add(entity);
    return { entity, role, label, point: (clean(cfg.point) || label).toLowerCase(), event: entity.startsWith("event.") };
  });
}

function toMs(value) {
  if (Number.isFinite(value)) return Math.abs(value) < 1e11 ? value * 1000 : value;
  return typeof value === "string" ? Date.parse(value) : NaN;
}

function transitionTitle(role, current) {
  if (role === "alarm") return owns(ALARM_STATES, current) ? ["Alarm " + ALARM_STATES[current], "shield"] : null;
  if (role === "lock") return ({ locked: ["locked", "lock"], unlocked: ["unlocked", "lock"], jammed: ["reported jammed", "lock"] })[current] ?? null;
  if (role === "door" || role === "window") {
    return current === "on" ? ["opened", role] : current === "off" ? ["closed", role] : null;
  }
  if (role === "garage") return current === "open" ? ["opened", "garage"] : current === "closed" ? ["closed", "garage"] : null;
  return null;
}

function cameraKind(source, row) {
  const eventType = clean(attrs(row).event_type).toLowerCase();
  if (source.role === "smart") return owns(SMART_TYPES, eventType) ? SMART_TYPES[eventType] : null;
  if (source.role === "doorbell" && eventType === "ring") return "doorbell";
  if (source.role === "motion" && eventType === "motion") return "motion";
  if (source.role === "package" && (eventType === "package" || eventType === "detected")) return "package";
  return null;
}

function detect(source, kind, when, key) {
  return { key, when, kind, entity: source.entity, point: source.point, label: source.label, title: CAMERA_KINDS[kind].title, icon: CAMERA_KINDS[kind].icon };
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
  return { ...detect(source, kind, when, key), recordState: raw, recordAttributes: attrs(row) };
}

export function mergeHistory(cached, added, from, to = Infinity) {
  const unique = new Map();
  for (const e of [...cached, ...added]) {
    if (e.when <= from || e.when > to) continue;
    const prev = unique.get(e.key);
    if (!prev || prev.when > e.when) unique.set(e.key, e);
  }
  return Array.from(unique.values()).sort((a, b) => b.when - a.when || a.title.localeCompare(b.title) || a.key.localeCompare(b.key));
}

export function parseHistory(raw, sources, from, to) {
  const events = [];
  for (const source of sources) {
    const rows = owns(raw, source.entity) && Array.isArray(raw[source.entity]) ? raw[source.entity] : [];
    if (source.event) {
      for (const row of rows) {
        const event = timelineEvent(source, row, from, to);
        if (event) events.push(event);
      }
      continue;
    }
    // Recorder can send a synthetic start-time state, used only as a baseline.
    // Reconnecting from unknown/unavailable does not prove real door activity.
    const sorted = rows.map(row => ({
      s: state(row),
      observed: toMs(row?.lu ?? row?.lc ?? row?.last_updated ?? row?.last_changed),
      changed: toMs(row?.lc ?? row?.last_changed ?? row?.lu ?? row?.last_updated),
    })).filter(row => Number.isFinite(row.changed) && Number.isFinite(row.observed)).sort((a, b) => a.observed - b.observed);
    let prev;
    for (const { s, changed: when } of sorted) {
      if (available(prev) && available(s) && s !== prev && when > from && when <= to) {
        const key = ["state", source.entity, s, when].join("|");
        if (source.role === "motion" || source.role === "doorbell") {
          if (prev === "off" && s === "on") events.push({ ...detect(source, source.role, when, key), recordState: s, previous: prev });
        } else {
          const description = transitionTitle(source.role, s);
          if (Array.isArray(description)) {
            const [verb, glyph] = description;
            const kind = source.role === "alarm" ? "alarm" : "entry";
            events.push({ key, when, kind, entity: source.entity, recordState: s, previous: prev, title: kind === "alarm" ? verb : source.label + " " + verb, icon: glyph, label: kind === "alarm" ? source.label : FILTERS.entry });
          }
        }
      }
      prev = s;
    }
  }
  return mergeHistory([], events, from, to);
}

export function entryStatus(sources, states) {
  const points = new Map();
  for (const source of sources) {
    if (!roleIsEntry(source.role)) continue;
    const reading = states?.[source.entity]?.state;
    const p = points.get(source.point) ?? { alert: false, unknown: false };
    const known = source.role === "lock"
      ? ["locked", "unlocked", "jammed"].includes(reading)
      : source.role === "garage" ? ["open", "closed"].includes(reading)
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

function supportedFilter(kind, sources) {
  if (kind === "all") return true;
  if (kind === "entry") return sources.some(x => roleIsEntry(x.role));
  if (kind === "alarm" || kind === "motion" || kind === "doorbell") return sources.some(x => x.role === kind);
  return sources.some(x => x.role === "smart" || x.role === kind);
}

function digestFor(status, events, done, errors) {
  const fragments = [];
  if (status.attention) fragments.push(status.attention === 1 ? "1 entry point needs attention." : status.attention + " entry points need attention.");
  if (status.uncertain) fragments.push(status.uncertain === 1 ? "1 entry point has an unconfirmed status." : status.uncertain + " entry points have unconfirmed status.");
  if (status.points && !status.attention && !status.uncertain) fragments.push("Configured entry points report closed or locked.");
  const recent = [];
  for (const event of events) {
    if (!owns(CAMERA_KINDS, event.kind) || recent.some(e => e.kind === event.kind && e.point === event.point)) continue;
    recent.push(event);
    if (recent.length >= 2) break;
  }
  if (recent.length) {
    fragments.push("Recent recorded camera activity: " + recent.map(e => CAMERA_KINDS[e.kind].phrase + " at " + e.label).join(" and ") + ".");
  } else if (!done) {
    fragments.push("Loading recorded activity…");
  } else if (errors) {
    fragments.push("Some recent activity could not be checked.");
  } else if (!events.length) {
    fragments.push("No events were recorded in this range.");
  }
  return fragments.join(" ") || "Showing recorded activity for this range.";
}

function formatter(hass, options) {
  const locale = hass?.locale?.language || hass?.language || undefined;
  const timeZone = hass?.config?.time_zone;
  try { return new Intl.DateTimeFormat(locale, { timeZone, ...options }); }
  catch { return new Intl.DateTimeFormat(undefined, options); }
}

const Base = globalThis.HTMLElement ?? class {};
export class HarborlineSecurityTimeline extends Base {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    connect(this,this.shadowRoot);
    const link = document.createElement("link");
    link.rel = "stylesheet";
    const href = "data:text/css;base64,Omhvc3QgewogIC0tdGltZWxpbmUtY2FyZDogdmFyKC0taGFyYm9ybGluZS1zZWN1cml0eS1jYXJkLCB2YXIoLS1oYXJib3JsaW5lLXVpLXN1cmZhY2UsICMxYTI3MzkpKTsKICAtLXRpbWVsaW5lLWxpbmU6IHZhcigtLWhhcmJvcmxpbmUtc2VjdXJpdHktbGluZSwgdmFyKC0taGFyYm9ybGluZS11aS1saW5lLCAjMzA0NDVlKSk7CiAgLS10aW1lbGluZS1pbms6IHZhcigtLWhhcmJvcmxpbmUtc2VjdXJpdHktaW5rLCB2YXIoLS1oYXJib3JsaW5lLXVpLWluaywgI2VlZjNmYikpOwogIC0tdGltZWxpbmUtbXV0ZWQ6IHZhcigtLWhhcmJvcmxpbmUtc2VjdXJpdHktbXV0ZWQsIHZhcigtLWhhcmJvcmxpbmUtdWktbXV0ZWQsICNhOWJjZDMpKTsKICAtLXRpbWVsaW5lLWFjY2VudDogdmFyKC0taGFyYm9ybGluZS1zZWN1cml0eS1hY2NlbnQsIHZhcigtLWhhcmJvcmxpbmUtdWktYWNjZW50LCAjYmRkNmZjKSk7CiAgLS10aW1lbGluZS1hbWJlcjogdmFyKC0taGFyYm9ybGluZS1zZWN1cml0eS1hbWJlciwgdmFyKC0taGFyYm9ybGluZS11aS1jYXV0aW9uLCAjZjdjZDg2KSk7CiAgLS10aW1lbGluZS1kaWdlc3Q6IHZhcigtLWhhcmJvcmxpbmUtc2VjdXJpdHktZGlnZXN0LCB2YXIoLS1oYXJib3JsaW5lLXVpLXRpbnQsICMyMTM2NTEpKTsKICAtLXRpbWVsaW5lLWRpZ2VzdC1ib3JkZXI6IHZhcigtLWhhcmJvcmxpbmUtc2VjdXJpdHktZGlnZXN0LWJvcmRlciwgdmFyKC0taGFyYm9ybGluZS11aS1saW5lLCAjMzc0ZjcwKSk7CiAgLS10aW1lbGluZS1waWxsOiB2YXIoLS1oYXJib3JsaW5lLXNlY3VyaXR5LXBpbGwsIHZhcigtLWhhcmJvcmxpbmUtdWktdGludCwgIzI0MzU0YikpOwogIC0tdGltZWxpbmUtc2VsZWN0ZWQ6IHZhcigtLWhhcmJvcmxpbmUtc2VjdXJpdHktc2VsZWN0ZWQsIHZhcigtLWhhcmJvcmxpbmUtdWktcmFpc2VkLCAjMzQ1MTc0KSk7CiAgLS10aW1lbGluZS1zZWxlY3RlZC1ib3JkZXI6IHZhcigtLWhhcmJvcmxpbmUtc2VjdXJpdHktc2VsZWN0ZWQtYm9yZGVyLCB2YXIoLS1oYXJib3JsaW5lLXVpLWFjY2VudCwgIzU4NzU5OCkpOwogIC0tdGltZWxpbmUtc2VsZWN0ZWQtaW5rOiB2YXIoLS1oYXJib3JsaW5lLXNlY3VyaXR5LXNlbGVjdGVkLWluaywgdmFyKC0taGFyYm9ybGluZS11aS1pbmssICNmMGY2ZmYpKTsKICAtLXRpbWVsaW5lLXJhbmdlLWJvcmRlcjogdmFyKC0taGFyYm9ybGluZS1zZWN1cml0eS1yYW5nZS1ib3JkZXIsIHZhcigtLWhhcmJvcmxpbmUtdWktbGluZSwgIzQ2NjE3ZikpOwogIC0tdGltZWxpbmUtcmFkaXVzOiB2YXIoLS1oYXJib3JsaW5lLXNlY3VyaXR5LXJhZGl1cywgdmFyKC0taGFyYm9ybGluZS11aS1yYWRpdXMtY2FyZCwyMnB4KSk7CiAgLS10aW1lbGluZS1mb250OiB2YXIoLS1oYXJib3JsaW5lLXNlY3VyaXR5LWZvbnQsIHZhcigtLWhhcmJvcmxpbmUtdWktZm9udC11aSxBcmlhbCxzYW5zLXNlcmlmKSk7CiAgZGlzcGxheTogYmxvY2s7CiAgbWluLWlubGluZS1zaXplOiAwOwogIGNvbnRhaW5lci10eXBlOiBpbmxpbmUtc2l6ZTsKICBjb2xvcjogdmFyKC0tdGltZWxpbmUtaW5rKTsKICBmb250OiA0MDAgMTRweC8xLjM1IHZhcigtLXRpbWVsaW5lLWZvbnQpOwp9CiosICo6OmJlZm9yZSwgKjo6YWZ0ZXIgeyBib3gtc2l6aW5nOiBib3JkZXItYm94OyB9Ci5jYXJkIHsKICBkaXNwbGF5OiBibG9jazsKICBtaW4taW5saW5lLXNpemU6IDA7CiAgYmFja2dyb3VuZDogdmFyKC0tdGltZWxpbmUtY2FyZCk7CiAgY29sb3I6IHZhcigtLXRpbWVsaW5lLWluayk7CiAgYm9yZGVyOiAxcHggc29saWQgdmFyKC0tdGltZWxpbmUtbGluZSk7CiAgYm9yZGVyLXJhZGl1czogdmFyKC0tdGltZWxpbmUtcmFkaXVzKTsKICBwYWRkaW5nOiAxN3B4IDE4cHggMTNweDsKICBib3gtc2hhZG93OiBub25lOwp9Ci5sYWJlbCB7CiAgY29sb3I6IHZhcigtLXRpbWVsaW5lLWFjY2VudCk7CiAgZm9udC1zaXplOiAxMnB4OwogIGZvbnQtd2VpZ2h0OiA2NTA7CiAgbGV0dGVyLXNwYWNpbmc6IC4wNzVlbTsKICBtYXJnaW46IDA7CiAgdGV4dC10cmFuc2Zvcm06IHVwcGVyY2FzZTsKfQouY2FyZC10aXRsZSB7IG1hcmdpbi1ibG9jay1lbmQ6IDEzcHg7IH0KLmRpZ2VzdCB7CiAgYmFja2dyb3VuZDogdmFyKC0tdGltZWxpbmUtZGlnZXN0KTsKICBib3JkZXI6IDFweCBzb2xpZCB2YXIoLS10aW1lbGluZS1kaWdlc3QtYm9yZGVyKTsKICBib3JkZXItcmFkaXVzOiAxMXB4OwogIG1hcmdpbi1ibG9jay1lbmQ6IDEycHg7CiAgcGFkZGluZzogMTBweCAxMXB4OwogIGZvbnQtc2l6ZTogMTJweDsKICBsaW5lLWhlaWdodDogMS40NTsKfQouZGlnZXN0IC5sYWJlbCB7CiAgZm9udC1zaXplOiAxMHB4OwogIG1hcmdpbi1ibG9jay1lbmQ6IDNweDsKfQouZGlnZXN0IHAgeyBtYXJnaW46IDA7IG92ZXJmbG93LXdyYXA6IGFueXdoZXJlOyB9Ci5jb250cm9scyB7CiAgZGlzcGxheTogZ3JpZDsKICBncmlkLXRlbXBsYXRlOiAibWFpbiByYW5nZSIgYXV0byAidHlwZXMgdHlwZXMiIGF1dG8gLyBtaW5tYXgoMCwgMWZyKSBhdXRvOwogIGFsaWduLWl0ZW1zOiBzdGFydDsKICBnYXA6IDZweCA4cHg7CiAgbWFyZ2luLWJsb2NrLWVuZDogMTBweDsKfQoucmFuZ2VsaW5lIHsgZ3JpZC1hcmVhOiByYW5nZTsgY29sb3I6IHZhcigtLXRpbWVsaW5lLW11dGVkKTsgfQoucmFuZ2VsaW5lIHNwYW4geyBkaXNwbGF5OiBub25lOyB9Ci5yYW5nZWxpbmUgc2VsZWN0LCBidXR0b24gewogIGRpc3BsYXk6IGlubGluZS1mbGV4OwogIGFsaWduLWl0ZW1zOiBjZW50ZXI7CiAgY29sb3I6IHZhcigtLXRpbWVsaW5lLW11dGVkKTsKICBiYWNrZ3JvdW5kOiB2YXIoLS10aW1lbGluZS1waWxsKTsKICBib3JkZXI6IDFweCBzb2xpZCB0cmFuc3BhcmVudDsKICBib3JkZXItcmFkaXVzOiA3cHg7CiAgcGFkZGluZzogNXB4IDhweDsKICBtaW4tYmxvY2stc2l6ZTogMjhweDsKICB3aGl0ZS1zcGFjZTogbm93cmFwOwogIGZvbnQ6IDQwMCAxMXB4LzEuMSB2YXIoLS10aW1lbGluZS1mb250KTsKICBjdXJzb3I6IHBvaW50ZXI7Cn0KLnJhbmdlbGluZSBzZWxlY3QgeyBib3JkZXItY29sb3I6IHZhcigtLXRpbWVsaW5lLXJhbmdlLWJvcmRlcik7IH0KYnV0dG9uOmhvdmVyOm5vdChbZGlzYWJsZWRdKSwgc2VsZWN0OmhvdmVyIHsgY29sb3I6IHZhcigtLXRpbWVsaW5lLXNlbGVjdGVkLWluayk7IH0KYnV0dG9uW2FyaWEtcHJlc3NlZD0idHJ1ZSJdIHsKICBiYWNrZ3JvdW5kOiB2YXIoLS10aW1lbGluZS1zZWxlY3RlZCk7CiAgY29sb3I6IHZhcigtLXRpbWVsaW5lLXNlbGVjdGVkLWluayk7CiAgYm9yZGVyLWNvbG9yOiB2YXIoLS10aW1lbGluZS1zZWxlY3RlZC1ib3JkZXIpOwp9CmJ1dHRvbjpmb2N1cy12aXNpYmxlLCBzZWxlY3Q6Zm9jdXMtdmlzaWJsZSB7CiAgb3V0bGluZTogMnB4IHNvbGlkIHZhcigtLXRpbWVsaW5lLWFjY2VudCk7CiAgb3V0bGluZS1vZmZzZXQ6IDJweDsKfQpidXR0b25bZGlzYWJsZWRdIHsgb3BhY2l0eTogLjY1OyBjdXJzb3I6IHdhaXQ7IH0KLmZpbHRlcnMgeyBkaXNwbGF5OiBmbGV4OyBmbGV4LXdyYXA6IHdyYXA7IGdhcDogNXB4OyBtaW4taW5saW5lLXNpemU6IDA7IH0KLm1haW4tZmlsdGVycyB7IGdyaWQtYXJlYTogbWFpbjsgfQoudHlwZS1maWx0ZXJzIHsgZ3JpZC1hcmVhOiB0eXBlczsgfQoudGltZWxpbmUgeyBkaXNwbGF5OiBibG9jazsgbGlzdC1zdHlsZTogbm9uZTsgcGFkZGluZzogMDsgbWFyZ2luOiAwOyB9Ci5ldmVudCB7CiAgZGlzcGxheTogZ3JpZDsKICBhbGlnbi1pdGVtczogY2VudGVyOwogIGdyaWQtdGVtcGxhdGUtY29sdW1uczogNTZweCAyM3B4IG1pbm1heCgwLCAxZnIpOwogIGdhcDogN3B4OwogIG1pbi1ibG9jay1zaXplOiA0MnB4OwogIHBhZGRpbmctYmxvY2s6IDZweDsKICBib3JkZXItYmxvY2stc3RhcnQ6IDFweCBzb2xpZCB2YXIoLS10aW1lbGluZS1saW5lKTsKfQouZXZlbnQgdGltZSB7CiAgd2hpdGUtc3BhY2U6IG5vd3JhcDsKICBjb2xvcjogdmFyKC0tdGltZWxpbmUtbXV0ZWQpOwogIGZvbnQtc2l6ZTogMTBweDsKICBmb250LXZhcmlhbnQtbnVtZXJpYzogdGFidWxhci1udW1zOwp9Ci5ldmVudC1kZXRhaWxzIHsgbWluLWlubGluZS1zaXplOiAwOyBvdmVyZmxvdy13cmFwOiBhbnl3aGVyZTsgfQouZXZlbnQgc3Ryb25nIHsgZGlzcGxheTogYmxvY2s7IGZvbnQtc2l6ZTogMTJweDsgbGluZS1oZWlnaHQ6IDEuMjsgfQouZXZlbnQgc21hbGwgeyBkaXNwbGF5OiBibG9jazsgY29sb3I6IHZhcigtLXRpbWVsaW5lLW11dGVkKTsgZm9udC1zaXplOiAxMHB4OyBtYXJnaW4tYmxvY2stc3RhcnQ6IDJweDsgfQouYnViYmxlIHsgY29sb3I6IHZhcigtLXRpbWVsaW5lLWFjY2VudCk7IH0KLmdseXBoIHsKICBpbmxpbmUtc2l6ZTogMTZweDsKICBibG9jay1zaXplOiAxNnB4OwogIGZpbGw6IG5vbmU7CiAgc3Ryb2tlOiBjdXJyZW50Q29sb3I7CiAgc3Ryb2tlLXdpZHRoOiAxLjc7CiAgc3Ryb2tlLWxpbmVjYXA6IHJvdW5kOwogIHN0cm9rZS1saW5lam9pbjogcm91bmQ7CiAgdmVydGljYWwtYWxpZ246IG1pZGRsZTsKfQoubm90aWNlIHsKICBkaXNwbGF5OiBmbGV4OwogIGp1c3RpZnktY29udGVudDogc3BhY2UtYmV0d2VlbjsKICBhbGlnbi1pdGVtczogY2VudGVyOwogIGdhcDogOHB4OwogIG1hcmdpbi1ibG9jazogNHB4IDhweDsKICBjb2xvcjogdmFyKC0tdGltZWxpbmUtYW1iZXIpOwogIGZvbnQtc2l6ZTogMTJweDsKfQoubm90aWNlIGJ1dHRvbiwgLm1vcmUgeyBib3JkZXItY29sb3I6IHZhcigtLXRpbWVsaW5lLXJhbmdlLWJvcmRlcik7IGNvbG9yOiB2YXIoLS10aW1lbGluZS1hY2NlbnQpOyB9Ci5tb3JlIHsgbWFyZ2luLWJsb2NrLXN0YXJ0OiA3cHg7IH0KLmVtcHR5IHsgY29sb3I6IHZhcigtLXRpbWVsaW5lLW11dGVkKTsgZm9udC1zaXplOiAxMnB4OyBtYXJnaW46IDEycHggMDsgfQouZm9vdG5vdGUgeyBjb2xvcjogdmFyKC0tdGltZWxpbmUtbXV0ZWQpOyBmb250LXNpemU6IDEwcHg7IG1hcmdpbjogOHB4IDAgMDsgfQpAY29udGFpbmVyIChtYXgtd2lkdGg6IDM5MHB4KSB7CiAgLmNhcmQgeyBwYWRkaW5nOiAxM3B4IDEzcHggMTJweDsgYm9yZGVyLXJhZGl1czogMTdweDsgfQogIC5jYXJkLXRpdGxlIHsgbWFyZ2luLWJsb2NrLWVuZDogOXB4OyBmb250LXNpemU6IDExcHg7IH0KICAuZGlnZXN0IHsgbWFyZ2luLWJsb2NrLWVuZDogOXB4OyB9CiAgLmNvbnRyb2xzIHsgZGlzcGxheTogZmxleDsgZmxleC13cmFwOiB3cmFwOyBnYXA6IDVweDsgfQogIC5jb250cm9scyAuZmlsdGVycyB7IGRpc3BsYXk6IGNvbnRlbnRzOyB9CiAgLmNvbnRyb2xzIGJ1dHRvbjpub3QoW2FyaWEtcHJlc3NlZD0idHJ1ZSJdKSB7IGJvcmRlci1jb2xvcjogdmFyKC0tdGltZWxpbmUtbGluZSk7IH0KICAucmFuZ2VsaW5lIHsgZGlzcGxheTogZmxleDsgZmxleDogMCAwIDEwMCU7IG1hcmdpbi1ibG9jay1lbmQ6IDNweDsganVzdGlmeS1jb250ZW50OiBzcGFjZS1iZXR3ZWVuOyBhbGlnbi1pdGVtczogY2VudGVyOyBmb250LXNpemU6IDExcHg7IH0KICAucmFuZ2VsaW5lIHNwYW4geyBkaXNwbGF5OiBpbmxpbmU7IH0KICAucmFuZ2VsaW5lIHNlbGVjdCwgYnV0dG9uIHsgbWluLWJsb2NrLXNpemU6IDMycHg7IHBhZGRpbmc6IDVweCA3cHg7IH0KICAuZXZlbnQgeyBncmlkLXRlbXBsYXRlLWNvbHVtbnM6IDQ4cHggMThweCBtaW5tYXgoMCwgMWZyKTsgbWluLWJsb2NrLXNpemU6IDUwcHg7IGdhcDogNXB4OyB9Cn0KCi5jYXJkIGgyLmNhcmQtdGl0bGV7Zm9udC1zaXplOjEzcHg7bGluZS1oZWlnaHQ6MTdweDtmb250LXdlaWdodDo1MDA7bGV0dGVyLXNwYWNpbmc6LjA0NWVtO30KLmV2ZW50e2dyaWQtdGVtcGxhdGUtY29sdW1uczo1NnB4IDE5cHggbWlubWF4KDAsMWZyKSBhdXRvO30KLmV2ZW50LW9wZW57anVzdGlmeS1zZWxmOmVuZDtjb2xvcjp2YXIoLS10aW1lbGluZS1hY2NlbnQpO2JhY2tncm91bmQ6dHJhbnNwYXJlbnQ7cGFkZGluZzo0cHg7bWluLWJsb2NrLXNpemU6MzZweDt9Ci5ldmVudC1kaWFsb2d7bWF4LWlubGluZS1zaXplOm1pbig1MTBweCxjYWxjKDEwMCUgLSAyOHB4KSk7bWF4LWJsb2NrLXNpemU6ODV2aDtvdmVyZmxvdzphdXRvO2NvbG9yOnZhcigtLXRpbWVsaW5lLWluayk7YmFja2dyb3VuZDp2YXIoLS10aW1lbGluZS1jYXJkKTtib3JkZXI6MXB4IHNvbGlkIHZhcigtLXRpbWVsaW5lLWxpbmUpO2JvcmRlci1yYWRpdXM6dmFyKC0tdGltZWxpbmUtcmFkaXVzKTtwYWRkaW5nOjE3cHg7fQouZXZlbnQtZGlhbG9nIGgye2ZvbnQtc2l6ZToyMXB4O2xpbmUtaGVpZ2h0OjEuMjttYXJnaW46MCAwIDEycHg7fQouZXZlbnQtZGlhbG9nIGRse2Rpc3BsYXk6Z3JpZDtncmlkLXRlbXBsYXRlLWNvbHVtbnM6bWlubWF4KDkwcHgsMWZyKSBtaW5tYXgoMCwyZnIpO2dhcDo3cHggMTJweDttYXJnaW46MCAwIDEzcHg7Zm9udC1zaXplOjEycHg7fQouZXZlbnQtZGlhbG9nIGR0LC5yZWNvcmQtbm90ZXtjb2xvcjp2YXIoLS10aW1lbGluZS1tdXRlZCk7fQouZXZlbnQtZGlhbG9nIGRke21hcmdpbjowO292ZXJmbG93LXdyYXA6YW55d2hlcmU7fQoucmVjb3JkLW5vdGV7Zm9udC1zaXplOjEycHg7bGluZS1oZWlnaHQ6MS40O30KLnJlY29yZC1hY3Rpb25ze2Rpc3BsYXk6ZmxleDtnYXA6MTBweDthbGlnbi1pdGVtczpjZW50ZXI7anVzdGlmeS1jb250ZW50OnNwYWNlLWJldHdlZW47bWFyZ2luLXRvcDoxM3B4O30KLnJlY29yZC1hY3Rpb25zIGZvcm17ZGlzcGxheTpibG9jazttYXJnaW46MDt9Ci5yZWNvcmQtYWN0aW9ucyBhe2ZvbnQtc2l6ZToxMnB4O2NvbG9yOnZhcigtLXRpbWVsaW5lLWFjY2VudCk7bWluLWhlaWdodDozNnB4O2Rpc3BsYXk6aW5saW5lLWZsZXg7YWxpZ24taXRlbXM6Y2VudGVyO30KLnJlY29yZC1hY3Rpb25zIGJ1dHRvbnttaW4taGVpZ2h0OjM2cHg7bWluLXdpZHRoOjU4cHg7Y29sb3I6dmFyKC0tdGltZWxpbmUtaW5rKTt9CkBjb250YWluZXIobWF4LXdpZHRoOjM5MHB4KXsuZXZlbnR7Z3JpZC10ZW1wbGF0ZS1jb2x1bW5zOjQzcHggMTZweCBtaW5tYXgoMCwxZnIpIGF1dG87Z2FwOjRweDt9LmV2ZW50LW9wZW57bWluLWJsb2NrLXNpemU6NDRweDt9fQo=";
    link.href = href;
    this._body = document.createElement("div");
    const base=document.createElement("link");base.rel="stylesheet";base.href=asset('dashboard/styles/cards/base-refined.css');
    this._detail=document.createElement("dialog");
    this._detail.className="event-dialog";
    this._detail.setAttribute("aria-labelledby","security-event-title");
    this._detail.addEventListener("close",()=>{
      this._detailRequest=null;
      if(!this.isConnected)return;
      const index=this._shown?.findIndex(row=>row.key===this._detailKey)??-1;
      const focus=index>=0?this._body.querySelector('[data-event-index="'+index+'"]')
        :this._body.querySelector('[data-filter="'+this._filter+'"]');
      focus?.focus({preventScroll:true});
      this._observeMore();
    });
    const scrollStyle = document.createElement("style");
    scrollStyle.textContent = typeof IntersectionObserver === "function"
      ? "[data-scroll-sentinel]{min-block-size:1px;position:relative}[data-scroll-sentinel] button:not(:focus){position:absolute;clip-path:inset(50%);inline-size:1px;block-size:1px;min-block-size:0;padding:0;overflow:hidden}"
      : "";
    this.shadowRoot.append(base,link,scrollStyle,this._body,this._detail);
    this._generation = 0;
    this._records = {};
    this._filter = "all";
    this._hass = null;
    this._markup = null;
    this._scrollObserver = null;
    this.shadowRoot.addEventListener("change", (e) => {
      if (e.target.matches("[data-range]")) this._setRange(Number(e.target.value));
    });
    this.shadowRoot.addEventListener("click", (e) => {
      const button = e.target.closest("button");
      if (!button || button.disabled) return;
      const filter = button.dataset.filter;
      if (button.matches("[data-event-index]")) {
        const index=Number(button.dataset.eventIndex);
        const event=this._shown?.[index];
        if(event)void this._openRecord(event);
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
  setConfig(config) {
    const sources = normalizeSources(config?.sources);
    const pageSize = Number.isInteger(config?.page_size) ? Math.min(30, Math.max(4, config.page_size)) : INITIAL_LIMIT;
    this._config = { sources, title: clean(config?.title) || "Recent activity", pageSize, embedded: config?.presentation === "drawer" };
    this._range = RANGE_HOURS.includes(config?.range_hours) ? config.range_hours : 24;
    this._partition = { state: sources.filter(x => !x.event), event: sources.filter(x => x.event) };
    this._filter = "all";
    this._reset();
    this._render();
    void this._refresh();
  }
  set hass(hass) {
    const first = !this._hass && !!hass;
    this._hass = hass;
    this.toggleAttribute("harborline-ui-dark",hass?.themes?.darkMode===true);
    if (!this._config) return;
    const current = this._config.sources.filter(x => roleIsEntry(x.role)).map(x => hass?.states?.[x.entity]?.state ?? "").join("|");
    if (first || current !== this._lastStateKey) {
      this._lastStateKey = current;
      this._render();
    }
    if (first) void this._refresh();
  }
  connectedCallback() {
    customElements.whenDefined("harborline-ui-home-calendar").then(()=>attachHarborlineCardType(this.shadowRoot));
    this._render();
    void this._refresh();
    clearInterval(this._ticker);
    this._ticker = setInterval(() => {
      if (document.visibilityState !== "hidden" && this.getClientRects().length) void this._refresh();
    }, REFRESH);
  }
  disconnectedCallback() {
    this._scrollObserver?.disconnect();
    clearInterval(this._ticker);
    this._detailRequest=null;
    if(this._detail.open)this._detail.close();
  }
  getCardSize() { return 7; }

  async _openRecord(event) {
    this._detailKey=event.key;
    const ticket=Symbol();
    this._detailRequest=ticket;
    const now=Date.now();
    const fmt=formatter(this._hass,{dateStyle:"medium",timeStyle:"medium"});
    const query = new URLSearchParams({
      entity_id:event.entity,
      start_date:new Date(event.when-15*60000).toISOString(),
      end_date:new Date(Math.min(now,event.when+15*60000)).toISOString(),
      back:"1",
    });
    const protect=owns(CAMERA_KINDS,event.kind)&&event.entity.startsWith("event.");
    const field=(name,val)=>'<dt>'+escape(name)+'</dt><dd>'+escape(val)+'</dd>';
    const show=(meta, note)=>{
      const knownId=clean(meta.event_id,180);
      const blocked=/(?:token|password|secret|^code$|^pin$|keyring|license_plate|face_name|person_name)/i;
      const printed=Object.entries(meta).filter(([k,v])=>!blocked.test(k)&&v!=null).slice(0,30).map(([key,v])=>{
        const labels={event_type:"Detection type",event_source:"Protect event source",event_id:"Protect event ID",smart_detect_types:"Protect detection types",friendly_name:"Entity name"};
        const val=typeof v==="object"?JSON.stringify(v):String(v);
        return field(labels[key]??key,val?.slice(0,600));
      }).join("");
      const match=protect?(knownId?"This detection has a Protect event ID. Playback is not linked here.":"No Protect event ID is available for this exact detection. This is the Home Assistant record, not a video clip."):"";
      this._detail.innerHTML='<h2 id="security-event-title">'+escape(event.title)+'</h2><dl>'+
        field("Recorded",fmt.format(event.when))+field("Entity",event.entity)+
        (event.previous?field("State",event.previous+" → "+event.recordState):"")+printed+'</dl>'+
        (note?'<p class="record-note" role="status">'+escape(note)+'</p>':'')+
        (match?'<p class="record-note">'+escape(match)+'</p>':'')+
        '<div class="record-actions"><a href="/history?'+escape(query.toString())+'">Open HA History ↗</a><form method="dialog"><button autofocus>Close</button></form></div>';
      prepareHarborlineDrawer(this._detail,true,this._hass?.themes?.darkMode);
    };
    const cached={...event.recordAttributes};
    if(protect){
      const current=this._hass?.states?.[event.entity];
      if(Date.parse(current?.state??"")===event.when &&
        clean(current?.attributes?.event_type)===clean(cached.event_type)){
        for(const key of ["event_id","event_source","smart_detect_types"]){
          if(!cached[key]&&current.attributes?.[key])cached[key]=current.attributes?.[key];
        }
      }
    }
    show(cached,protect?"":"Loading recorded attributes…");
    await drawerReady(this._detail);
    if(this._detailRequest!==ticket||!this.isConnected)return;
    if(!this._detail.open)this._detail.showModal();
    if(protect)return;
    try {
      const result=await this._hass.callWS({type:"history/history_during_period",entity_ids:[event.entity],
        start_time:new Date(event.when-3000).toISOString(),end_time:new Date(Math.min(now,event.when+3000)).toISOString(),
        include_start_time_state:false,significant_changes_only:false,minimal_response:false,no_attributes:false});
      if(this._detailRequest!==ticket||!this._detail.open)return;
      const row=(result?.[event.entity]??[]).find(x=>state(x)===event.recordState &&
        Math.abs(toMs(x?.lc??x?.last_changed??x?.lu??x?.last_updated)-event.when)<100);
      show(row?attrs(row):{},row?"":"No additional attributes were retained for this change.");
      this._detail.querySelector("button")?.focus({preventScroll:true});
    } catch {
      if(this._detailRequest===ticket&&this._detail.open)show({},"Couldn’t load additional recorded attributes.");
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
  _from(now = Date.now()) { return now - this._range * DAY / 24; }
  _visibleEvents(now) {
    return mergeHistory(this._records.state?.events ?? [], this._records.event?.events ?? [], this._from(now), now);
  }
  async _refresh(force = false) {
    if (!this.isConnected || !this._config || this._fetching || (!force && Date.now() < this._nextRefresh)) return;
    if (!this._hass) return;
    if (typeof this._hass.callWS !== "function") {
      this._errors = new Set(Object.keys(this._partition).filter(k => this._partition[k].length));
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
      await Promise.all(Object.entries(this._partition).filter(([, sources]) => sources.length).map(async ([group, sources]) => {
        const p = this._records[group];
        const start = Math.max(from, p ? p.through - OVERLAP : from);
        try {
          const raw = await callWS({
            type: "history/history_during_period",
            start_time: new Date(start).toISOString(),
            end_time: new Date(now).toISOString(),
            entity_ids: sources.map(x => x.entity),
            include_start_time_state: true,
            significant_changes_only: group === "state",
            minimal_response: group === "state",
            no_attributes: group === "state",
          });
          if (seq !== this._generation) return;
          if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Unexpected Recorder response");
          const fresh = parseHistory(raw, sources, start, now);
          this._records[group] = { events: mergeHistory(p?.events ?? [], fresh, from, now), through: now };
          this._errors.delete(group);
        } catch {
          if (seq === this._generation) this._errors.add(group);
        }
      }));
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
    if (!marker || !this.isConnected || typeof IntersectionObserver !== "function") return;
    this._scrollObserver ??= new IntersectionObserver(entries => {
      if (this.isConnected && !this._detail.open && entries.some(entry =>
        entry.isIntersecting && entry.target === this._body.querySelector("[data-scroll-sentinel]"))) {
        this._appendOlder();
      }
    }, { root: this.closest("dialog"), rootMargin: "0px 0px 140px 0px" });
    this._scrollObserver.observe(marker);
  }
  _appendOlder(keyboardOrClick = false) {
    const list = this._body.querySelector(".timeline");
    const footer = this._body.querySelector("[data-scroll-sentinel]");
    if (!list || !footer || !this._shown || this._shown.length >= this._filtered.length) return;
    const start = this._shown.length;
    this._limit = start + this._config.pageSize;
    const older = this._filtered.slice(start, this._limit);
    list.insertAdjacentHTML("beforeend", older.map((event, offset) => this._row(event, start + offset)).join(""));
    this._shown.push(...older);
    // Keep current rows and scroll position intact. Moving focus is only for the manual fallback.
    if (keyboardOrClick) list.querySelector('[data-event-index="' + start + '"]')?.focus();
    if (this._shown.length >= this._filtered.length) {
      this._scrollObserver?.disconnect();
      footer.replaceWith(this._makeEndNote());
    } else this._observeMore();
  }
  _makeEndNote() {
    const note = document.createElement("p");
    note.className = "footnote";
    note.textContent = "End of recorded activity for this filter and time range.";
    return note;
  }

  _render() {
    if(!this.isConnected && isDashboardRoute() && matchMedia('(max-width:700px)').matches)return;
    const gate=mobileLayoutReady;
    if(gate&&!gate(this.shadowRoot,()=>this._render()))return;
    if (!this._config || !this._body) return;
    const now = Date.now();
    const all = this._visibleEvents(now);
    const errors = this._errors.size;
    const status = entryStatus(this._config.sources, this._hass?.states);
    const text = digestFor(status, all, this._done, errors);
    const selectable = supportedFilter(this._filter, this._config.sources);
    const filtered = all.filter(e => this._filter === "all" || this._filter === e.kind);
    const shortened = filtered.slice(0, this._limit);
    const hour = formatter(this._hass, { hour: "numeric", minute: "2-digit" });
    const day = formatter(this._hass, { month: "short", day: "numeric" });
    const fullTime = formatter(this._hass, { dateStyle: "full", timeStyle: "short" });
    const today = day.format(now);
    const buttons = (keys) => keys.map((key) =>
      choiceButton({value:key,label:FILTERS[key],selected:this._filter===key,kind:'filter'})
    ).join("");
    const row = (e,index) => {
      const d = day.format(e.when);
      return '<li class="event"><time datetime="' + new Date(e.when).toISOString() + '" aria-label="' + escape(fullTime.format(e.when)) + '">' +
        escape(hour.format(e.when)) + (d === today ? "" : "<small>" + escape(d) + "</small>") + '</time><span class="bubble">' +
        icon(e.icon) + "</span><span class=\"event-details\"><strong>" + escape(e.title) + "</strong><small>" + escape(e.label) + '</small></span><button type="button" class="event-open" data-event-index="'+index+'" aria-label="Details for '+escape(e.title)+'" aria-haspopup="dialog">Details ›</button></li>';
    };
    const rows = shortened.map(row).join("");
    const anyLoaded = Object.keys(this._records).length > 0;
    const empty = !selectable ? "No sources are configured for this filter."
      : !this._done ? "Loading activity from Home Assistant…"
      : errors ? (anyLoaded ? "No matching events in the available history." : "Recorded activity is unavailable.")
      : "No recorded events match this filter and range.";
    const retry = errors && this._done
      ? '<div class="notice" role="status"><span>' + (anyLoaded ? "Some history couldn’t be refreshed." : "Couldn’t load history.") +
        '</span><button type="button" data-retry' + (this._fetching ? " disabled" : "") + ">" + (this._fetching ? "Retrying…" : "Retry") + "</button></div>"
      : "";
    // Drawer chrome already supplies the outer surface and title. Reuse the same feed body.
    const embedded=this._config.embedded;
    const hasOlder = filtered.length > shortened.length;
    const more = !hasOlder ? "" : embedded
      ? '<div data-scroll-sentinel><button type="button" class="more" data-more>Load older events</button></div>'
      : this._limit < UI_LIMIT ? '<button type="button" class="more" data-more>Show more</button>' : "";
    const note = embedded && rows && !hasOlder && !this._fetching
      ? "End of recorded activity for this filter and time range."
      : !embedded && filtered.length > UI_LIMIT && this._limit >= UI_LIMIT
      ? "Showing the most recent " + UI_LIMIT + " matching events. Narrow the range to see fewer events."
      : "Only activity recorded by Home Assistant is shown.";
    const surface=embedded?'<section aria-label="Recorded activity feed">'
      :'<ha-card class="card" aria-label="' + escape(this._config.title) + '">' +
        '<h2 class="label card-title">' + escape(this._config.title) + '</h2>';
    const markup = surface +
      '<div class="digest"><h3 class="label">At a glance</h3><p>' + escape(text) + '</p></div>' +
      '<div class="controls"><label class="rangeline"><span>Show events from</span><select data-range aria-label="Activity time range">' +
      RANGE_HOURS.map(h => '<option value="' + h + '"' + (h === this._range ? ' selected' : '') + '>' + fmtRange(h) + "</option>").join("") +
      '</select></label><div class="filters main-filters" role="group" aria-label="Activity categories">' + buttons(["all", "alarm", "entry"]) +
      '</div><div class="filters type-filters" role="group" aria-label="Camera detection types">' + buttons(["doorbell", "person", "vehicle", "animal", "package", "motion"]) +
      "</div></div>" + retry +
      (rows ? '<ul class="timeline" aria-label="Recorded events">' + rows + "</ul>" : '<p class="empty" role="status">' + empty + "</p>") +
      more + (embedded && hasOlder ? "" : '<p class="footnote">' + note + "</p>") + (embedded?"</section>":"</ha-card>");
    const focus = this.shadowRoot.activeElement;
    const eventToFocus = focus?.matches("[data-event-index]") ? this._shown?.[Number(focus.dataset.eventIndex)]?.key : undefined;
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
    const eventIndex = eventToFocus === undefined ? -1 : shortened.findIndex(event => event.key === eventToFocus);
    const next = eventIndex >= 0 ? this._body.querySelector('[data-event-index="' + eventIndex + '"]')
      : filterToFocus && owns(FILTERS, filterToFocus) ? this._body.querySelector('[data-filter="' + filterToFocus + '"]')
      : rangeToFocus ? this._body.querySelector("[data-range]")
      : moreToFocus ? (this._body.querySelector("[data-more]") ?? this._body.querySelector('[data-filter="' + this._filter + '"]'))
      : retryToFocus ? this._body.querySelector("[data-retry]:not([disabled])")
      : null;
    next?.focus({ preventScroll: true });
    this._observeMore();
  }
}

if (globalThis.customElements && !customElements.get("harborline-security-timeline")) {
  customElements.define("harborline-security-timeline", HarborlineSecurityTimeline);
  globalThis.customCards ??= [];
  globalThis.customCards.push({
    type: "harborline-security-timeline",
    name: "Harborline Security Timeline",
    description: "Read-only security activity from explicitly configured Home Assistant Recorder sources.",
  });
}
