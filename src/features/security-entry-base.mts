import {
  AlarmControlPanelEntityFeature,
  supportedFeaturesMask,
} from "../ha-supported-features.mjs";
import { translate, formatNumber } from "../localization/locale.mjs";
import type { TranslationKey } from "../localization/catalogs.mjs";
import { escapeHtml as h, decorativeMdi as icon } from "../ui/markup.mjs";
import { isEntityId as valid } from "../entity-id.mjs";
import { choiceButton, renderCardShell } from "../ui/chrome.mjs";
import { HarborlineCard } from "../ui/lovelace-card.mjs";
import {
  createHomeSecurityCard,
  securityEditor,
  securityEditorForm,
} from "./home-security.mjs";
/* Harborline Security page only. The Home security card and its controls are untouched. */
const SecurityBase = createHomeSecurityCard({
  Base: HarborlineCard,
  html: h,
  entityId: valid,
}) as unknown as new () => SecurityParent;
const configured = (c, key) =>
  (Array.isArray(c?.groups?.[key]) ? c.groups[key] : []).map((item) =>
    typeof item === "string" ? { entity: item } : item,
  );
const st = (
  owner: { locale?: string },
  key: string,
  values?: Record<string, string | number>,
) => translate(owner.locale ?? "en-US", key as TranslationKey, values);
const filters = ["attention", "doors", "locks", "windows", "all"];
const filterNames = {
  doors: "security.doors",
  locks: "security.locks",
  windows: "security.windows",
  all: "security.all",
  attention: "security.attention",
};
const groupIcons = {
  locks: "lock-outline",
  doors: "door-closed",
  windows: "window-closed-variant",
};
const closed: PointState = {
  text: "security.state.closed",
  rank: 4,
  tone: "good",
  closed: true,
};
const locked: PointState = {
  text: "security.state.locked",
  rank: 4,
  tone: "good",
};
const unknown: PointState = {
  text: "security.unavailable",
  rank: 2,
  tone: "caution",
  unknown: true,
};
const open: PointState = {
  text: "security.state.open",
  rank: 0,
  tone: "alert",
  open: true,
};
const unlocked: PointState = {
  text: "security.state.unlocked",
  rank: 1,
  tone: "caution",
};
const jammed: PointState = { text: "security.jammed", rank: 0, tone: "alert" };
const transitions: Record<string, PointState> = {
  opening: {
    text: "security.state.opening",
    rank: 3,
    tone: "caution",
    unknown: true,
  },
  closing: {
    text: "security.state.closing",
    rank: 3,
    tone: "caution",
    unknown: true,
  },
  locking: { text: "security.state.locking", rank: 3, tone: "caution" },
  unlocking: { text: "security.state.unlocking", rank: 3, tone: "caution" },
};
function health(owner, item) {
  const checks = Array.isArray(item?.health) ? item.health : [];
  const states = checks.map((id) =>
    valid(id, "binary_sensor") ? owner.state(id) : null,
  );
  if (states.includes("on"))
    return { text: "security.sensorTrouble", rank: 2, tone: "caution" };
  if (states.some((s) => s !== "off"))
    return { text: "security.sensorUnknown", rank: 2, tone: "caution" };
  return null;
}
function contactState(owner, id) {
  const s = owner.state(id);
  if (valid(id, "binary_sensor"))
    return s === "on" ? open : s === "off" ? closed : unknown;
  return s === "open"
    ? open
    : s === "closed"
      ? closed
      : s === "opening"
        ? transitions.opening
        : s === "closing"
          ? transitions.closing
          : unknown;
}
function lockState(owner, id) {
  const s = owner.state(id);
  return s === "locked"
    ? locked
    : s === "unlocked"
      ? unlocked
      : s === "jammed"
        ? jammed
        : s === "locking"
          ? transitions.locking
          : s === "unlocking"
            ? transitions.unlocking
            : unknown;
}
function statusFlags(owner, item, id, group) {
  const flags = [];
  if (group === "doors" && valid(id, "cover") && item.obstruction != null) {
    const state = valid(item.obstruction, "binary_sensor")
      ? owner.state(item.obstruction)
      : null;
    if (state === "on")
      flags.push({ text: "security.obstruction", rank: 0, tone: "alert" });
    else if (state !== "off")
      flags.push({
        text: "security.obstructionCheck",
        rank: 2,
        tone: "caution",
      });
  }
  const trouble = health(owner, item);
  if (trouble) flags.push(trouble);
  return flags;
}
function readGroup(owner, group) {
  return configured(owner.cfg, group).flatMap((item, index) => {
    const id = item?.entity;
    if (
      group === "locks"
        ? !valid(id, "lock")
        : !(
            valid(id, "binary_sensor") ||
            (group === "doors" && valid(id, "cover"))
          )
    )
      return item?.device
        ? [
            {
              id: undefined,
              group,
              index,
              icon: groupIcons[group],
              name: item.name || st(owner, "security.selectedDevice"),
              reading: unknown,
              flags: [],
              rank: unknown.rank,
              tone: unknown.tone,
              status: st(owner, "security.compatibleEntity"),
              note: "",
              pairedLock: undefined,
            },
          ]
        : [];
    const device = owner.entity(id);
    const reading =
      group === "locks" ? lockState(owner, id) : contactState(owner, id);
    const flags = statusFlags(owner, item, id, group);
    const worst = [reading, ...flags].reduce((a, b) =>
      a.rank <= b.rank ? a : b,
    );
    return [
      {
        id,
        group,
        index,
        icon: valid(id, "cover") ? "garage-variant" : groupIcons[group],
        name: item.name || device?.attributes?.friendly_name || id,
        reading,
        flags,
        rank: worst.rank,
        tone: worst.tone,
        status: st(owner, reading.text),
        note: flags.map((x) => st(owner, x.text)).join(" · "),
        pairedLock: item.lock,
      },
    ];
  });
}
function entryCounts(rows) {
  return {
    open: rows.filter((row) => row.reading.open).length,
    check: rows.filter(
      (row) => !row.reading.open && (row.reading.unknown || row.flags.length),
    ).length,
  };
}
function detailCounts(owner, rows) {
  const { open, check } = entryCounts(rows);
  if (!rows.length)
    return { label: st(owner, "security.notMonitored"), tone: "quiet" };
  const label = [
    open ? st(owner, "security.countOpen", { count: open }) : "",
    check ? st(owner, "security.countVerify", { count: check }) : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return {
    label: label || st(owner, "security.allClosed"),
    tone: open ? "alert" : check ? "caution" : "good",
  };
}
function press(key, label, css, extra = "") {
  return (
    '<button type="button" class="' +
    css +
    '" data-action="' +
    h(key) +
    '"' +
    extra +
    ">" +
    h(label) +
    "</button>"
  );
}
const section = (card, title, style, body) =>
  renderCardShell(
    {
      className: "card entry-security-card " + style,
      label: title,
      header: card.cardHeader({ title, kind: "eyebrow" }),
    },
    body,
  );

class HarborlineSecurityAlarm extends SecurityBase {
  static getConfigForm() {
    return securityEditorForm("alarm");
  }
  static getConfigElement() {
    return securityEditor("alarm");
  }
  static stylesheet = "__HARBORLINE_CSS__security-entry-01.css__";
  static extraStylesheets = ["styles/cards/security-lock-actions.css"];
  static rows = 4;
  setConfig(config) {
    if (!config?.alarm_device && !valid(config?.alarm, "alarm_control_panel"))
      throw Error("Set an alarm_control_panel entity in alarm.");
    super.setConfig(config);
  }
  // Protect all shortcuts exactly as on the Home card. No custom alarm service calls.
  get keypadAvailable() {
    return (
      this.cfg?.read_only !== true &&
      this.alarmExplicitlyBound &&
      this.alarmData.available &&
      this.alarmData.pin
    );
  }
  get modes() {
    return (
      supportedFeaturesMask(
        this.entity(this.cfg?.alarm)?.attributes?.supported_features,
      ) ?? 0
    );
  }
  activate(key) {
    if (
      !["entry-keypad", "entry-arm-stay", "entry-arm-away"].includes(key) ||
      !this.keypadAvailable
    )
      return;
    if (
      key !== "entry-keypad" &&
      (this.state(this.cfg.alarm) !== "disarmed" ||
        !(
          this.modes &
          (key === "entry-arm-stay"
            ? AlarmControlPanelEntityFeature.ARM_HOME
            : AlarmControlPanelEntityFeature.ARM_AWAY)
        ))
    )
      return;
    super.activate("security-alarm");
  }
  checkedAt() {
    const when = new Date(this.entity(this.cfg.alarm)?.last_changed ?? "");
    if (!Number.isFinite(when.getTime()))
      return st(this, "security.changedUnknown");
    try {
      return st(this, "security.lastChanged", {
        time: new Intl.DateTimeFormat(this.locale, {
          timeZone: this.timezone,
          hour: "numeric",
          minute: "2-digit",
        }).format(when),
      });
    } catch {
      return st(this, "security.lastChanged", {
        time: when.toLocaleTimeString(this.locale || "en-US", {
          hour: "numeric",
          minute: "2-digit",
        }),
      });
    }
  }
  render() {
    if (!this.cfg) return "";
    const a = this.alarmData;
    const title = this.cfg.title || st(this, "security.alarmPanel");
    const points = [...readGroup(this, "doors"), ...readGroup(this, "windows")];
    const tally = detailCounts(this, points);
    const actual = this.state(this.cfg.alarm);
    const row = (name, value, tone) =>
      '<div class="entry-alarm-stat"><span>' +
      h(name) +
      '</span><strong class="entry-tone--' +
      tone +
      '">' +
      h(value) +
      "</strong></div>";
    const button = (key, name, disabled, primary = false) =>
      press(
        key,
        name,
        "entry-alarm-cta" + (primary ? " entry-alarm-cta--primary" : ""),
        (disabled ? " disabled" : "") + ' aria-haspopup="dialog"',
      );
    const legal = this.keypadAvailable;
    const isDisarmed = actual === "disarmed";
    const note = !a.available
      ? st(this, "security.alarmDisabled")
      : this.cfg.read_only === true || !this.alarmExplicitlyBound
        ? st(this, "security.alarmReadOnly")
        : !a.pin
          ? st(this, "security.alarmCodeRequired")
          : st(this, "security.alarmKeypadInstruction");
    const tone =
      a.tone === "clear" ? "good" : a.tone === "problem" ? "alert" : "caution";
    const statusText = a.available
      ? a.label
      : st(this, "security.statusUnavailable");
    return section(
      this,
      title,
      "entry-alarm-card",
      '<div class="entry-alarm-hero"><span class="entry-alarm-emblem entry-tone--' +
        tone +
        '">' +
        icon(a.icon) +
        "</span><div>" +
        '<p class="entry-alarm-state">' +
        h(statusText) +
        '</p><p class="entry-alarm-changed">' +
        h(this.checkedAt()) +
        "</p></div></div>" +
        '<div class="entry-alarm-metrics">' +
        row(st(this, "security.openEntries"), tally.label, tally.tone) +
        row(
          st(this, "security.connection"),
          a.available
            ? st(this, "security.reporting")
            : st(this, "security.unavailable"),
          a.available ? "good" : "caution",
        ) +
        "</div>" +
        '<div class="entry-alarm-actions" aria-label="' +
        h(st(this, "security.shortcuts")) +
        '">' +
        button(
          "entry-arm-stay",
          st(this, "security.armStay"),
          !legal ||
            !isDisarmed ||
            !(this.modes & AlarmControlPanelEntityFeature.ARM_HOME),
          true,
        ) +
        button(
          "entry-arm-away",
          st(this, "security.armAway"),
          !legal ||
            !isDisarmed ||
            !(this.modes & AlarmControlPanelEntityFeature.ARM_AWAY),
        ) +
        button("entry-keypad", st(this, "security.keypad"), !legal) +
        "</div>" +
        '<p class="entry-alarm-note">' +
        icon("lock-outline") +
        h(note) +
        "</p>",
    );
  }
}

class HarborlineSecurityEntryPoints extends SecurityBase {
  static getConfigForm() {
    return securityEditorForm("entries");
  }
  static getConfigElement() {
    return securityEditor("entries");
  }
  declare entryFilter: string;
  declare mobileQuery: MediaQueryList;
  declare resizeEntry: () => void;
  static stylesheet = "__HARBORLINE_CSS__security-entry-01.css__";
  static extraStylesheets = ["styles/cards/security-lock-actions.css"];
  static rows = 4;
  constructor() {
    super();
    this.mobileQuery =
      typeof matchMedia === "function"
        ? matchMedia("(max-width: 700px)")
        : null;
    this.resizeEntry = () => this.update();
  }
  connectedCallback() {
    super.connectedCallback();
    this.mobileQuery?.addEventListener?.("change", this.resizeEntry);
  }
  disconnectedCallback() {
    this.mobileQuery?.removeEventListener?.("change", this.resizeEntry);
    super.disconnectedCallback();
  }
  setConfig(config) {
    this.entryFilter = undefined;
    super.setConfig(config);
  }
  get entryCompact() {
    return this.compact || this.mobileQuery?.matches === true;
  }
  get filter() {
    return (
      this.entryFilter ||
      (filters.includes(this.cfg?.default_filter)
        ? this.cfg.default_filter
        : this.entryCompact
          ? "attention"
          : "all")
    );
  }
  get entries() {
    const locks = readGroup(this, "locks");
    const windows = readGroup(this, "windows");
    const paired = new Set();
    // Never infer associations by similar names. Only a configured lock paired by exact ID.
    const doors = readGroup(this, "doors").map((door) => {
      const other = locks.find(
        (lock) => lock.id && lock.id === door.pairedLock,
      );
      if (!other || !valid(door.id, "binary_sensor")) {
        return {
          ...door,
          control:
            valid(door.id, "cover") && this.canControl("close", door.id)
              ? "close"
              : null,
        };
      }
      paired.add(other.id);
      const worst = other.rank < door.rank ? other : door;
      return {
        ...door,
        rank: worst.rank,
        tone: worst.tone,
        status:
          door.status +
          " · " +
          (other.reading.unknown
            ? st(this, "security.lockUnknown")
            : other.status.toLowerCase()),
        note: [door.note, other.note].filter(Boolean).join(" · "),
        control: this.canControl("lock", other.id) ? "lock" : null,
        controlId: other.id,
      };
    });
    const lockRows = locks.map((row) => ({
      ...row,
      control: this.canControl("lock", row.id) ? "lock" : null,
    }));
    const compare = (a, b) => a.rank - b.rank;
    const all = [
      ...doors,
      ...lockRows.filter((row) => !paired.has(row.id)),
      ...windows,
    ].sort(compare);
    return {
      all,
      attention: all.filter((row) => row.rank < 4),
      locks: lockRows.sort(compare),
      doors: doors.sort(compare),
      windows: windows.sort(compare),
    };
  }
  get attentionTitle() {
    return this.cfg?.title || st(this, "security.exteriorEntries");
  }
  filterButton(key, label, selected, css = "entry-filter") {
    return css === "entry-filter"
      ? choiceButton({
          value: "entries:" + key,
          label,
          selected: key === selected,
          className: css,
        })
      : press("entries:" + key, label, css);
  }
  activate(key) {
    if (key.startsWith("entries:")) {
      const value = key.slice("entries:".length);
      if (!filters.includes(value)) return;
      const old = this.filter;
      this.entryFilter = value;
      this.update();
      if (value !== old) {
        if (this.entryCompact && value === "attention")
          this.focusAction("entries:all");
        else this.focusAction("entries:" + value);
      }
      return;
    }
    super.activate(key);
  }
  renderRow(row) {
    const controlMarkup = row.control
      ? this.controlMarkup({
          control: row.control,
          id: row.controlId || row.id,
          name: row.name,
        }).replace(
          ">" + h(st(this, "security.close")) + "</button>",
          ">" + h(st(this, "security.close")) + "…</button>",
        )
      : "";
    return (
      '<li class="entry-sensor-row"><div class="entry-sensor-label">' +
      icon(row.icon) +
      "<strong>" +
      h(row.name) +
      "</strong></div>" +
      '<div class="entry-sensor-state entry-tone--' +
      row.tone +
      '"><span>' +
      h(row.status) +
      "</span>" +
      (row.note ? "<small>" + h(row.note) + "</small>" : "") +
      '</div><div class="entry-sensor-action">' +
      controlMarkup +
      "</div></li>"
    );
  }
  windowSummary(rows, selected, mobile = false) {
    const state = detailCounts(this, rows);
    return (
      '<div class="' +
      (mobile ? "entry-mobile-foot" : "entry-window-summary") +
      '"><span>' +
      (mobile ? "" : icon(groupIcons.windows)) +
      "<strong>" +
      h(st(this, "security.windows")) +
      "</strong>" +
      (mobile
        ? ' · <span class="entry-window-mobile-label entry-tone--' +
          state.tone +
          '">' +
          h(state.label) +
          "</span>"
        : "") +
      "</span>" +
      (mobile
        ? this.filterButton(
            "all",
            st(this, "security.allEntries"),
            selected,
            "entry-text-button",
          )
        : '<span class="entry-tone--' +
          state.tone +
          '">' +
          h(state.label) +
          "</span>" +
          (rows.length
            ? this.filterButton(
                "windows",
                st(this, "security.viewSensors"),
                selected,
                "entry-text-button",
              )
            : "<span></span>")) +
      "</div>"
    );
  }
  render() {
    if (!this.cfg) return "";
    const data = this.entries,
      compact = this.entryCompact;
    const filter = this.filter;
    const count = data.attention.length;
    const title =
      compact && filter === "attention"
        ? st(this, "security.attention") +
          (count ? " · " + formatNumber(this.locale || "en-US", count) : "")
        : this.attentionTitle;
    const showFilters = !(compact && filter === "attention");
    const nav = showFilters
      ? '<div class="entry-filters" role="group" aria-label="' +
        h(st(this, "security.filter")) +
        '">' +
        filters
          .map((k) =>
            this.filterButton(
              k,
              st(this, filterNames[k]) +
                (k === "attention"
                  ? " · " + formatNumber(this.locale || "en-US", count)
                  : ""),
              filter,
            ),
          )
          .join("") +
        "</div>"
      : "";
    let rows = data[filter] ?? data.all;
    // Healthy windows are summarized, not silently removed: their complete list is one tap away.
    if (filter === "all")
      rows = rows.filter((row) => row.group !== "windows" || row.rank < 4);
    const empty =
      filter === "attention"
        ? data.all.length
          ? st(this, "security.noneAttention")
          : st(this, "security.noneConfigured")
        : filter === "all" && data.all.length
          ? st(this, "security.windowBelow")
          : st(
              this,
              filter === "doors"
                ? "security.noneDoors"
                : filter === "locks"
                  ? "security.noneLocks"
                  : filter === "windows"
                    ? "security.noneWindows"
                    : "security.noneConfigured",
            );
    const list = rows.length
      ? '<ul class="entry-sensor-list" aria-label="' +
        h(st(this, filterNames[filter])) +
        '">' +
        rows.map((row) => this.renderRow(row)).join("") +
        "</ul>"
      : '<p class="entry-empty">' + h(empty) + "</p>";
    const summary =
      compact && filter === "attention"
        ? this.windowSummary(data.windows, filter, true)
        : filter === "all"
          ? this.windowSummary(data.windows, filter)
          : "";
    return section(
      this,
      title,
      "entry-points-card" + (compact ? " entry-points-card--compact" : ""),
      nav + list + summary,
    );
  }
}

function registerSecurityCard(
  tag: string,
  component: CustomElementConstructor,
  name: string,
  description: string,
) {
  if (!customElements.get(tag)) customElements.define(tag, component);
  const host = window as typeof window & {
    customCards?: Array<{
      type: string;
      name: string;
      description: string;
      preview?: boolean;
    }>;
  };
  const cards = (host.customCards ??= []);
  if (!cards.some((entry) => entry.type === tag))
    cards.push({
      type: tag,
      name,
      description,
      preview: tag === "harborline-security-entry",
    });
}

export function registerSecurityAlarmPanel() {
  registerSecurityCard(
    "harborline-security-alarm",
    HarborlineSecurityAlarm,
    "Harborline Security Alarm",
    "Alarm state and native code-required keypad.",
  );
}

export function registerSecurityEntryPoints() {
  registerSecurityCard(
    "harborline-security-entry",
    HarborlineSecurityEntryPoints,
    "Harborline Security Entry Points",
    "Door, garage, lock and window monitoring with exception-first filters.",
  );
}

interface PointState {
  text: string;
  rank: number;
  tone: string;
  closed?: boolean;
  open?: boolean;
  unknown?: boolean;
}
interface SecurityParent extends HTMLElement {
  cfg?: Record<string, any>;
  alarmData: { available: boolean; pin: boolean; [key: string]: any };
  alarmExplicitlyBound: boolean;
  entity(id: string): import("../types.js").EntityState;
  state(id: string): string;
  locale?: string;
  timezone?: string;
  compact?: boolean;
  setConfig(config: Record<string, unknown>): void;
  activate(key: string): void;
  canControl(kind: string, id: string): boolean;
  connectedCallback(): void;
  disconnectedCallback(): void;
  update(): void;
  controlMarkup(view: { control: string; id: string; name: string }): string;
  controlConfig(kind: string, id: string): Record<string, any>;
  focusAction(key: string): void;
}
