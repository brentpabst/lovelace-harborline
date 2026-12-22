import {
  asObjectField,
  choice,
  entity,
  entityRows,
  flag,
  form,
  normalizedEditor,
  records,
  section,
  text,
} from "../ui/editor-schema.mjs";
import { decorativeMdi as symbol } from "../ui/markup.mjs";
import { renderCardShell } from "../ui/chrome.mjs";
/** Group sources are explicit entity bindings; the existing command guards remain authoritative. */
export function securityEditorForm(
  presentation: "summary" | "alarm" | "entries" = "summary",
) {
  const members = (key: string, domains: string[]) =>
    records(
      key,
      {
        entity: asObjectField(entity("entity", domains, true), "Entity"),
        name: asObjectField(text("name"), "Display name"),
        health: asObjectField(
          entity("health", ["binary_sensor"], false, true),
          "Health sensors",
        ),
        ...(key === "doors"
          ? {
              obstruction: asObjectField(
                entity("obstruction", ["binary_sensor"]),
                "Obstruction sensor",
              ),
              lock: asObjectField(entity("lock", ["lock"]), "Paired lock"),
            }
          : {}),
      },
      "entity",
    );
  return form(
    [
      text("title"),
      ...(presentation !== "entries"
        ? [entity("alarm", ["alarm_control_panel"])]
        : []),
      flag("read_only"),
      ...(presentation === "summary"
        ? [flag("compact"), flag("responsive")]
        : []),
      ...(presentation === "entries"
        ? [
            choice("default_filter", [
              { value: "attention", label: "Needs attention" },
              { value: "doors", label: "Doors" },
              { value: "locks", label: "Locks" },
              { value: "windows", label: "Windows" },
              { value: "all", label: "All" },
            ]),
          ]
        : []),
      section("groups", "Entry point groups", [
        members("locks", ["lock"]),
        members("doors", ["binary_sensor", "cover"]),
        members("windows", ["binary_sensor"]),
      ]),
    ],
    { read_only: "Read-only" },
    {
      read_only:
        "Disable remote actions. Otherwise the card still requires capability checks and explicit confirmations.",
    },
  );
}
export function securityEditor(
  presentation: "summary" | "alarm" | "entries" = "summary",
) {
  return normalizedEditor(
    securityEditorForm(presentation),
    ["locks", "doors", "windows"].map((key) => entityRows(["groups", key])),
  );
}

/* Contact summaries, confirmed locking and garage closing. Alarm PIN entry stays native. */
export function createHomeSecurityCard({
  Base,
  html,
  entityId,
}: SecurityDependencies) {
  const groups = {
    locks: {
      name: "Locks",
      icon: "lock-outline",
      clear: "All locked",
      problem: "unlocked",
      domains: ["lock"],
    },
    doors: {
      name: "Doors",
      icon: "door-closed",
      clear: "All closed",
      problem: "open",
      domains: ["binary_sensor", "cover"],
    },
    windows: {
      name: "Windows",
      icon: "window-closed-variant",
      clear: "All closed",
      problem: "open",
      domains: ["binary_sensor"],
    },
  };
  const alarmStates = {
    disarmed: ["Disarmed", "caution", "shield-off-outline"],
    armed_home: ["Armed home", "clear", "shield-check-outline"],
    armed_away: ["Armed away", "clear", "shield-check-outline"],
    armed_night: ["Armed night", "clear", "shield-check-outline"],
    armed_vacation: ["Armed vacation", "clear", "shield-check-outline"],
    armed_custom_bypass: [
      "Armed with bypass",
      "caution",
      "shield-alert-outline",
    ],
    arming: ["Arming", "caution", "shield-outline"],
    pending: ["Entry delay", "caution", "shield-alert-outline"],
    disarming: ["Disarming", "caution", "shield-outline"],
    triggered: ["Triggered", "problem", "shield-alert-outline"],
  };
  const human = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const controls = {
    lock: {
      group: "locks",
      domain: "lock",
      service: "lock",
      from: "unlocked",
      done: "locked",
      verb: "Lock",
      icon: "lock-outline",
      prompt: "Confirm that you want to lock this entry.",
    },
    close: {
      group: "doors",
      domain: "cover",
      service: "close_cover",
      from: "open",
      done: "closed",
      verb: "Close",
      icon: "garage",
      prompt:
        "Make sure the doorway is clear and you can monitor the door as it closes.",
    },
  };
  // Home Assistant CoverEntityFeature.CLOSE.
  const coverClose = 2;
  class NavySecurity extends Base {
    declare controlMessage: string;
    declare controlTarget: string;
    declare controlTicket: symbol;
    static stylesheet = "styles/cards/security-lock-actions.css";
    static extraStylesheets = ["__HARBORLINE_CSS__home-security-01.css__"];
    static rows = 4;
    static getConfigForm() {
      return securityEditorForm();
    }
    static getConfigElement() {
      return securityEditor();
    }
    constructor() {
      super();
      this.dialog.addEventListener("click", (e) => {
        const button = e.target.closest?.("button[data-action]");
        const key = button?.dataset.action ?? "";
        if (
          !button ||
          button.disabled ||
          !(
            key === "security-alarm" ||
            /^security-(?:lock:|close(?::|-submit$))/.test(key)
          )
        )
          return;
        e.preventDefault();
        this.activate(key);
      });
    }
    get groupData() {
      return Object.entries(groups).map(([key, config]) => {
        const items = [],
          seen = new Set();
        for (const record of Array.isArray(this.cfg?.groups?.[key])
          ? this.cfg.groups[key]
          : []) {
          const item = typeof record === "string" ? { entity: record } : record;
          const id = item?.entity;
          if (!config.domains.some((d) => entityId(id, d)) || seen.has(id))
            continue;
          seen.add(id);
          const e = this.entity(id),
            state = e?.state;
          const name = item.name || e?.attributes?.friendly_name || id;
          const bad =
            key === "locks"
              ? state === "unlocked"
              : state === "open" || state === "on";
          const okay =
            key === "locks"
              ? state === "locked"
              : state === "closed" || state === "off";
          const health = (Array.isArray(item.health) ? item.health : []).filter(
            (x) => entityId(x, "binary_sensor"),
          );
          const fault = health.some((x) => this.state(x) === "on");
          const healthUnknown = health.some(
            (x) => !["on", "off"].includes(this.state(x)),
          );
          const obstruction =
            key === "doors" &&
            entityId(id, "cover") &&
            entityId(item.obstruction, "binary_sensor")
              ? this.state(item.obstruction)
              : null;
          const note =
            obstruction === "on"
              ? "Obstruction detected"
              : obstruction !== null && obstruction !== "off"
                ? "Obstruction sensor unavailable"
                : "";
          if (bad)
            items.push({
              id,
              name,
              tone: "problem",
              label: human(config.problem),
              note,
              control:
                key === "locks" && this.canControl("lock", id)
                  ? "lock"
                  : key === "doors" && this.canControl("close", id)
                    ? "close"
                    : null,
            });
          else if (note)
            items.push({
              name,
              tone: obstruction === "on" ? "problem" : "caution",
              label: note,
            });
          else if (key === "locks" && state === "jammed")
            items.push({ name, tone: "problem", label: "Jammed" });
          else if (fault)
            items.push({ name, tone: "caution", label: "Sensor trouble" });
          else if (healthUnknown)
            items.push({
              name,
              tone: "caution",
              label: "Sensor check unavailable",
            });
          else if (!okay)
            items.push({
              name,
              tone: "caution",
              label: ["opening", "closing", "locking", "unlocking"].includes(
                state,
              )
                ? human(state)
                : "Status unavailable",
            });
        }
        const count = items.filter(
          (x) => x.tone === "problem" && x.label === human(config.problem),
        ).length;
        const attention = items.length - count;
        items.sort(
          (x, y) => Number(y.tone === "problem") - Number(x.tone === "problem"),
        );
        return {
          ...config,
          key,
          items,
          tone: items.some((x) => x.tone === "problem")
            ? "problem"
            : items.length || !seen.size
              ? "caution"
              : "clear",
          summary: !seen.size
            ? "Not monitored"
            : items.length
              ? [
                  count ? count + " " + config.problem : "",
                  attention ? attention + " to check" : "",
                ]
                  .filter(Boolean)
                  .join(" · ")
              : config.clear,
        };
      });
    }
    get alarmData() {
      const e = this.entity(this.cfg?.alarm);
      const [label, tone, icon] = alarmStates[e?.state] ?? [
        "Status unavailable",
        "caution",
        "shield-alert-outline",
      ];
      const pin = Boolean(
        e &&
        ["number", "text"].includes(e.attributes?.code_format) &&
        e.attributes?.code_arm_required === true,
      );
      return {
        label,
        tone,
        icon,
        pin,
        available: Boolean(alarmStates[e?.state]),
      };
    }
    groupMarkup(g, all = false) {
      const shown = all ? g.items : g.items.slice(0, 3);
      const exceptions = shown.length
        ? '<ul class="security-exceptions">' +
          shown
            .map(
              (x) =>
                "<li><span>" +
                html(x.name) +
                '</span><div class="security-exception-end"><span class="security-tone-' +
                x.tone +
                '">' +
                html(x.label + (x.note ? " · " + x.note : "")) +
                "</span>" +
                this.controlMarkup(x) +
                "</div></li>",
            )
            .join("") +
          "</ul>"
        : "";
      const remaining = g.items.length - shown.length;
      return (
        '<section class="security-group" aria-label="' +
        html(g.name) +
        '"><div class="security-row"><span>' +
        symbol(g.icon) +
        html(g.name) +
        '</span><strong class="security-tone-' +
        g.tone +
        '">' +
        html(g.summary) +
        "</strong></div>" +
        exceptions +
        (remaining
          ? this.action(
              "security-group-" + g.key,
              "View " + remaining + " more",
              "security-more",
            )
          : "") +
        "</section>"
      );
    }
    controlMarkup({ control, id, name }) {
      const action = controls[control];
      if (!action) return "";
      return (
        '<button type="button" class="security-lock-button" data-action="security-' +
        control +
        ":" +
        html(id) +
        '" aria-label="' +
        html(action.verb + " " + name) +
        '" aria-haspopup="dialog">' +
        symbol(action.icon) +
        action.verb +
        "</button>"
      );
    }
    alarmMarkup() {
      if (!entityId(this.cfg?.alarm, "alarm_control_panel")) return "";
      const a = this.alarmData;
      return (
        '<div class="security-alarm">' +
        this.action(
          "security-alarm",
          "<span>" +
            symbol(a.icon) +
            'Alarm</span><strong class="security-tone-' +
            a.tone +
            '">' +
            html(a.label) +
            "</strong>" +
            symbol("chevron-right"),
          "security-alarm-button",
        ) +
        "</div>"
      );
    }
    render() {
      if (!this.cfg) return "";
      const list = this.groupData,
        title = this.cfg.title || "Security";
      if (this.compact) {
        const n = list.reduce((a, g) => a + g.items.length, 0);
        const tone = list.some((g) => g.tone === "problem")
          ? "problem"
          : list.some((g) => g.tone === "caution")
            ? "caution"
            : "clear";
        const alarm = this.state(this.cfg.alarm);
        const armed =
          typeof alarm === "string" &&
          alarm.startsWith("armed_") &&
          Object.hasOwn(alarmStates, alarm);
        const alarmText = armed
          ? "Armed"
          : alarm === "disarmed"
            ? "Disarmed"
            : alarm === "arming"
              ? "Alarm arming"
              : alarm === "disarming"
                ? "Alarm disarming"
                : alarm === "pending"
                  ? "Alarm entry delay"
                  : "Alarm unavailable";
        const text =
          alarm === "triggered"
            ? "Alarm triggered"
            : n
              ? n + " to check"
              : tone === "clear"
                ? (armed || alarm === "disarmed" ? "Secure & " : "Secure, ") +
                  alarmText
                : "Check monitoring";
        return (
          '<section class="security-compact" aria-label="' +
          html(title) +
          '">' +
          this.homeStatusPill("security-overview", {
            title,
            subtitle: text,
            glyph: symbol("shield-home-outline"),
            tone: "security-tone-" + (alarm === "triggered" ? "problem" : tone),
          }) +
          "</section>"
        );
      }
      return renderCardShell(
        { className: "card security", label: title },
        this.cardHeader({ title, kind: "eyebrow" }) +
          this.alarmMarkup() +
          list.map((g) => this.groupMarkup(g)).join(""),
      );
    }
    controlConfig(kind, id) {
      const action = controls[kind];
      if (!action || !entityId(id, action.domain)) return undefined;
      const items = this.cfg?.groups?.[action.group];
      return (Array.isArray(items) ? items : []).find(
        (item) => (typeof item === "string" ? item : item?.entity) === id,
      );
    }
    canControl(kind, id) {
      const item = this.controlConfig(kind, id),
        e = this.entity(id);
      if (
        this.cfg?.read_only === true ||
        !item ||
        !this.hass?.callService ||
        e?.state !== controls[kind].from ||
        e.attributes?.code_format
      )
        return false;
      if (kind === "lock") return true;
      const health = (Array.isArray(item.health) ? item.health : []).filter(
        (x) => entityId(x, "binary_sensor"),
      );
      return (
        e.attributes?.device_class === "garage" &&
        Boolean(e.attributes.supported_features & coverClose) &&
        entityId(item.obstruction, "binary_sensor") &&
        this.state(item.obstruction) === "off" &&
        health.every((x) => this.state(x) === "off")
      );
    }
    async submitControl(kind) {
      if (!Object.hasOwn(controls, kind)) return;
      const id = this.controlTarget,
        action = controls[kind];
      if (
        !this.dialog.open ||
        this.returnAction !== "security-" + kind + "-confirm" ||
        this.controlTicket ||
        this.controlMessage !== "confirm"
      )
        return;
      if (!this.canControl(kind, id)) {
        this.controlMessage = "changed";
        this.syncDialog();
        return;
      }
      const token = Symbol();
      this.controlTicket = token;
      this.controlMessage = "sending";
      this.syncDialog();
      try {
        await this.hass.callService(
          action.domain,
          action.service,
          {},
          { entity_id: id },
        );
        if (this.controlTicket === token) this.controlMessage = "sent";
      } catch {
        if (this.controlTicket === token) this.controlMessage = "error";
      } finally {
        if (this.controlTicket === token) {
          this.controlTicket = null;
          if (this.isConnected && this.dialog.open) this.syncDialog();
        }
      }
    }
    activate(key) {
      const submit = /^security-(lock|close)-submit$/.exec(key);
      if (submit) {
        void this.submitControl(submit[1]);
        return;
      }
      const trigger = /^security-(lock|close):(.+)$/.exec(key);
      if (trigger) {
        const [, kind, id] = trigger;
        if (!this.canControl(kind, id) || this.controlTicket) return;
        this.controlTarget = id;
        this.controlMessage = "confirm";
        this.open("security-" + kind + "-confirm");
        return;
      }
      if (
        key === "security-alarm" &&
        this.cfg?.read_only !== true &&
        this.alarmData.pin &&
        this.alarmData.available
      ) {
        if (this.dialog.open) this.dialog.close();
        this.moreInfo(this.cfg.alarm);
      } else if (
        key === "security-overview" ||
        key === "security-alarm" ||
        key.startsWith("security-group-")
      )
        this.open(key);
    }
    details(key) {
      const match = /^security-(lock|close)-confirm$/.exec(key);
      if (match) {
        const kind = match[1],
          action = controls[kind];
        const id = this.controlTarget,
          e = this.entity(id),
          x = this.controlConfig(kind, id);
        const title =
          action.verb +
          " " +
          (x?.name || e?.attributes?.friendly_name || "item");
        const request = kind === "lock" ? "lock" : "close",
          noun = kind === "lock" ? "item" : "door";
        const message =
          e?.state === action.done
            ? "This " + noun + " is " + action.done + "."
            : this.controlMessage === "sending"
              ? "Sending the " + request + " request…"
              : this.controlMessage === "sent"
                ? action.verb +
                  " request sent. Waiting for the device to report " +
                  action.done +
                  "."
                : this.controlMessage === "error"
                  ? "The " +
                    request +
                    " request failed. Check the device and try again."
                  : this.canControl(kind, id) &&
                      this.controlMessage === "confirm"
                    ? action.prompt
                    : kind === "close" && this.state(x?.obstruction) === "on"
                      ? "An obstruction was detected. No close command was sent."
                      : "The current state can’t be confirmed. No " +
                        request +
                        " command was sent.";
        const confirm =
          this.controlMessage === "confirm" && this.canControl(kind, id)
            ? this.action(
                "security-" + kind + "-submit",
                "Confirm " + request,
                "security-lock-button security-lock-confirm",
              )
            : "";
        return {
          title,
          body:
            '<p class="security-dialog-copy" role="status">' +
            html(message) +
            "</p>" +
            confirm,
        };
      }
      if (key === "security-alarm") {
        const a = this.alarmData;
        return {
          title: "Alarm",
          body:
            '<p class="security-alarm-modal security-tone-' +
            a.tone +
            '">' +
            html(a.label) +
            '</p><p class="security-dialog-copy">' +
            (a.pin
              ? "The panel is unavailable. No controls were enabled."
              : "Set a code in your alarm integration to enable the keypad. No code-free controls are available here.") +
            "</p>",
        };
      }
      if (key === "security-overview")
        return {
          title: this.cfg.title || "Security",
          focusHeading: true,
          body:
            '<div class="security-dialog security-overview">' +
            this.alarmMarkup() +
            this.groupData.map((x) => this.groupMarkup(x, true)).join("") +
            "</div>",
        };
      const g = this.groupData.find((x) => key === "security-group-" + x.key);
      return g
        ? {
            title: g.name,
            body:
              '<div class="security-dialog">' +
              this.groupMarkup(g, true) +
              "</div>",
          }
        : null;
    }
  }
  return NavySecurity;
}

export function registerSecurityCard(dependencies: SecurityDependencies) {
  const type = "harborline-ui-home-security";
  if (customElements.get(type)) return;
  customElements.define(
    type,
    createHomeSecurityCard(dependencies) as unknown as CustomElementConstructor,
  );
  ((
    window as typeof window & {
      customCards?: Array<{
        type: string;
        name: string;
        description: string;
        preview?: boolean;
      }>;
    }
  ).customCards ??= []).push({
    type,
    name: "Navy Home · Security",
    description:
      "Lock and contact summaries with confirmation before locking or closing a garage and a native PIN-protected alarm keypad.",
  });
}

interface SecurityDependencies {
  Base: new (...args: any[]) => any;
  html: (value: unknown) => string;
  entityId: (id: unknown, domain?: string) => boolean;
}
