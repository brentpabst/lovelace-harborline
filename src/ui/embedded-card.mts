import { resolveLocale, translate } from "../localization/locale.mjs";
import { ConfiguredDrawer, drawerFields } from "./configurable-drawer.mjs";
import {
  compactWidthField,
  isCompactWidth,
} from "./responsive-presentation.mjs";
import {
  CompactMediaPresentation,
  compactMediaKind,
  type CompactMedia,
} from "./responsive-media.mjs";
import { isEntityId } from "../entity-id.mjs";
import type { HomeAssistant } from "../types.js";
import {
  ChildCardHost,
  nativeContainerCardTypes,
  nativeLeafCardTypes,
} from "./child-card-host.mjs";
import { cardTone, NativeControlStyles } from "./native-control-styles.mjs";
import {
  WaterConditions,
  type WaterConditionsConfig,
} from "./water-conditions.mjs";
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
  number,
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
  native_controls?: boolean;
  tone?: "neutral" | "info" | "success" | "warning" | "danger";
  card?: unknown;
  water_conditions?: WaterConditionsConfig;
  compact_media?: CompactMedia;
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
  readonly #waterConditions = new WaterConditions();
  readonly #description = document.createElement("p");
  readonly #headline = document.createElement("h2");
  readonly #content = document.createElement("div");
  readonly #nativeStyles = new NativeControlStyles(this.#content);
  readonly #message = document.createElement("p");
  readonly #host = new ChildCardHost(
    this.#content,
    [...nativeLeafCardTypes, ...nativeContainerCardTypes],
    globalThis,
    {
      allowInstalledCustom: true,
      allowNativeContainers: true,
      onUnavailable: () => this.#showUnavailable(),
    },
  );
  readonly #wide = document.createElement("div");
  readonly #loading = document.createElement("div");
  #stylesReady = false;
  #styleDeadline?: ReturnType<typeof setTimeout>;
  #widePending = false;
  #wideDeadline?: ReturnType<typeof setTimeout>;
  #wideMounted = false;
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
  #widthFrame?: number;
  #wideActive = false;
  #wideGeneration = 0;
  #config?: Config;
  #pillHeader: HTMLElement | null = null;
  #pillSnapshot = "";
  #childConfig: unknown;
  readonly #compactMedia = new CompactMediaPresentation(() => {
    void this.#mount();
  });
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
      this.#waterConditions.element,
      this.#content,
      this.#message,
    );
    mountCardShell(this.#surface, { content: this.#slot });
    const root = this.attachShadow({ mode: "open" });
    // This small critical rule is available before the external theme sheet.
    // A neutral status placeholder prevents an unreadable accent card or a
    // compact pill from flashing while we await the intended presentation.
    const critical = document.createElement("style");
    critical.textContent = `
      :host { display: block; min-inline-size: 0; }
      ha-card.embedded-card[hidden], .embedded-card-wide[hidden],
      .embedded-card-loading[hidden] { display: none !important; }
      .embedded-card-loading {
        box-sizing: border-box;
        display: grid;
        place-items: center;
        min-block-size: 64px;
        padding: 12px;
        border-radius: var(--harborline-radius-card, var(--ha-card-border-radius, 12px));
        background: var(--ha-card-background, var(--card-background-color, transparent));
        color: var(--secondary-text-color, currentColor);
        border: 1px solid var(--divider-color, transparent);
      }
      .embedded-card-loading[data-roomy] { min-block-size: 192px; }
      :host([data-harborline-style-fallback]) ha-card.embedded-card {
        display: block;
        box-sizing: border-box;
        padding: 12px;
        color: var(--primary-text-color, currentColor);
        background: var(--ha-card-background, var(--card-background-color, transparent));
      }
    `;
    root.append(critical);
    const sheet = styles(root);
    sheet?.addEventListener("load", () => this.#finishStyle(true), {
      once: true,
    });
    sheet?.addEventListener("error", () => this.#finishStyle(false), {
      once: true,
    });
    this.#loading.className = "embedded-card-loading";
    this.#loading.setAttribute("role", "status");
    this.#loading.textContent = translate(
      resolveLocale(this.#hass),
      "generic.loading",
    );
    this.#surface.hidden = true;
    this.#wide.className = "embedded-card-wide";
    this.#wide.hidden = true;
    this.#wide.dataset.harborlineStopSurface = "";
    root.append(this.#surface, this.#wide, this.#loading);
    registerCardShellInteraction(root);
    this.#detailsDrawer = new ConfiguredDrawer(this);
  }

  setConfig(config: Config): void {
    this.#config = config;
    this.#nativeStyles.clear();
    this.#nativeStyles.enabled = config.native_controls === true;
    this.#wideGeneration++;
    clearTimeout(this.#wideDeadline);
    this.#wideActive = false;
    this.#wideHost.clear();
    this.#widePending = false;
    this.#wideMounted = false;
    this.#pillSnapshot = "";
    this.#wideConfig = undefined;
    const variant =
      config.variant === "accent" || config.variant === "pill"
        ? config.variant
        : "standard";
    this.#surface.dataset.harborlineTone = cardTone(config.tone);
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
    // The allocated width may not be known until after attachment. Do not
    // treat a hidden/zero-width host as a compact presentation.
    this.#widePending = this.#wideConfig != null;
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
          ? details ||
            (config.pill_entity
              ? translate(resolveLocale(this.#hass), "common.unavailable")
              : "")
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
        drawerLabel ||
        (action === "assist"
          ? translate(resolveLocale(this.#hass), "generic.openTitle", { title })
          : title
            ? translate(resolveLocale(this.#hass), "generic.openTitleDetails", {
                title,
              })
            : translate(resolveLocale(this.#hass), "generic.openDetails")),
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
      cleanText(config.unavailable_text) ||
      translate(resolveLocale(this.#hass), "generic.embeddedUnavailable");
    try {
      this.#childConfig = structuredClone(config.card);
    } catch {
      this.#childConfig = false;
    }
    this.#waterConditions.setConfig(
      variant === "pill" ? undefined : config.water_conditions,
    );
    this.#compactMedia.configure(this.#childConfig, config.compact_media);
    this.#updatePill();
    this.#renderPresentation();
    if (this.isConnected) {
      void this.#mount();
      this.#syncWidth(this.getBoundingClientRect().width);
    }
  }

  set hass(hass: HomeAssistant) {
    const locale = resolveLocale(hass);
    const changed = resolveLocale(this.#hass) !== locale;
    this.#hass = hass;
    this.#detailsDrawer.hass = hass;
    if (changed) {
      this.#loading.textContent = translate(locale, "generic.loading");
      this.#message.textContent =
        cleanText(this.#config?.unavailable_text) ||
        translate(locale, "generic.embeddedUnavailable");
      const title = cleanText(this.#config?.title);
      const action =
        this.#config?.tap_action?.action ??
        (this.#config?.details_entity ? "more-info" : "none");
      const trigger = this.#surface.querySelector(
        "button[data-harborline-action]",
      );
      if (trigger) {
        const drawerLabel =
          this.#config?.whole_card_action && action === "none" && title
            ? this.#detailsDrawer.triggerLabel
            : undefined;
        const label =
          drawerLabel ||
          (action === "assist"
            ? translate(locale, "generic.openTitle", { title })
            : title
              ? translate(locale, "generic.openTitleDetails", { title })
              : translate(locale, "generic.openDetails"));
        trigger.setAttribute("aria-label", label);
        trigger.setAttribute("title", label);
      }
    }
    this.#host.hass = hass;
    this.#nativeStyles.refresh();
    this.#wideHost.hass = hass;
    this.#waterConditions.hass = hass;
    this.#updatePill();
  }

  connectedCallback(): void {
    // A failed stylesheet must not leave the shell permanently blocked. Use
    // readable neutral chrome on failure, and remove that fallback on load.
    if (!this.#stylesReady)
      this.#styleDeadline = setTimeout(() => this.#finishStyle(false), 5000);
    this.#renderPresentation();
    this.#detailsDrawer.connect();
    this.#nativeStyles.enabled = this.#config?.native_controls === true;
    this.#nativeStyles.refresh();
    this.#compactMedia.connect();
    if (typeof ResizeObserver === "function") {
      this.#widthObserver = new ResizeObserver(() => {
        if (this.#widthFrame != null) return;
        // Presentation swaps also change the host height. Commit outside
        // ResizeObserver delivery to avoid WebKit undelivered notifications.
        this.#widthFrame = requestAnimationFrame(() => {
          this.#widthFrame = undefined;
          if (this.isConnected)
            this.#syncWidth(this.getBoundingClientRect().width);
        });
      });
      this.#widthObserver.observe(this);
    }
    void this.#mount();
    this.#syncWidth(this.getBoundingClientRect().width);
  }

  disconnectedCallback(): void {
    this.#detailsDrawer.disconnect();
    this.#nativeStyles.clear();
    this.#compactMedia.disconnect();
    this.#generation++;
    this.#wideGeneration++;
    clearTimeout(this.#wideDeadline);
    this.#widthObserver?.disconnect();
    this.#widthObserver = undefined;
    if (this.#widthFrame != null) cancelAnimationFrame(this.#widthFrame);
    this.#widthFrame = undefined;
    this.#wideActive = false;
    this.#wideHost.clear();
    this.#widePending = this.#wideConfig != null;
    this.#wideMounted = false;
    clearTimeout(this.#styleDeadline);
    this.#renderPresentation();
    this.#host.clear();
  }

  getCardSize(): number {
    if (this.#wideActive && !this.#wide.hidden)
      return Math.max(1, this.#wideHost.getCardSize());
    return Math.max(
      1,
      this.#host.getCardSize() +
        (this.#hasHeader ? 1 : 0) +
        (this.#waterConditions.element.hidden ? 0 : 2),
    );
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
    const subtitle = available
      ? cleanText(state.state)
      : translate(resolveLocale(this.#hass), "common.unavailable");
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
          if (index) {
            const separator = document.createElement("span");
            separator.className = "embedded-pill-logo-separator";
            separator.textContent = pair[2]!;
            titleTarget.append(separator);
          }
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

  #finishStyle(loaded: boolean): void {
    this.#stylesReady = true;
    clearTimeout(this.#styleDeadline);
    this.toggleAttribute("data-harborline-style-fallback", !loaded);
    this.#renderPresentation();
  }

  #renderPresentation(): void {
    const pending = !this.#stylesReady || this.#widePending;
    this.#loading.hidden = !pending;
    this.#loading.toggleAttribute(
      "data-roomy",
      this.#surface.dataset.harborlineSurface !== "pill" || this.#widePending,
    );
    this.#surface.hidden = pending || this.#wideMounted;
    this.#wide.hidden = pending || !this.#wideMounted;
    if (this.isConnected) {
      if (pending) this.setAttribute("aria-busy", "true");
      else this.removeAttribute("aria-busy");
    }
  }

  #fallbackWide(): void {
    this.#widePending = false;
    this.#wideMounted = false;
    this.#renderPresentation();
  }

  #syncWidth(width: number): void {
    if (!width || this.#wideConfig == null) return;
    const wide = !isCompactWidth(width, this.#config);
    if (wide === this.#wideActive) {
      // The first measured width may already be compact.
      if (!wide && this.#widePending) this.#fallbackWide();
      return;
    }
    this.#wideActive = wide;
    const generation = ++this.#wideGeneration;
    clearTimeout(this.#wideDeadline);
    if (!wide) {
      this.#wideHost.clear();
      this.#fallbackWide();
      return;
    }
    this.#widePending = true;
    this.#wideMounted = false;
    this.#renderPresentation();
    // Child registration has its own five-second bound; also bound unresolved
    // platform helpers so the neutral placeholder can never strand a card.
    this.#wideDeadline = setTimeout(() => {
      if (generation !== this.#wideGeneration || !this.isConnected) return;
      this.#wideGeneration++;
      this.#wideHost.clear();
      this.#fallbackWide();
    }, 6000);
    void this.#wideHost.setConfig(this.#wideConfig).then((result) => {
      if (generation !== this.#wideGeneration || !this.isConnected) return;
      clearTimeout(this.#wideDeadline);
      if (result === "mounted") {
        this.#widePending = false;
        this.#wideMounted = true;
        this.#renderPresentation();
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
    const result = await this.#host.setConfig(
      this.#compactMedia.apply(this.#childConfig),
    );
    if (generation !== this.#generation) return;
    this.#content.hidden = result !== "mounted";
    this.#nativeStyles.refresh();
    if (result === "unavailable") this.#showUnavailable();
  }

  static getConfigForm(config: Partial<Config> = {}) {
    const action =
      config.tap_action?.action ??
      (config.tap_action?.entity || config.details_entity
        ? "more-info"
        : "none");
    return form(
      [
        choice("variant", [
          { value: "standard", label: "Standard" },
          { value: "accent", label: "Accent" },
          { value: "pill", label: "Pill" },
        ]),
        text("title"),
        text("details"),
        ...(config.variant === "pill" ||
        config.variant === "standard" ||
        !config.variant
          ? [
              choice("tone", [
                { value: "neutral", label: "Neutral" },
                { value: "info", label: "Information" },
                { value: "success", label: "Success" },
                { value: "warning", label: "Warning" },
                { value: "danger", label: "Danger" },
              ]),
            ]
          : []),
        field("icon", { icon: {} }),
        ...(config.variant === "pill" ? [entity("pill_entity")] : []),
        ...(config.variant === "pill"
          ? [
              section(
                "pill_display",
                "Optional wide presentation",
                [compactWidthField(), field("wide_card", { object: {} })],
                true,
              ),
            ]
          : []),

        section("tap_action", "Card action", [
          choice("action", [
            { value: "none", label: "None" },
            { value: "more-info", label: "Entity details" },
            { value: "navigate", label: "Internal navigation" },
            { value: "assist", label: "Home Assistant Assist" },
          ]),
          ...(action === "more-info" ? [entity("entity")] : []),
          ...(action === "navigate" ? [text("navigation_path")] : []),
          ...(action === "assist"
            ? [
                field("pipeline_id", {
                  assist_pipeline: { include_last_used: true },
                }),
                flag("start_listening", false),
              ]
            : []),
        ]),
        ...(config.variant !== "pill"
          ? [
              section("water_conditions", "Optional water conditions", [
                entity("temperature_entity", ["sensor"]),
                section(
                  "water_sources",
                  "Advanced sources",
                  [
                    entity("circulating_entity", [
                      "binary_sensor",
                      "switch",
                      "sensor",
                    ]),
                    entity("heating_entity", [
                      "binary_sensor",
                      "switch",
                      "climate",
                      "sensor",
                    ]),
                    entity("status_entity", ["sensor", "input_text"]),
                    entity("estimate_entity", ["sensor", "input_text"]),
                  ],
                  true,
                ),
              ]),
            ]
          : []),
        section(
          "embedded_content",
          "Optional embedded content",
          [
            field("card", { object: {} }),
            flag("native_controls", false),
            choice("content_inset", [
              { value: "padded", label: "Padded" },
              { value: "full-bleed", label: "Full bleed" },
            ]),
            text("unavailable_text"),
          ],
          true,
        ),
        ...(compactMediaKind(config.card)
          ? [
              section("compact_media", "Optional compact media", [
                number("max_width", 320, 1600),
                text(compactMediaKind(config.card)!),
              ]),
            ]
          : []),
        drawerFields(),
        section(
          "display_options",
          "Advanced interaction options",
          [
            flag("show_chevron", true),
            ...(action === "none" ? [flag("whole_card_action", false)] : []),
            ...(config.details_entity ? [entity("details_entity")] : []),
          ],
          true,
        ),
      ],
      {
        card: "Nested card configuration",
        native_controls: "Style native controls",
        tone: "Surface tone",
        water_conditions: "Optional water conditions",
        water_sources: "Advanced sources",
        temperature_entity: "Water temperature source",
        circulating_entity: "Circulation override (optional)",
        heating_entity: "Active heating override (optional)",
        status_entity: "Water status override (optional)",
        estimate_entity: "Heating estimate override (optional)",
        max_width: "Compact viewport width (px)",
        aspect_ratio: "Compact camera aspect ratio",
        height: "Compact radar height",
        unavailable_text: "Unavailable message",
        details_entity: "Legacy details entity (optional)",
        entity: "Entity for more info",
        navigation_path: "Internal dashboard path",
        pill_entity: "Pill content entity (optional)",
        wide_card: "Full presentation at wider card widths",
        compact_max_width: "Compact maximum width (px)",
      },
      {
        temperature_entity:
          "Use a native water temperature sensor or a template sensor with optional circulating, heating, status and estimate attributes.",
        pill_entity:
          "Template/helper state supplies the subtitle; optional title, icon, tone, badge and logos attributes supply presentation.",
        wide_card:
          "Optional full native or supported installed card at wider allocated widths. The compact pill is the fallback.",
        native_controls:
          "Apply Harborline styling to native tile controls and dividers within the embedded card.",
        max_width:
          "Defaults to 700 pixels. Uses the viewport, not the card width.",
        aspect_ratio: "Native camera ratio, such as 4:3.",
        height: "Native radar height, such as 264px.",
        card: "Paste one supported native or installed custom card configuration. A static Harborline card needs no child or entity.",
        action:
          "Select one card action. If an explicit action is set it takes precedence over the drawer's whole-card action; choose None to use the latter.",
        entity:
          "An explicit entity takes precedence over a previously configured legacy details entity.",
        navigation_path:
          "Use a relative Home Assistant path such as /lovelace/home.",
        whole_card_action:
          "Open the configured drawer from the card and its header instead of a separate trigger when no other card action is selected.",
      },
    );
  }

  static getConfigElement() {
    return normalizedEditor((config) => this.getConfigForm(config), []);
  }

  static getStubConfig() {
    return { title: "Harborline Card" };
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
