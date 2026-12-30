import { translate } from "../localization/locale.mjs";
import type { TranslationKey } from "../localization/catalogs.mjs";
import {
  asObjectField,
  choice,
  device,
  entity,
  entityRows,
  flag,
  form,
  normalizedEditor,
  records,
  section,
  text,
} from "../ui/editor-schema.mjs";
import {
  describeDeviceRoles,
  deviceForEntity,
  resolveDeviceRoles,
  type DeviceRole,
} from "../device-entities.mjs";
import {
  CoverEntityFeature,
  featureMaskIncludes,
} from "../ha-supported-features.mjs";
import type { HomeAssistant } from "../types.js";
import { decorativeMdi as symbol } from "../ui/markup.mjs";
import { renderCardShell } from "../ui/chrome.mjs";
import {
  compactWidthField,
  compactWidthHelper,
} from "../ui/responsive-presentation.mjs";
const alarmRole: DeviceRole = { domains: ["alarm_control_panel"] };
const lockRole: DeviceRole = { domains: ["lock"] };
const contactRole: DeviceRole = {
  domains: ["binary_sensor", "cover"],
  match: ({ entity, state }) =>
    entity.startsWith("cover.")
      ? state.attributes.device_class === "garage"
      : ["door", "opening", "garage_door"].includes(
          state.attributes.device_class,
        ),
};
const windowRole: DeviceRole = {
  domains: ["binary_sensor"],
  deviceClasses: ["window"],
};
const groupRoles = { locks: lockRole, doors: contactRole, windows: windowRole };

type SecurityRecord = Record<string, any>;

/** Device-only choices are monitoring sources. Explicit overrides preserve legacy
 * controls, but only the selected device's own explicitly bound actuator is safe. */
export function resolveSecurityConfig(
  config: SecurityRecord,
  hass?: HomeAssistant,
): SecurityRecord {
  const resolved = { ...config };
  if (config.alarm_device) {
    const { alarm } = resolveDeviceRoles(hass, {
      device: config.alarm_device,
      roles: { alarm: alarmRole },
      overrides: { alarm: config.alarm },
    });
    resolved.alarm = alarm;
  }
  if (config.groups) {
    resolved.groups = { ...config.groups };
    for (const [group, role] of Object.entries(groupRoles)) {
      if (!Array.isArray(config.groups[group])) continue;
      resolved.groups[group] = config.groups[group].map((row) => {
        if (!row || typeof row !== "object" || !row.device) return row;
        const { entity } = resolveDeviceRoles(hass, {
          device: row.device,
          roles: { entity: role },
          overrides: { entity: row.entity },
        });
        const lock =
          row.lock &&
          row.entity === entity &&
          deviceForEntity(hass, entity) === row.device
            ? row.lock
            : undefined;
        return { ...row, entity, lock };
      });
    }
  }
  return resolved;
}
export function explicitSecurityTarget(
  entity: string | undefined,
  row: string | SecurityRecord | undefined,
  hass?: HomeAssistant,
): boolean {
  if (!entity || !row) return false;
  if (typeof row === "string") return row === entity;
  return (
    row.entity === entity &&
    (!row.device || deviceForEntity(hass, entity) === row.device)
  );
}

/** Group sources use device first; explicit commands remain independently authorized. */
export function securityEditorForm(
  presentation: "summary" | "alarm" | "entries" = "summary",
) {
  const members = (key: string, domains: string[]) =>
    records(
      key,
      {
        device: asObjectField(
          device(
            "device",
            key === "doors"
              ? [
                  {
                    domain: "binary_sensor",
                    device_class: ["door", "opening", "garage_door"],
                  },
                  { domain: "cover", device_class: "garage" },
                ]
              : key === "windows"
                ? [{ domain: "binary_sensor", device_class: "window" }]
                : [{ domain: "lock" }],
          ),
          "Device",
        ),
        name: asObjectField(text("name"), "Display name (optional)"),
        entity: asObjectField(
          entity("entity", domains),
          "Entity override / explicit control target (optional)",
        ),
        health: asObjectField(
          entity("health", ["binary_sensor"], false, true),
          "Advanced: health sensors",
        ),
        ...(key === "doors"
          ? {
              obstruction: asObjectField(
                entity("obstruction", ["binary_sensor"]),
                "Advanced: obstruction sensor (required to close a cover)",
              ),
              lock: asObjectField(
                entity("lock", ["lock"]),
                "Advanced: paired lock (optional)",
              ),
            }
          : {}),
      },
      "entity",
    );
  return form(
    [
      ...(presentation !== "entries"
        ? [device("alarm_device", [{ domain: "alarm_control_panel" }])]
        : []),
      section(
        "groups",
        presentation === "alarm"
          ? "Optional entry point groups"
          : "Entry point groups",
        [
          members("locks", ["lock"]),
          members("doors", ["binary_sensor", "cover"]),
          members("windows", ["binary_sensor"]),
        ],
      ),
      text("title"),
      section(
        "commands",
        "Advanced: explicit controls and safety",
        [
          ...(presentation !== "entries"
            ? [entity("alarm", ["alarm_control_panel"])]
            : []),
          flag("read_only"),
        ],
        true,
      ),
      ...(presentation !== "alarm"
        ? [
            section(
              "display",
              "Display options",
              [
                ...(presentation === "summary"
                  ? [flag("compact"), flag("responsive"), compactWidthField()]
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
              ],
              true,
            ),
          ]
        : []),
    ],
    {
      read_only: "Read-only",
      alarm: "Alarm entity / explicit control target",
      alarm_device: "Alarm device",
      compact_max_width: "Compact maximum width (px)",
    },
    {
      compact_max_width: compactWidthHelper,
      read_only:
        "Disable remote actions. Device-only assignments monitor status; explicit entity overrides on the selected device are required for commands, along with existing capability checks and confirmations.",
      groups:
        "Choose one device per monitored entry. For unusual integrations, select the compatible entity directly instead. If multiple entities match, select an override. Selecting only a device monitors status; closing a cover requires an explicit obstruction sensor and a known clear state. Missing configured health sensors block applicable commands.",
      alarm_device:
        "Choose the physical alarm device for status. If there is no device, select the alarm entity under Advanced. Commands require an explicitly bound entity; existing native PIN and availability checks still apply.",
    },
  );
}
export function securityEditor(
  presentation: "summary" | "alarm" | "entries" = "summary",
) {
  return normalizedEditor(
    securityEditorForm(presentation),
    ["locks", "doors", "windows"].map((key) => entityRows(["groups", key])),
    {
      describe(config, hass) {
        const bindings = config as SecurityRecord;
        return [
          ...describeDeviceRoles(
            hass,
            {
              device: bindings.alarm_device,
              roles: { alarm: alarmRole },
              overrides: { alarm: bindings.alarm },
            },
            { alarm: "Alarm panel" },
          ),
          ...Object.entries(groupRoles).flatMap(([group, role]) =>
            (Array.isArray(bindings?.groups?.[group])
              ? bindings.groups[group]
              : []
            ).flatMap((row, index) =>
              row?.device
                ? describeDeviceRoles(
                    hass,
                    {
                      device: row.device,
                      roles: { entity: role },
                      overrides: { entity: row.entity },
                    },
                    {
                      entity:
                        group[0].toUpperCase() +
                        group.slice(1) +
                        " " +
                        (index + 1),
                    },
                  )
                : [],
            ),
          ),
        ];
      },
    },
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
      name: "security.locks",
      icon: "lock-outline",
      clear: "security.allLocked",
      problem: "unlocked",
      domains: ["lock"],
    },
    doors: {
      name: "security.doors",
      icon: "door-closed",
      clear: "security.allClosed",
      problem: "open",
      domains: ["binary_sensor", "cover"],
    },
    windows: {
      name: "security.windows",
      icon: "window-closed-variant",
      clear: "security.allClosed",
      problem: "open",
      domains: ["binary_sensor"],
    },
  };
  const alarmStates = {
    disarmed: ["security.disarmed", "caution", "shield-off-outline"],
    armed_home: ["security.armedHome", "clear", "shield-check-outline"],
    armed_away: ["security.armedAway", "clear", "shield-check-outline"],
    armed_night: ["security.armedNight", "clear", "shield-check-outline"],
    armed_vacation: ["security.armedVacation", "clear", "shield-check-outline"],
    armed_custom_bypass: [
      "security.armedBypass",
      "caution",
      "shield-alert-outline",
    ],
    arming: ["security.arming", "caution", "shield-outline"],
    pending: ["security.pending", "caution", "shield-alert-outline"],
    disarming: ["security.disarming", "caution", "shield-outline"],
    triggered: ["security.triggered", "problem", "shield-alert-outline"],
  };

  const controls = {
    lock: {
      group: "locks",
      domain: "lock",
      service: "lock",
      from: "unlocked",
      done: "locked",
      verb: "security.lock",
      icon: "lock-outline",
      prompt: "security.lockPrompt",
    },
    close: {
      group: "doors",
      domain: "cover",
      service: "close_cover",
      from: "open",
      done: "closed",
      verb: "security.close",
      icon: "garage",
      prompt: "security.closePrompt",
    },
  };
  class HarborlineSecuritySummary extends Base {
    securityText(key: string, values?: Record<string, string | number>) {
      return translate(this.locale ?? "en-US", key as TranslationKey, values);
    }
    securityState(state: string) {
      return this.securityText("security.state." + state);
    }
    declare securityConfig: SecurityRecord;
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
            /^security-(?:lock|close)(?::.+$|-submit$)/.test(key)
          )
        )
          return;
        e.preventDefault();
        this.activate(key);
      });
    }
    setConfig(config: SecurityRecord) {
      this.securityConfig = config;
      super.setConfig(resolveSecurityConfig(config, this.hass));
    }
    set hass(value: HomeAssistant) {
      if (this.securityConfig)
        this.cfg = resolveSecurityConfig(this.securityConfig, value);
      super.hass = value;
    }
    get hass(): HomeAssistant {
      return super.hass;
    }
    get alarmExplicitlyBound() {
      const config = this.securityConfig ?? this.cfg;
      return explicitSecurityTarget(
        this.cfg?.alarm,
        {
          entity: config?.alarm,
          device: config?.alarm_device,
        },
        this.hass,
      );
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
          if (!config.domains.some((d) => entityId(id, d))) {
            if (item?.device)
              items.push({
                name: item.name || this.securityText("security.selectedDevice"),
                tone: "caution",
                label: this.securityText("security.compatibleEntity"),
              });
            continue;
          }
          if (seen.has(id)) continue;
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
              ? this.securityText("security.obstruction")
              : obstruction !== null && obstruction !== "off"
                ? this.securityText("security.obstructionUnavailable")
                : "";
          if (bad)
            items.push({
              id,
              name,
              tone: "problem",
              label: this.securityState(config.problem),
              problem: true,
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
            items.push({
              name,
              tone: "problem",
              label: this.securityText("security.jammed"),
            });
          else if (fault)
            items.push({
              name,
              tone: "caution",
              label: this.securityText("security.sensorTrouble"),
            });
          else if (healthUnknown)
            items.push({
              name,
              tone: "caution",
              label: this.securityText("security.sensorUnknown"),
            });
          else if (!okay)
            items.push({
              name,
              tone: "caution",
              label: ["opening", "closing", "locking", "unlocking"].includes(
                state,
              )
                ? this.securityState(state)
                : this.securityText("security.statusUnavailable"),
            });
        }
        const count = items.filter(
          (x) => x.tone === "problem" && x.problem === true,
        ).length;
        const attention = items.length - count;
        items.sort(
          (x, y) => Number(y.tone === "problem") - Number(x.tone === "problem"),
        );
        return {
          ...config,
          name: this.securityText(config.name),
          key,
          items,
          tone: items.some((x) => x.tone === "problem")
            ? "problem"
            : items.length || !seen.size
              ? "caution"
              : "clear",
          summary:
            !seen.size && !items.length
              ? this.securityText("security.notMonitored")
              : items.length
                ? [
                    count
                      ? this.securityText(
                          key === "locks"
                            ? "security.countUnlock"
                            : "security.countOpen",
                          { count },
                        )
                      : "",
                    attention
                      ? this.securityText("security.countCheck", {
                          count: attention,
                        })
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : this.securityText(config.clear),
        };
      });
    }
    get alarmData() {
      const e = this.entity(this.cfg?.alarm);
      const [label, tone, icon] = alarmStates[e?.state] ?? [
        "security.statusUnavailable",
        "caution",
        "shield-alert-outline",
      ];
      const pin = Boolean(
        e &&
        ["number", "text"].includes(e.attributes?.code_format) &&
        e.attributes?.code_arm_required === true,
      );
      return {
        label: this.securityText(label),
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
              this.securityText("security.more", { count: remaining }),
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
        html(
          this.securityText("security.actionFor", {
            action: this.securityText(action.verb),
            name,
          }),
        ) +
        '" aria-haspopup="dialog">' +
        symbol(action.icon) +
        html(this.securityText(action.verb)) +
        "</button>"
      );
    }
    alarmMarkup() {
      if (!entityId(this.cfg?.alarm, "alarm_control_panel")) {
        return this.cfg?.alarm_device
          ? '<div class="security-alarm"><strong class="security-tone-caution">' +
              html(this.securityText("security.alarmOverride")) +
              "</strong></div>"
          : "";
      }
      const a = this.alarmData;
      return (
        '<div class="security-alarm">' +
        this.action(
          "security-alarm",
          "<span>" +
            symbol(a.icon) +
            html(this.securityText("security.alarm")) +
            '</span><strong class="security-tone-' +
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
        title = this.cfg.title || this.securityText("security.title");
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
          ? this.securityText("security.armed")
          : alarm === "disarmed"
            ? this.securityText("security.disarmed")
            : alarm === "arming"
              ? this.securityText("security.alarmArming")
              : alarm === "disarming"
                ? this.securityText("security.alarmDisarming")
                : alarm === "pending"
                  ? this.securityText("security.alarmDelay")
                  : this.securityText("security.alarmUnavailable");
        const text =
          alarm === "triggered"
            ? this.securityText("security.alarmTriggered")
            : n
              ? this.securityText("security.countCheck", { count: n })
              : tone === "clear"
                ? this.securityText(
                    armed || alarm === "disarmed"
                      ? "security.secure"
                      : "security.secureOther",
                    { alarm: alarmText },
                  )
                : this.securityText("security.checkMonitoring");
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
        {
          className: "card security",
          label: title,
          header: this.cardHeader({ title, kind: "eyebrow" }),
        },
        this.alarmMarkup() + list.map((g) => this.groupMarkup(g)).join(""),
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
    controlHealthClear(item) {
      if (item?.health == null) return true;
      return (
        Array.isArray(item.health) &&
        item.health.every(
          (sensor) =>
            entityId(sensor, "binary_sensor") && this.state(sensor) === "off",
        )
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
      const raw = (this.securityConfig ?? this.cfg)?.groups?.[
        controls[kind].group
      ];
      if (
        !Array.isArray(raw) ||
        !raw.some((row) => explicitSecurityTarget(id, row, this.hass))
      )
        return false;
      if (!this.controlHealthClear(item)) return false;
      if (kind === "lock") {
        // Use raw bindings so unresolved device overrides cannot drop a guard.
        // A lock with no configured contact retains its explicit legacy control.
        const doors = (this.securityConfig ?? this.cfg)?.groups?.doors;
        const pairs = (Array.isArray(doors) ? doors : []).filter(
          (row) => row?.lock === id,
        );
        if (pairs.length === 0) return true;
        if (pairs.length !== 1) return false;
        const row = pairs[0];
        return (
          entityId(row.entity, "binary_sensor") &&
          explicitSecurityTarget(row.entity, row, this.hass) &&
          this.state(row.entity) === "off" &&
          this.controlHealthClear(row)
        );
      }
      return (
        e.attributes?.device_class === "garage" &&
        featureMaskIncludes(
          e.attributes.supported_features,
          CoverEntityFeature.CLOSE,
        ) &&
        entityId(item.obstruction, "binary_sensor") &&
        (!item.device ||
          deviceForEntity(this.hass, item.obstruction) === item.device) &&
        this.state(item.obstruction) === "off"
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
        this.alarmExplicitlyBound &&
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
        const title = this.securityText("security.actionFor", {
          action: this.securityText(action.verb),
          name:
            x?.name ||
            e?.attributes?.friendly_name ||
            this.securityText("security.item"),
        });
        const message =
          e?.state === action.done
            ? this.securityText("security." + kind + "Done")
            : this.controlMessage === "sending"
              ? this.securityText("security." + kind + "Sending")
              : this.controlMessage === "sent"
                ? this.securityText("security." + kind + "Sent")
                : this.controlMessage === "error"
                  ? this.securityText("security." + kind + "Error")
                  : this.canControl(kind, id) &&
                      this.controlMessage === "confirm"
                    ? this.securityText(action.prompt)
                    : kind === "close" && this.state(x?.obstruction) === "on"
                      ? this.securityText("security.obstructionBlocked")
                      : this.securityText("security." + kind + "Blocked");
        const confirm =
          this.controlMessage === "confirm" && this.canControl(kind, id)
            ? this.action(
                "security-" + kind + "-submit",
                this.securityText("security." + kind + "Confirm"),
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
          title: this.securityText("security.alarm"),
          body:
            '<p class="security-alarm-modal security-tone-' +
            a.tone +
            '">' +
            html(a.label) +
            '</p><p class="security-dialog-copy">' +
            (this.cfg?.read_only === true || !this.alarmExplicitlyBound
              ? this.securityText("security.readOnly")
              : a.pin
                ? this.securityText("security.panelUnavailable")
                : this.securityText("security.configureCode")) +
            "</p>",
        };
      }
      if (key === "security-overview")
        return {
          title: this.cfg.title || this.securityText("security.title"),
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
  return HarborlineSecuritySummary;
}

export function registerSecurityCard(dependencies: SecurityDependencies) {
  const type = "harborline-security-summary";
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
    name: "Harborline Security Summary",
    description:
      "Lock and contact summaries with confirmation before locking or closing a garage and a native PIN-protected alarm keypad.",
  });
}

interface SecurityDependencies {
  Base: new (...args: any[]) => any;
  html: (value: unknown) => string;
  entityId: (id: unknown, domain?: string) => boolean;
}
