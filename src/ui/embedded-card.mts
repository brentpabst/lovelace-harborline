import { ConfiguredDrawer, drawerFields } from "./configurable-drawer.mjs";
import {
  compactWidthField,
  isCompactWidth,
} from "./responsive-presentation.mjs";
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
  pill_entity?: string;
  compact_max_width?: number;
  wide_card?: unknown;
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
  readonly #wide = document.createElement("div");
  readonly #wideHost = new ChildCardHost(
    this.#wide,
    nativeLeafCardTypes,
    globalThis,
    {
      allowInstalledCustom: true,
      allowHarborlineLeaf: true,
      onUnavailable: () => this.#fallbackWide(),
    },
  );
  #wideConfig: unknown;
  #widthObserver?: ResizeObserver;
  #wideActive = false;
  #wideGeneration = 0;
  #config?: Config;
  #pillHeader: HTMLElement | null = null;
  #pillSnapshot = "";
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
    this.#wide.className = "embedded-card-wide";
    this.#wide.hidden = true;
    this.#wide.dataset.harborlineStopSurface = "";
    root.append(this.#surface, this.#wide);
    registerCardShellInteraction(root);
    this.#detailsDrawer = new ConfiguredDrawer(this);
  }

  setConfig(config: Config): void {
    this.#config = config;
    this.#wideGeneration++;
    this.#wideActive = false;
    this.#wideHost.clear();
    this.#surface.hidden = false;
    this.#wide.hidden = true;
    this.#pillSnapshot = "";
    this.#wideConfig = undefined;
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
    if (variant === "pill" && config.wide_card != null) {
      try {
        this.#wideConfig = structuredClone(config.wide_card);
      } catch {
        this.#wideConfig = false;
      }
    }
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
      subtitle:
        variant === "pill"
          ? details || (config.pill_entity ? "Unavailable" : "")
          : undefined,
      kind: variant === "accent" ? "eyebrow" : "section",
      icon:
        cleanText(config.icon) ||
        (variant === "pill" && config.pill_entity
          ? "mdi:information-outline"
          : ""),
      showChevron: config.show_chevron !== false,
      detailPopup:
        Boolean(drawerLabel) || action === "more-info" || action === "assist",
      detailsLabel:
        drawerLabel || (action === "assist" ? "Open " + title : undefined),
      onDetails: this.#activate,
    });
    this.#pillHeader = variant === "pill" ? header : null;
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
    this.#updatePill();
    if (this.isConnected) {
      void this.#mount();
      this.#syncWidth(this.getBoundingClientRect().width);
    }
  }

  set hass(hass: HomeAssistant) {
    this.#hass = hass;
    this.#detailsDrawer.hass = hass;
    this.#host.hass = hass;
    this.#wideHost.hass = hass;
    this.#updatePill();
  }

  connectedCallback(): void {
    this.#detailsDrawer.connect();
    if (typeof ResizeObserver === "function") {
      this.#widthObserver = new ResizeObserver(([entry]) =>
        this.#syncWidth(entry?.contentRect.width ?? 0),
      );
      this.#widthObserver.observe(this);
    }
    void this.#mount();
    this.#syncWidth(this.getBoundingClientRect().width);
  }

  disconnectedCallback(): void {
    this.#detailsDrawer.disconnect();
    this.#generation++;
    this.#wideGeneration++;
    this.#widthObserver?.disconnect();
    this.#widthObserver = undefined;
    this.#wideActive = false;
    this.#wideHost.clear();
    this.#surface.hidden = false;
    this.#wide.hidden = true;
    this.#host.clear();
  }

  getCardSize(): number {
    if (this.#wideActive && !this.#wide.hidden)
      return Math.max(1, this.#wideHost.getCardSize());
    return Math.max(1, this.#host.getCardSize() + (this.#hasHeader ? 1 : 0));
  }

  getGridOptions() {
    return {
      columns: this.#surface.dataset.harborlineSurface === "pill" ? 6 : 12,
      min_columns: 6,
    };
  }

  #updatePill(): void {
    if (!this.#pillHeader || !this.#config?.pill_entity) return;
    const state = this.#hass?.states[this.#config.pill_entity];
    const available =
      state && state.state !== "unknown" && state.state !== "unavailable";
    const attrs = available ? state.attributes : {};
    const title = cleanText(attrs.title) || cleanText(this.#config.title);
    const subtitle = available ? cleanText(state.state) : "Unavailable";
    const icon =
      cleanText(attrs.icon) ||
      cleanText(this.#config.icon) ||
      "mdi:information-outline";
    const tone = ["success", "warning", "danger", "neutral"].includes(
      attrs.tone,
    )
      ? attrs.tone
      : "neutral";
    const compactSubtitle = cleanText(attrs.compact_subtitle);
    const badge = cleanText(attrs.badge);
    const logos = Array.isArray(attrs.logos)
      ? attrs.logos.slice(0, 2).flatMap((item: unknown) => {
          if (!item || typeof item !== "object") return [];
          const { url, alt, label } = item as Record<string, unknown>;
          if (
            typeof url !== "string" ||
            typeof alt !== "string" ||
            !alt.trim() ||
            !/^(https:\/\/|\/(?!\/))/.test(url) ||
            url.includes("\\")
          )
            return [];
          return [{ url, alt, label: cleanText(label) }];
        })
      : [];
    const snapshot = JSON.stringify([
      title,
      subtitle,
      compactSubtitle,
      icon,
      tone,
      badge,
      logos,
    ]);
    if (snapshot === this.#pillSnapshot) return;
    this.#pillSnapshot = snapshot;
    const titleNode = this.#pillHeader.querySelector(".card-header__title");
    const titleTarget = titleNode?.querySelector("button") ?? titleNode;
    // Explicit labels may identify any pair separator and supersede logo array order.
    // Older helpers use ordered logos alongside a conventional paired title.
    const explicit = logos.length === 2 && logos.every((logo) => logo.label);
    const ordered = explicit
      ? [...logos].sort(
          (left, right) =>
            title.indexOf(left.label) - title.indexOf(right.label),
        )
      : logos;
    let pair: string[] | null = title.match(
      /^(.+?)(\s+(?:vs\.?|@|·|\/|–|—)\s+)(.+)$/i,
    );
    if (explicit && ordered[0]!.label !== ordered[1]!.label) {
      const first = ordered[0]!.label;
      const last = ordered[1]!.label;
      if (
        title.startsWith(first) &&
        title.endsWith(last) &&
        title.length > first.length + last.length
      ) {
        pair = [
          title,
          first,
          title.slice(first.length, title.length - last.length),
          last,
        ];
      }
    }
    const paired =
      ordered.length === 2 &&
      pair &&
      (!ordered[0]!.label || ordered[0]!.label === pair[1]) &&
      (!ordered[1]!.label || ordered[1]!.label === pair[3]);
    this.#pillHeader.toggleAttribute("data-pill-paired", Boolean(paired));
    const makeLogo = (logo: (typeof logos)[number]) => {
      const img = document.createElement("img");
      img.className = "embedded-pill-logo";
      img.src = logo.url;
      img.alt = logo.alt;
      img.referrerPolicy = "no-referrer";
      img.addEventListener("error", () => img.remove(), { once: true });
      return img;
    };
    if (titleTarget) {
      titleTarget.textContent = "";
      if (paired && pair) {
        for (const [index, label] of [pair[1]!, pair[3]!].entries()) {
          if (index) titleTarget.append(document.createTextNode(pair[2]!));
          const group = document.createElement("span");
          group.className = "embedded-pill-logo-group";
          group.append(
            makeLogo(ordered[index]!),
            document.createTextNode(label),
          );
          titleTarget.append(group);
        }
      } else {
        titleTarget.textContent = title;
        // Conflicting explicit labels must not attach an image to a different label.
        for (const logo of logos.filter(
          (item) => !item.label || item.label === title,
        ))
          titleTarget.append(makeLogo(logo));
      }
      titleTarget.setAttribute("title", title);
      if (titleTarget instanceof HTMLButtonElement)
        titleTarget.setAttribute("aria-label", title);
    }
    const sub = this.#pillHeader.querySelector(".card-header__subtitle");
    if (sub) {
      sub.textContent = compactSubtitle || subtitle;
      sub.setAttribute("title", [subtitle, badge].filter(Boolean).join(" · "));
      (sub as HTMLElement).dataset.pillTone = tone;
      if (badge) {
        const span = document.createElement("span");
        span.className = "embedded-pill-badge";
        span.textContent = " · " + badge;
        sub.append(span);
      }
    }
    this.#pillHeader
      .querySelector(".card-header__icon")
      ?.setAttribute("icon", icon);
    this.#pillHeader
      .querySelector("button[data-harborline-action]")
      ?.setAttribute(
        "aria-description",
        [subtitle, badge].filter(Boolean).join(" · "),
      );
    this.#surface.setAttribute(
      "aria-label",
      [title, subtitle, badge].filter(Boolean).join(" · "),
    );
  }

  #fallbackWide(): void {
    this.#wide.hidden = true;
    this.#surface.hidden = false;
  }

  #syncWidth(width: number): void {
    if (!width || this.#wideConfig == null) return;
    const wide = !isCompactWidth(width, this.#config);
    if (wide === this.#wideActive) return;
    this.#wideActive = wide;
    const generation = ++this.#wideGeneration;
    if (!wide) {
      this.#wideHost.clear();
      this.#fallbackWide();
      return;
    }
    void this.#wideHost.setConfig(this.#wideConfig).then((result) => {
      if (generation !== this.#wideGeneration || !this.isConnected) return;
      if (result === "mounted") {
        this.#surface.hidden = true;
        this.#wide.hidden = false;
      } else this.#fallbackWide();
    });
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

  static getConfigForm(config: { variant?: unknown } = {}) {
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
        ...(config.variant === "pill"
          ? [
              entity("pill_entity"),
              compactWidthField(),
              field("wide_card", { object: {} }),
            ]
          : []),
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
        pill_entity: "Pill content entity (optional)",
        wide_card: "Full presentation at wider card widths",
        compact_max_width: "Compact maximum width (px)",
      },
      {
        pill_entity:
          "Template/helper state supplies the subtitle; optional title, icon, tone, badge and logos attributes supply presentation.",
        wide_card:
          "Optional full native or supported installed card at wider allocated widths. The compact pill is the fallback.",
        card: "Paste the configuration for one supported native or installed custom card.",
        whole_card_action:
          "Open the configured drawer from the card and its header instead of a separate trigger when no other card action is selected.",
      },
    );
  }

  static getConfigElement() {
    return normalizedEditor((config) => this.getConfigForm(config), []);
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
