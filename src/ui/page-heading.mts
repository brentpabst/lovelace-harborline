import { ChildCardHost } from "./child-card-host.mjs";
import type { HomeAssistant } from "../types.js";

const css = new URL("../styles/card-shell.css", import.meta.url);
const slotTypes = {
  status: ["tile", "custom:mushroom-entity-card"],
  actions: ["button"],
} as const;
const names = ["status", "actions"] as const;
type SlotName = (typeof names)[number];
type Slot = {
  slot: HTMLElement;
  target: HTMLElement;
  message: HTMLElement;
  host: ChildCardHost;
  config: unknown;
  fallback: unknown;
  label: string;
};
const unavailableLabels = {
  status: "Status unavailable",
  actions: "Action unavailable",
};
type HeadingConfig = {
  title?: string;
  subtitle?: string;
  slots?: Partial<Record<SlotName, unknown>>;
  fallbacks?: Partial<Record<SlotName, { card?: unknown; label?: string }>>;
};

export function sharedStylesheet(): HTMLLinkElement {
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = css.href;
  return link;
}

function makeSlot(name: SlotName): Slot {
  const slot = document.createElement("div");
  slot.className = "page-heading-slot";
  slot.dataset.headingSlot = name;
  slot.hidden = true;
  const target = document.createElement("div");
  const message = document.createElement("p");
  message.className = "page-heading-slot-message";
  message.hidden = true;
  slot.append(target, message);
  return {
    slot,
    target,
    message,
    host: new ChildCardHost(target, slotTypes[name]),
    config: undefined,
    fallback: undefined,
    label: unavailableLabels[name],
  };
}

function ownConfig(config: unknown): unknown {
  try {
    return structuredClone(config);
  } catch {
    return undefined;
  }
}

class HarborlinePageHeading extends HTMLElement {
  static getConfigForm() {
    return { schema: [{ name: "title", selector: { text: {} } }] };
  }

  static getStubConfig() {
    return { title: "Dashboard" };
  }

  readonly #heading = document.createElement("h1");
  readonly #subtitle = document.createElement("p");
  readonly #slots = {
    status: makeSlot("status"),
    actions: makeSlot("actions"),
  };
  #generation = 0;

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: "open" });
    const header = document.createElement("header");
    header.className = "harborline-page-heading";
    header.dataset.harborlinePageHeading = "";
    const text = document.createElement("div");
    text.className = "page-heading-text";
    this.#subtitle.className = "page-heading-subtitle";
    this.#subtitle.hidden = true;
    text.append(this.#heading, this.#subtitle);
    header.append(text, this.#slots.status.slot, this.#slots.actions.slot);
    shadow.append(sharedStylesheet(), header);
  }

  setConfig(config: HeadingConfig): void {
    this.#heading.textContent =
      typeof config.title === "string" && config.title.trim()
        ? config.title
        : "Dashboard";
    const subtitle =
      typeof config.subtitle === "string" ? config.subtitle.trim() : "";
    this.#subtitle.textContent = subtitle;
    this.#subtitle.hidden = !subtitle;
    for (const name of names) {
      const slot = this.#slots[name];
      slot.config = ownConfig(config.slots?.[name]);
      // A non-cloneable configured value is invalid, not equivalent to no slot.
      if (slot.config == null && config.slots?.[name] != null)
        slot.config = false;
      const fallback = config.fallbacks?.[name];
      const card = ownConfig(fallback?.card);
      const nativeType = slotTypes[name][0];
      slot.fallback =
        card &&
        typeof card === "object" &&
        "type" in card &&
        card.type === nativeType
          ? card
          : undefined;
      slot.label =
        (typeof fallback?.label === "string" && fallback.label.trim()) ||
        unavailableLabels[name];
    }
    if (this.isConnected) this.#mountSlots();
  }

  set hass(hass: HomeAssistant) {
    for (const name of names) this.#slots[name].host.hass = hass;
  }

  connectedCallback(): void {
    this.#mountSlots();
  }

  disconnectedCallback(): void {
    this.#generation++;
    for (const name of names) {
      const { slot, host } = this.#slots[name];
      host.clear();
      slot.hidden = true;
    }
  }

  #mountSlots(): void {
    const generation = ++this.#generation;
    for (const name of names) {
      void this.#mountSlot(this.#slots[name], generation);
    }
  }

  async #mountSlot(entry: Slot, generation: number): Promise<void> {
    const { slot, target, message, host, config, fallback, label } = entry;
    slot.hidden = true;
    target.hidden = false;
    message.hidden = true;
    const current = () => generation === this.#generation && this.isConnected;
    let result = await host.setConfig(config);
    if (!current() || result === "empty" || result === "superseded") return;
    if (result === "unavailable" && fallback) {
      result = await host.setConfig(fallback);
      if (!current() || result === "superseded") return;
    }
    if (result !== "mounted") {
      target.hidden = true;
      message.textContent = label;
      message.hidden = false;
    }
    slot.hidden = false;
  }

  getCardSize(): number {
    return 1;
  }

  getGridOptions() {
    return { columns: 12, rows: "auto" };
  }
}

if (!customElements.get("harborline-page-heading")) {
  customElements.define("harborline-page-heading", HarborlinePageHeading);
}

window.customCards ??= [];
if (
  !window.customCards.some(({ type }) => type === "harborline-page-heading")
) {
  window.customCards.push({
    type: "harborline-page-heading",
    name: "Harborline Page Heading",
    description: "A reusable heading with optional YAML-configured controls.",
  });
}
