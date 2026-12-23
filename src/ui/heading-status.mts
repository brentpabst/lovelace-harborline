import { isEntityId } from "../entity-id.mjs";
import type { HomeAssistant } from "../types.js";

export type HeadingStatusItem = {
  entity: string;
  label?: string;
  presentation?: "binary" | "value";
  icon?: string;
  on_label?: string;
  off_label?: string;
  precision?: number;
  suffix?: string;
  color_state?: boolean;
};

const text = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";
const precision = (value: unknown) =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= 0 &&
  value <= 6
    ? value
    : undefined;
const numericState = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

/** This read-only presentation has no inferred entity bindings or commands. */
export function statusItems(input: unknown): HeadingStatusItem[] {
  if (!Array.isArray(input)) return [];
  return input.flatMap((raw) => {
    if (!raw || typeof raw !== "object" || !isEntityId(raw.entity)) return [];
    return [
      {
        entity: raw.entity,
        label: text(raw.label),
        presentation:
          raw.presentation === "binary"
            ? ("binary" as const)
            : ("value" as const),
        icon: text(raw.icon),
        on_label: text(raw.on_label),
        off_label: text(raw.off_label),
        precision: precision(raw.precision),
        suffix: text(raw.suffix),
        color_state: raw.color_state === true,
      },
    ];
  });
}

export function headingStatus(item: HeadingStatusItem, hass?: HomeAssistant) {
  const state = hass?.states[item.entity];
  const label = text(item.label);
  const value = text(state?.state);
  const unavailable = !value || value === "unavailable" || value === "unknown";
  const binary = item.presentation === "binary";
  const prefix = label ? label + " " : "";
  const descriptor = binary ? "" : text(item.suffix);
  if (unavailable || (binary && value !== "on" && value !== "off")) {
    const unavailableLabel = label || descriptor;
    return {
      text: (unavailableLabel ? unavailableLabel + " " : "") + "unavailable",
      tone: "unknown",
      binary,
    };
  }
  if (binary)
    return {
      text:
        prefix +
        (value === "on"
          ? text(item.on_label) || "on"
          : text(item.off_label) || "off"),
      tone: value === "on" ? "on" : "off",
      binary,
    };
  const unit = text(state?.attributes?.unit_of_measurement);
  const places = precision(item.precision);
  let display = value;
  if (places !== undefined) {
    const raw =
      unit && value.endsWith(unit)
        ? value.slice(0, -unit.length).trim()
        : value;
    const numeric = Number(raw);
    if (numericState.test(raw) && Number.isFinite(numeric))
      display = numeric.toFixed(places);
  }
  const unitSuffix =
    unit && !display.endsWith(unit) ? (unit === "%" ? "" : " ") + unit : "";
  return {
    text: prefix + display + unitSuffix + (descriptor ? " " + descriptor : ""),
    tone: "value",
    binary,
  };
}

export class HeadingStatusContent {
  readonly element = document.createElement("div");
  #items: HeadingStatusItem[] = [];
  #hass?: HomeAssistant;
  readonly #rows: { row: HTMLElement; caption: HTMLElement }[] = [];
  constructor() {
    this.element.className = "page-heading-status-items";
    this.element.hidden = true;
    this.element.setAttribute("role", "group");
    this.element.setAttribute("aria-label", "Status");
  }
  configure(config: unknown): void {
    this.#items = statusItems(config);
    this.#rows.length = 0;
    this.element.replaceChildren();
    for (const item of this.#items) {
      const row = document.createElement("span");
      row.className = "page-heading-status-item";
      row.toggleAttribute(
        "data-color-state",
        item.presentation === "binary" && item.color_state === true,
      );
      if (item.presentation === "binary") {
        const dot = document.createElement("span");
        dot.className = "page-heading-status-dot";
        dot.setAttribute("aria-hidden", "true");
        row.append(dot);
      }
      if (item.icon) {
        const icon = document.createElement("ha-icon");
        icon.setAttribute("icon", item.icon);
        icon.setAttribute("aria-hidden", "true");
        row.append(icon);
      }
      const caption = document.createElement("span");
      row.append(caption);
      this.element.append(row);
      this.#rows.push({ row, caption });
    }
    this.element.hidden = !this.#items.length;
    this.#render();
  }
  set hass(hass: HomeAssistant) {
    this.#hass = hass;
    this.#render();
  }
  #render(): void {
    this.#items.forEach((item, index) => {
      const { text, tone } = headingStatus(item, this.#hass);
      const { row, caption } = this.#rows[index];
      row.dataset.tone = tone;
      if (caption.textContent !== text) caption.textContent = text;
    });
  }
}
