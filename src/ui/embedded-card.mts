import { ConfiguredDrawer, drawerFields } from "./configurable-drawer.mjs";
import { isEntityId } from "../entity-id.mjs";
import type { HomeAssistant } from "../types.js";
import { ChildCardHost, nativeLeafCardTypes } from "./child-card-host.mjs";
import {
  cardContent,
  createCardShell,
  makeCardHeader,
  mountCardShell,
  registerCardShellInteraction,
  styles,
} from "./chrome.mjs";
import {
  choice,
  entity,
  field,
  flag,
  form,
  normalizedEditor,
  section,
  text,
} from "./editor-schema.mjs";

const tag = "harborline-card";

type Config = {
  drawer?: unknown;
  title?: string;
  details?: string;
  details_entity?: string;
  tap_action?: {
    action?: "none" | "more-info" | "navigate";
    entity?: string;
    navigation_path?: string;
  };
  show_chevron?: boolean;
  icon?: string;
  content_inset?: "padded" | "full-bleed";
  card?: unknown;
  unavailable_text?: string;
};

const cleanText = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";

export class HarborlineCard extends HTMLElement {
  readonly #surface = createCardShell({
    className: "embedded-card",
    headerDensity: "roomy",
  });
  readonly #slot = cardContent();
  readonly #description = document.createElement("p");
  readonly #content = document.createElement("div");
  readonly #message = document.createElement("p");
  readonly #host = new ChildCardHost(
    this.#content,
    nativeLeafCardTypes,
    globalThis,
    {
      allowInstalledCustom: true,
      onUnavailable: () => this.#showUnavailable(),
    },
  );
  #childConfig: unknown;
  readonly #detailsDrawer: ConfiguredDrawer;
  readonly #drawerTrigger = document.createElement("div");
  #hass?: HomeAssistant;
  #activate?: () => void;
  #generation = 0;
  #hasHeader = false;

  constructor() {
    super();
    this.#content.className = "embedded-card-content";
    this.#content.dataset.harborlineStopSurface = "";
    this.#description.className = "micro embedded-card-description";
    this.#description.hidden = true;
    this.#message.className = "micro";
    this.#message.setAttribute("role", "status");
    this.#message.hidden = true;
    this.#drawerTrigger.hidden = true;
    this.#drawerTrigger.dataset.harborlineStopSurface = "";
    this.#slot.append(
      this.#description,
      this.#drawerTrigger,
      this.#content,
      this.#message,
    );
    mountCardShell(this.#surface, { content: this.#slot });
    const root = this.attachShadow({ mode: "open" });
    styles(root);
    root.append(this.#surface);
    registerCardShellInteraction(root);
    this.#detailsDrawer = new ConfiguredDrawer(this);
  }

  setConfig(config: Config): void {
    this.#detailsDrawer.setConfig(config.drawer, this.#drawerTrigger);
    this.#drawerTrigger.hidden = !this.#drawerTrigger.childElementCount;
    const title = cleanText(config.title);
    const details = cleanText(config.details);
    const detailsEntity = config.tap_action?.entity ?? config.details_entity;
    const action =
      config.tap_action?.action ?? (detailsEntity ? "more-info" : "none");
    const navigationPath = cleanText(config.tap_action?.navigation_path);
    this.#activate = undefined;
    if (title && action === "more-info" && isEntityId(detailsEntity)) {
      this.#activate = () => {
        if (!this.#hass?.states[detailsEntity]) return;
        this.dispatchEvent(
          new CustomEvent("hass-more-info", {
            detail: { entityId: detailsEntity },
            bubbles: true,
            composed: true,
          }),
        );
      };
    } else if (
      title &&
      action === "navigate" &&
      (navigationPath.startsWith("#") ||
        (navigationPath.startsWith("/") &&
          !navigationPath.startsWith("//") &&
          !navigationPath.includes("\\"))) &&
      new URL(navigationPath, location.href).origin === location.origin
    ) {
      this.#activate = () => {
        history.pushState(null, "", navigationPath);
        window.dispatchEvent(
          new CustomEvent("location-changed", {
            detail: { replace: false },
          }),
        );
      };
    }
    const header = makeCardHeader({
      title,
      icon: cleanText(config.icon),
      showChevron: config.show_chevron !== false,
      detailPopup: action === "more-info",
      onDetails: this.#activate,
    });
    this.#description.textContent = details;
    this.#description.hidden = !details;
    this.#hasHeader = Boolean(header || details);
    if (title) this.#surface.setAttribute("aria-label", title);
    else this.#surface.removeAttribute("aria-label");
    mountCardShell(this.#surface, {
      header,
      content: this.#slot,
      activation: this.#activate ? "card" : "button",
      inset: config.content_inset === "full-bleed" ? "full-bleed" : "inset",
    });
    this.#message.textContent =
      cleanText(config.unavailable_text) || "Embedded card unavailable";
    try {
      this.#childConfig = structuredClone(config.card);
    } catch {
      this.#childConfig = false;
    }
    if (this.isConnected) void this.#mount();
  }

  set hass(hass: HomeAssistant) {
    this.#hass = hass;
    this.#detailsDrawer.hass = hass;
    this.#host.hass = hass;
  }

  connectedCallback(): void {
    this.#detailsDrawer.connect();
    void this.#mount();
  }

  disconnectedCallback(): void {
    this.#detailsDrawer.disconnect();
    this.#generation++;
    this.#host.clear();
  }

  getCardSize(): number {
    return Math.max(1, this.#host.getCardSize() + (this.#hasHeader ? 1 : 0));
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6 };
  }

  #showUnavailable(): void {
    this.#content.hidden = true;
    this.#message.hidden = false;
  }

  async #mount(): Promise<void> {
    const generation = ++this.#generation;
    this.#content.hidden = true;
    this.#message.hidden = true;
    const result = await this.#host.setConfig(this.#childConfig);
    if (generation !== this.#generation) return;
    this.#content.hidden = result !== "mounted";
    if (result === "unavailable") this.#showUnavailable();
  }

  static getConfigForm() {
    return form(
      [
        text("title"),
        text("details"),
        field("icon", { icon: {} }),
        entity("details_entity"),
        flag("show_chevron", true),
        section("tap_action", "Card action", [
          choice("action", [
            { value: "none", label: "None" },
            { value: "more-info", label: "Entity details" },
            { value: "navigate", label: "Internal navigation" },
          ]),
          entity("entity"),
          text("navigation_path"),
        ]),
        choice("content_inset", [
          { value: "padded", label: "Padded" },
          { value: "full-bleed", label: "Full bleed" },
        ]),
        field("card", { object: {} }),
        text("unavailable_text"),
        drawerFields(),
      ],
      {
        card: "Nested card configuration",
        unavailable_text: "Unavailable message",
        details_entity: "Details entity (optional)",
      },
      {
        card: "Paste the configuration for one supported native or installed custom card.",
      },
    );
  }

  static getConfigElement() {
    return normalizedEditor(this.getConfigForm(), []);
  }

  static getStubConfig() {
    return { title: "Harborline card" };
  }
}

if (!customElements.get(tag)) customElements.define(tag, HarborlineCard);
window.customCards ??= [];
if (!window.customCards.some((card) => card.type === tag)) {
  window.customCards.push({
    type: tag,
    name: "Harborline Card",
    description:
      "Shared Harborline styling around one optional dashboard card.",
    preview: true,
  });
}
