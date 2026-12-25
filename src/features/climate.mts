import {
  asObjectField,
  device,
  entity,
  form,
  normalizedEditor,
  records,
  text,
} from "../ui/editor-schema.mjs";
import { escapeHtml as h } from "../ui/markup.mjs";
import { renderCardShell } from "../ui/chrome.mjs";
import { HarborlineCard } from "../ui/lovelace-card.mjs";
import {
  deviceForEntity,
  describeDeviceRoles,
  resolveDeviceRoles,
} from "../device-entities.mjs";
import type { HomeAssistant } from "../types.js";
/* Desktop Climate uses HA entity capabilities and native climate service calls. */
const modeNames = {
  off: "Off",
  heat: "Heat",
  cool: "Cool",
  heat_cool: "Heat/cool",
  auto: "Auto",
  dry: "Dry",
  fan_only: "Fan",
};
const sleepMs = 20000;
const finite = (x) => typeof x === "number" && Number.isFinite(x);
const getName = (s) => modeNames[s] || s;
export interface ClimateZone {
  device?: string;
  entity?: string;
  label?: string;
  icon?: string;
}
type ResolvedZone = ClimateZone & { controlAllowed: boolean };
const climateEntity = (id: unknown): id is string =>
  typeof id === "string" && /^climate\.[a-z0-9_]+$/.test(id);

export function resolveClimateZones(
  zones: ClimateZone[],
  hass?: HomeAssistant,
): ResolvedZone[] {
  return (zones ?? []).map((zone) => {
    if (!zone.device)
      return {
        ...zone,
        entity: climateEntity(zone.entity) ? zone.entity : undefined,
        controlAllowed: climateEntity(zone.entity),
      };
    const resolved = resolveDeviceRoles(hass, {
      device: zone.device,
      roles: { entity: { domains: ["climate"] } },
      overrides: { entity: zone.entity },
    }).entity;
    return {
      ...zone,
      entity: climateEntity(resolved) ? resolved : undefined,
      controlAllowed:
        climateEntity(resolved) &&
        deviceForEntity(hass, resolved) === zone.device,
    };
  });
}

class HarborlineClimate extends HarborlineCard {
  declare pending: Map<
    string,
    {
      kind: string;
      value: string | number;
      timer?: ReturnType<typeof setTimeout>;
    }
  >;
  declare feedback: Map<string, string>;
  static stylesheet = "__HARBORLINE_CSS__climate-01.css__";
  static rows = 3;
  static getConfigForm() {
    return form(
      [
        records(
          "zones",
          {
            device: asObjectField(
              device("device", [{ domain: "climate" }]),
              "Thermostat device",
            ),
            entity: asObjectField(
              entity("entity", ["climate"]),
              "Thermostat entity (manual or override)",
            ),
            label: asObjectField(text("label"), "Display label (optional)"),
          },
          "label",
          true,
        ),
        text("title"),
      ],
      { zones: "Thermostat zones", title: "Title (optional)" },
      {
        zones:
          "Select one thermostat device or climate entity per zone. A unique thermostat on the device is selected automatically; if ambiguous, select its entity. The entity friendly name is the default label. Available controls depend on the thermostat capabilities.",
        title: "Defaults to Climate.",
      },
    );
  }
  static getDeviceEditorOptions() {
    return {
      describe: (config: Record<string, unknown>, hass?: HomeAssistant) =>
        (Array.isArray(config.zones) ? config.zones : []).flatMap(
          (zone: ClimateZone, index) => {
            if (!zone?.device) return [];
            const binding = {
              device: zone.device,
              roles: { entity: { domains: ["climate"] } },
              overrides: { entity: zone.entity },
            };
            const label = zone.label || "Zone " + (index + 1);
            const descriptions = describeDeviceRoles(hass, binding, {
              entity: label,
            });
            const effective = resolveClimateZones([zone], hass)[0];
            if (effective.entity && !effective.controlAllowed)
              descriptions.push(
                label + ": Controls unavailable for this device",
              );
            return descriptions;
          },
        ),
    };
  }
  static getConfigElement() {
    return normalizedEditor(
      this.getConfigForm(),
      [],
      this.getDeviceEditorOptions(),
    );
  }
  static getStubConfig() {
    return { zones: [] };
  }
  setConfig(cfg) {
    const zones: ClimateZone[] = (cfg.zones ?? []).filter(
      (z) =>
        climateEntity(z?.entity) ||
        (typeof z?.device === "string" && !!z.device),
    );
    if (!zones.length)
      throw Error("Choose at least one climate zone device or entity.");
    this.clearRemovedZones(zones, this.hass);
    super.setConfig({ ...cfg, zones });
  }
  constructor() {
    super();
    this.pending = new Map();
    this.feedback = new Map();
    this.content.addEventListener("change", (e) => {
      const select = (e.target as Element).closest<HTMLSelectElement>(
        "select[data-zone-mode]",
      );
      if (select) this.command(select.dataset.zoneMode, "mode", select.value);
    });
  }
  private clearRemovedZones(zones: ClimateZone[], hass?: HomeAssistant) {
    const active = new Set(
      resolveClimateZones(zones, hass)
        .filter((z) => z.controlAllowed)
        .map((z) => z.entity),
    );
    for (const [id, pending] of this.pending) {
      if (active.has(id)) continue;
      clearTimeout(pending.timer);
      this.pending.delete(id);
    }
    for (const id of this.feedback.keys()) {
      if (!active.has(id)) this.feedback.delete(id);
    }
  }
  resolvedZones() {
    return resolveClimateZones(this.cfg?.zones ?? [], this.hass);
  }
  set hass(value) {
    this.clearRemovedZones(this.cfg?.zones ?? [], value);
    for (const [id, p] of this.pending) {
      const e = value?.states?.[id];
      if (
        p.kind === "mode"
          ? e?.state === p.value
          : e?.attributes?.temperature === p.value
      ) {
        clearTimeout(p.timer);
        this.pending.delete(id);
        this.feedback.delete(id);
      }
    }
    super.hass = value;
  }
  get hass() {
    return super.hass;
  }
  disconnectedCallback() {
    for (const p of this.pending.values()) clearTimeout(p.timer);
    this.pending.clear();
  }
  unit() {
    return this.hass?.config?.unit_system?.temperature === "°C" ? "°C" : "°F";
  }
  num(x) {
    return finite(x)
      ? new Intl.NumberFormat(this.locale, { maximumFractionDigits: 1 }).format(
          x,
        )
      : "—";
  }
  zone(id) {
    const e = this.entity(id),
      s = e?.state,
      a = e?.attributes ?? {};
    const online = Boolean(e) && !["unavailable", "unknown", ""].includes(s);
    const flags = Number(a.supported_features) || 0;
    const modes = Array.isArray(a.hvac_modes)
      ? a.hvac_modes.filter((m) => Object.hasOwn(modeNames, m))
      : [];
    const range =
      online &&
      (s === "heat_cool" ||
        (s === "auto" &&
          ((flags & 2) !== 0 ||
            finite(a.target_temp_low) ||
            finite(a.target_temp_high))));
    const adjustable =
      online &&
      !range &&
      s !== "off" &&
      (flags & 1) !== 0 &&
      finite(a.temperature) &&
      finite(a.min_temp) &&
      finite(a.max_temp);
    const step =
      finite(a.target_temp_step) && a.target_temp_step > 0
        ? a.target_temp_step
        : this.unit() === "°C"
          ? 0.5
          : 1;
    const action = a.hvac_action;
    const display = !online
      ? "Unavailable"
      : action === "heating"
        ? "Heating"
        : action === "cooling"
          ? "Cooling"
          : action === "idle" && s !== "off"
            ? getName(s) + " · Idle"
            : getName(s);
    return { online, a, s, modes, range, adjustable, step, display, action };
  }
  tile(z: ResolvedZone) {
    const id = z.entity,
      x = this.zone(id),
      u = this.unit(),
      p = this.pending.has(id);
    const label = z.label || x.a.friendly_name || id || "Unassigned thermostat";
    const icon =
      typeof z.icon === "string" && /^mdi:[a-z0-9-]+$/.test(z.icon)
        ? z.icon
        : "mdi:thermostat";
    const badge =
      '<span class="desk-climate-status' +
      (x.action === "heating"
        ? " is-heating"
        : x.action === "cooling"
          ? " is-cooling"
          : "") +
      '">' +
      h(x.display) +
      "</span>";
    const measured =
      x.online && finite(x.a.current_temperature)
        ? "<strong>" +
          h(this.num(x.a.current_temperature)) +
          "<small>" +
          u +
          "</small></strong>"
        : "<strong>—</strong>";
    const name =
      '<ha-icon icon="' +
      icon +
      '" aria-hidden="true"></ha-icon><span>' +
      h(label) +
      "</span>";
    const nameBox =
      x.online && z.controlAllowed
        ? this.action("detail:" + id, name, "desk-climate-name")
        : '<span class="desk-climate-name">' + name + "</span>";
    const step = (dir, word, btn) =>
      this.action(
        "set:" + dir + ":" + id,
        btn,
        "desk-climate-step",
        p ||
          (dir === "up"
            ? x.a.temperature >= x.a.max_temp
            : x.a.temperature <= x.a.min_temp),
      ).replace(
        "<button ",
        '<button aria-label="' + word + " for " + h(label) + '" ',
      );
    let set =
      '<span class="desk-climate-blank">' +
      (x.online && x.s === "off" ? "System off" : "—") +
      "</span>";
    if (x.adjustable && z.controlAllowed)
      set =
        '<div class="desk-climate-stepper">' +
        step("down", "Lower setpoint", "−") +
        "<strong>" +
        h(this.num(x.a.temperature)) +
        "°</strong>" +
        step("up", "Raise setpoint", "+") +
        "</div>";
    if (x.range && z.controlAllowed)
      set = this.action(
        "detail:" + id,
        finite(x.a.target_temp_low) && finite(x.a.target_temp_high)
          ? h(this.num(x.a.target_temp_low)) +
              "°–" +
              h(this.num(x.a.target_temp_high)) +
              "°"
          : "Adjust range",
        "desk-climate-range",
        p,
      );
    const mode =
      x.online && x.modes.length && z.controlAllowed
        ? '<select aria-label="Mode for ' +
          h(label) +
          '" data-zone-mode="' +
          h(id) +
          '"' +
          (p ? " disabled" : "") +
          ">" +
          x.modes
            .map(
              (m) =>
                '<option value="' +
                m +
                '"' +
                (m === x.s ? " selected" : "") +
                ">" +
                h(modeNames[m]) +
                "</option>",
            )
            .join("") +
          "</select>"
        : '<span class="desk-climate-blank">—</span>';
    return (
      '<section class="desk-climate-zone' +
      (!x.online ? " is-offline" : "") +
      '" aria-label="' +
      h(label) +
      '">' +
      '<div class="desk-climate-zone-top">' +
      nameBox +
      badge +
      "</div>" +
      '<div class="desk-climate-reading">' +
      measured +
      "<span>Current</span></div>" +
      '<div class="desk-climate-controls"><div><span class="desk-climate-label">Setpoint</span>' +
      set +
      "</div>" +
      '<div><span class="desk-climate-label">Mode</span>' +
      mode +
      "</div></div>" +
      '<small class="desk-climate-feedback" role="status">' +
      h(p ? "Updating…" : this.feedback.get(id) || "") +
      "</small></section>"
    );
  }
  render() {
    const title = this.cfg.title || "Climate";
    return renderCardShell(
      {
        className: "card desk-climate",
        label: title,
        header: this.cardHeader({ title, kind: "eyebrow" }),
      },
      '<div class="desk-climate-grid">' +
        this.resolvedZones()
          .map((z) => this.tile(z))
          .join("") +
        "</div>",
    );
  }
  activate(key) {
    const [kind, arg, id] = key.split(":");
    if (
      kind === "detail" &&
      this.resolvedZones().some((z) => z.entity === arg && z.controlAllowed) &&
      this.zone(arg).online
    )
      this.moreInfo(arg);
    if (kind === "set") this.command(id, "temperature", arg);
  }
  async command(id, kind, target) {
    if (
      !this.resolvedZones().some((z) => z.entity === id && z.controlAllowed) ||
      this.pending.has(id)
    )
      return;
    const x = this.zone(id);
    if (!x.online || !this.hass?.callService) return;
    let value, service, data;
    if (kind === "mode") {
      if (!x.modes.includes(target) || target === x.s) return;
      value = target;
      service = "set_hvac_mode";
      data = { hvac_mode: value };
    } else {
      if (!x.adjustable || !["up", "down"].includes(target)) return;
      const direct = x.a.temperature + x.step * (target === "up" ? 1 : -1);
      value = Number(
        Math.min(x.a.max_temp, Math.max(x.a.min_temp, direct)).toFixed(2),
      );
      if (value === x.a.temperature) return;
      service = "set_temperature";
      data = { temperature: value };
    }
    const marker: {
      kind: string;
      value: string | number;
      timer?: ReturnType<typeof setTimeout>;
    } = { kind, value };
    const stop = (message) => {
      if (this.pending.get(id) !== marker) return;
      clearTimeout(marker.timer);
      this.pending.delete(id);
      this.feedback.set(id, message);
      this.update();
    };
    marker.timer = setTimeout(() => stop("Change not confirmed"), sleepMs);
    this.pending.set(id, marker);
    this.feedback.delete(id);
    this.update();
    try {
      await this.hass.callService("climate", service, data, { entity_id: id });
    } catch {
      stop("Could not update");
    }
  }
}
const tag = "harborline-climate";
if (!customElements.get(tag)) customElements.define(tag, HarborlineClimate);
window.customCards ??= [];
if (!window.customCards.some((c) => c.type === tag))
  window.customCards.push({
    type: tag,
    name: "Harborline Climate",
    description: "One panel for current temperatures, setpoints, and modes.",
    preview: false,
  });
