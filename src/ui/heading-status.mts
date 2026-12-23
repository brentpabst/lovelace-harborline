import { isEntityId } from "../entity-id.mjs";
import type { HomeAssistant } from "../types.js";

export type HeadingStatusItem = {
  entity: string;
  label?: string;
  presentation?: "binary" | "value";
  icon?: string;
  on_label?: string;
  off_label?: string;
};

const text = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";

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
  if (unavailable || (binary && value !== "on" && value !== "off"))
    return { text: prefix + "unavailable", tone: "unknown", binary };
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
  const suffix =
    unit && !value.endsWith(unit) ? (unit === "%" ? "" : " ") + unit : "";
  return { text: prefix + value + suffix, tone: "value", binary };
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
