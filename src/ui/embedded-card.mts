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
  variant?: "standard" | "accent" | "pill";
  whole_card_action?: boolean;
  title?: string;
  details?: string;
  details_entity?: string;
  tap_action?: {
    action?: "none" | "more-info" | "navigate" | "assist";
    pipeline_id?: string;
    start_listening?: boolean;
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
  readonly #headline = document.createElement("h2");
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
    this.#headline.className = "embedded-card-headline";
    this.#headline.hidden = true;
    this.#description.className = "micro embedded-card-description";
    this.#description.hidden = true;
    this.#message.className = "micro";
    this.#message.setAttribute("role", "status");
    this.#message.hidden = true;
    this.#drawerTrigger.hidden = true;
    this.#drawerTrigger.className = "embedded-card-drawer";
    this.#drawerTrigger.dataset.harborlineStopSurface = "";
    this.#slot.append(
      this.#headline,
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
    const variant =
      config.variant === "accent" || config.variant === "pill"
        ? config.variant
        : "standard";
    this.#surface.dataset.harborlineSurface =
      variant === "accent" ? "hero" : variant;
    this.#surface.dataset.harborlineHeaderDensity =
      variant === "standard" ? "roomy" : "compact";
    this.#surface.toggleAttribute(
      "data-harborline-accent-card",
      variant === "accent",
    );
    const title = cleanText(config.title);
    const details = cleanText(config.details);
    const detailsEntity = config.tap_action?.entity ?? config.details_entity;
    const action =
      config.tap_action?.action ?? (detailsEntity ? "more-info" : "none");
    const drawerRequested =
      config.whole_card_action === true && Boolean(title) && action === "none";
    this.#detailsDrawer.setConfig(
      config.drawer,
      this.#drawerTrigger,
      !drawerRequested,
    );
    this.#drawerTrigger.hidden = !this.#drawerTrigger.childElementCount;
    const drawerLabel = drawerRequested
      ? this.#detailsDrawer.triggerLabel
      : undefined;
    this.#content.toggleAttribute("data-harborline-stop-surface", !drawerLabel);
    const navigationPath = cleanText(config.tap_action?.navigation_path);
    this.#activate = undefined;
    if (drawerLabel) {
      this.#activate = () => {
        this.#surface
          .querySelector<HTMLButtonElement>("button[data-harborline-action]")
          ?.focus({ preventScroll: true });
        this.#detailsDrawer.open();
      };
    } else if (title && action === "more-info" && isEntityId(detailsEntity)) {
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
    } else if (title && action === "assist") {
      const tapAction = {
        action: "assist",
        pipeline_id: cleanText(config.tap_action?.pipeline_id) || "preferred",
        start_listening: config.tap_action?.start_listening === true,
      };
      this.#activate = () =>
        this.dispatchEvent(
          new CustomEvent("hass-action", {
            bubbles: true,
            composed: true,
            detail: { action: "tap", config: { tap_action: tapAction } },
          }),
        );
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
      title: variant === "accent" ? details : title,
      subtitle: variant === "pill" ? details : undefined,
      kind: variant === "accent" ? "eyebrow" : "section",
      icon: cleanText(config.icon),
      showChevron: config.show_chevron !== false,
      detailPopup:
        Boolean(drawerLabel) || action === "more-info" || action === "assist",
      detailsLabel:
        drawerLabel || (action === "assist" ? "Open " + title : undefined),
      onDetails: this.#activate,
    });
    if (variant === "accent" && header && !this.#drawerTrigger.hidden)
      header.append(this.#drawerTrigger);
    else this.#slot.insertBefore(this.#drawerTrigger, this.#content);
    this.#headline.textContent = title;
    this.#headline.hidden = variant !== "accent" || !title;
    this.#description.textContent = details;
    this.#description.hidden = !details || variant !== "standard";
    this.#hasHeader = Boolean(header || details || !this.#headline.hidden);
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
    return {
      columns: this.#surface.dataset.harborlineSurface === "pill" ? 6 : 12,
      min_columns: 6,
    };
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
        choice("variant", [
          { value: "standard", label: "Standard" },
          { value: "accent", label: "Accent" },
          { value: "pill", label: "Pill" },
        ]),
        text("title"),
        text("details"),
        field("icon", { icon: {} }),
        entity("details_entity"),
        flag("show_chevron", true),
        flag("whole_card_action", false),
        section("tap_action", "Card action", [
          choice("action", [
            { value: "none", label: "None" },
            { value: "more-info", label: "Entity details" },
            { value: "navigate", label: "Internal navigation" },
            { value: "assist", label: "Home Assistant Assist" },
          ]),
          entity("entity"),
          text("navigation_path"),
          field("pipeline_id", {
            assist_pipeline: { include_last_used: true },
          }),
          flag("start_listening", false),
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
        whole_card_action:
          "Open the configured drawer from the card and its header instead of a separate trigger when no other card action is selected.",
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
