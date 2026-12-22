import { isEntityId } from "../entity-id.mjs";
import type { HomeAssistant } from "../types.js";
import { ChildCardHost, nativeLeafCardTypes } from "./child-card-host.mjs";
import {
  createCardShell,
  makeCardHeader,
  sharedStylesheet,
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
  readonly #surface = createCardShell({ className: "embedded-card" });
  readonly #header = document.createElement("div");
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
  #hass?: HomeAssistant;
  #activate?: () => void;
  #generation = 0;

  constructor() {
    super();
    this.#header.hidden = true;
    this.#content.className = "embedded-card-content";
    this.#message.className = "micro";
    this.#message.setAttribute("role", "status");
    this.#message.hidden = true;
    this.#surface.append(this.#header, this.#content, this.#message);
    this.#surface.addEventListener("click", (event) => {
      const path = event.composedPath();
      if (
        path.includes(this.#content) ||
        path.some((node) => node instanceof HTMLButtonElement)
      )
        return;
      this.#activate?.();
    });
    const root = this.attachShadow({ mode: "open" });
    styles(root);
    root.append(sharedStylesheet(), this.#surface);
  }

  setConfig(config: Config): void {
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
    this.#surface.toggleAttribute(
      "data-embedded-action",
      Boolean(this.#activate),
    );
    this.#header.replaceChildren();
    if (title) {
      this.#header.append(
        makeCardHeader({
          title,
          icon: cleanText(config.icon),
          tone: "compact",
          showChevron: config.show_chevron !== false,
          detailPopup: action === "more-info",
          onDetails: this.#activate,
        }),
      );
    }
    this.#surface.dataset.contentInset =
      config.content_inset === "full-bleed" ? "full-bleed" : "padded";
    if (details) {
      const description = document.createElement("p");
      description.className = "micro";
      description.textContent = details;
      this.#header.append(description);
    }
    this.#header.hidden = !title && !details;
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
    this.#host.hass = hass;
  }

  connectedCallback(): void {
    void this.#mount();
  }

  disconnectedCallback(): void {
    this.#generation++;
    this.#host.clear();
  }

  getCardSize(): number {
    return Math.max(
      1,
      this.#host.getCardSize() + (this.#header.hidden ? 0 : 1),
    );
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

  static getConfigElement() {
    return normalizedEditor(
      form(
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
        ],
        {
          card: "Nested card configuration",
          unavailable_text: "Unavailable message",
          details_entity: "Details entity (optional)",
        },
        {
          card: "Paste the configuration for one supported native or installed custom card.",
        },
      ),
      [],
    );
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
