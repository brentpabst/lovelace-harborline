// Shared Lovelace rendering and focus behavior; importing this defines no cards.
import { escapeHtml as html } from "./markup.mjs";
import { normalizedEditor, type form } from "./editor-schema.mjs";
import type { TranslationKey } from "../localization/catalogs.mjs";
import { resolveLocale, translate } from "../localization/locale.mjs";
import { isEntityId as entityId } from "../entity-id.mjs";
import { asset, attachSectionsSpacing } from "./assets.mjs";
import { isCompactWidth } from "./responsive-presentation.mjs";
import { connect, cardHeader, pill, type HeaderOptions } from "./chrome.mjs";
import {
  attachHarborlineCardType,
  mobileLayoutReady,
  prepareHarborlineDrawer,
  preserveDrawerPosition,
  DrawerController,
  focusDrawerControl,
} from "./drawers.mjs";

declare global {
  interface Window {
    customCards?: {
      type: string;
      name: string;
      description?: string;
      preview?: boolean;
    }[];
  }
}
export const unavailable = (value) =>
  value == null || ["", "unknown", "unavailable"].includes(value);
export function localDate(
  now: Date,
  timeZone: string,
  options: Intl.DateTimeFormatOptions,
  locale = "en-US",
) {
  try {
    return new Intl.DateTimeFormat(locale, { timeZone, ...options }).format(
      now,
    );
  } catch {
    return new Intl.DateTimeFormat("en-US", options).format(now);
  }
}
const paths = {
  cloud:
    '<path d="M7 19h11a4 4 0 0 0 .5-8A6.5 6.5 0 0 0 6 10a4.6 4.6 0 0 0 1 9Z"/>',
  rain: '<path d="M6.5 16h12a3.5 3.5 0 0 0 .2-7A6.2 6.2 0 0 0 7 8a4 4 0 0 0-.5 8ZM8 19l-1 2m6-2-1 2m6-2-1 2"/>',
  sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/>',
  moon: '<path d="M20 15A8 8 0 0 1 9 4a8.5 8.5 0 1 0 11 11Z"/>',
  lock: '<rect x="4" y="10" width="16" height="12" rx="2"/><path d="M7 10V7a5 5 0 0 1 10 0v3"/>',
  camera:
    '<rect x="2" y="6" width="13" height="12" rx="1"/><path d="m15 10 7-4v12l-7-4"/>',
  light: '<path d="M8 18h8M9 22h6M6.6 14.5A7 7 0 1 1 17.4 14.5L16 16H8Z"/>',
  arrow: '<path d="M3 12h17m-6-6 6 6-6 6"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
};
const icon = (name) =>
  `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${Object.hasOwn(paths, name) ? paths[name] : paths.cloud}</svg>`;
export const homeAsset = (path) =>
  new URL(path, new URL(asset("dashboard/"))).href;

export function syncSectionStyles(card: HarborlineCard) {
  if (!card.isConnected || card.cfg?.sections_style !== "even-gutters") {
    clearSectionStyles(card);
    return;
  }
  card.releaseSectionSpacing ??= attachSectionsSpacing(card);
}
export function clearSectionStyles(card: HarborlineCard) {
  card.releaseSectionSpacing?.();
  card.releaseSectionSpacing = undefined;
}

export function shadowStyles(root, paths) {
  const links = paths.map((path) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = homeAsset(path);
    return link;
  });
  root.prepend(...links);
}

interface HarborlineCardHooks {
  activate?(action: string): void;
  details?(action: string): {
    title: string;
    body: string;
    focusHeading?: boolean;
  };
  render(): string;
}
export class HarborlineCard extends HTMLElement {
  declare static extraStylesheets?: string[];
  declare static cardSurface?: boolean;
  declare static getStubConfig?: () => object;
  /** Schema-only cards still receive HA locale through the same native adapter.
   * Cards with existing bespoke adapters override this method as before. */
  static getConfigElement() {
    const card = this as typeof HarborlineCard & {
      getConfigForm(config: Record<string, unknown>): ReturnType<typeof form>;
    };
    return normalizedEditor((config) => card.getConfigForm(config), []);
  }
  declare releaseSectionSpacing: (() => void) | undefined;
  declare content: HTMLDivElement;
  declare dialog: HTMLDialogElement;
  declare cfg: Record<string, any>;
  declare _hass: import("../types.js").HomeAssistant;
  declare previousDetail: string;
  declare previous: string;
  declare returnAction: string;
  readonly #drawerController: DrawerController;
  private widthObserver?: ResizeObserver;
  private compactWidth = false;
  static stylesheet: string | null = null;
  static rows = 3;
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `<div id="content"></div><dialog aria-labelledby="dialog-title"></dialog>`;

    shadowStyles(
      this.shadowRoot,
      [
        "styles/cards/base-refined.css",
        (this.constructor as typeof HarborlineCard).stylesheet,
        ...((this.constructor as typeof HarborlineCard).extraStylesheets ?? []),
        "__HARBORLINE_CSS__home-01.css__",
        (this.constructor as typeof HarborlineCard).cardSurface &&
          "styles/cards/card-surface-v3.css",
      ].filter(Boolean),
    );
    connect(this, this.shadowRoot);
    this.content = this.shadowRoot.querySelector<HTMLDivElement>("#content");
    this.dialog = this.shadowRoot.querySelector("dialog");
    this.#drawerController = new DrawerController(this.dialog, {
      backdrop: "surface",
      onClose: () => {
        this.previousDetail = null;
        this.dialog.replaceChildren();
        return this.actionButton(this.returnAction);
      },
    });
    this.content.addEventListener("click", (e) => {
      const button = (e.target as Element).closest<HTMLButtonElement>(
        "button[data-action]",
      );
      if (button && !button.disabled)
        (this as this & HarborlineCardHooks).activate?.(button.dataset.action);
    });
  }
  setConfig(config) {
    this.cfg = { ...config };
    this.observePresentation();
    this.update();
  }
  set hass(value) {
    this._hass = value;
    this.toggleAttribute(
      "harborline-ui-dark",
      value?.themes?.darkMode === true,
    );
    this.update();
  }
  get hass() {
    return this._hass;
  }
  getCardSize() {
    return (this.constructor as typeof HarborlineCard).rows;
  }
  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: "auto", min_rows: 1 };
  }
  static get observedAttributes() {
    return ["compact"];
  }
  attributeChangedCallback() {
    this.update();
  }
  connectedCallback() {
    attachHarborlineCardType(this.shadowRoot);
    this.observePresentation();
    this.update();
  }
  disconnectedCallback() {
    this.#drawerController.cancel();
    if (this.dialog.open) this.dialog.close();
    this.widthObserver?.disconnect();
    this.widthObserver = undefined;
  }
  protected get responsivePresentation() {
    return (
      this.cfg?.responsive === true && typeof this.cfg?.compact !== "boolean"
    );
  }
  private observePresentation() {
    if (!this.isConnected || !this.responsivePresentation) {
      this.widthObserver?.disconnect();
      this.widthObserver = undefined;
      return;
    }
    const updateWidth = (width: number) => {
      // A hidden card is not a compact card. Wait for its first usable width.
      if (width <= 0) return;
      const compact = isCompactWidth(width, this.cfg);
      if (this.compactWidth === compact) return;
      this.compactWidth = compact;
      this.update();
    };
    if (!this.widthObserver && typeof ResizeObserver === "function") {
      this.widthObserver = new ResizeObserver(([entry]) =>
        updateWidth(entry.contentRect.width),
      );
      this.widthObserver.observe(this);
    }
    updateWidth(this.clientWidth);
  }
  get compact() {
    return (
      this.hasAttribute("compact") ||
      this.cfg?.compact === true ||
      (this.responsivePresentation && this.compactWidth)
    );
  }
  get timezone() {
    return this.hass?.config?.time_zone;
  }
  get locale() {
    return resolveLocale(this.hass);
  }
  t(
    key: TranslationKey,
    substitutions?: Readonly<Record<string, string | number>>,
  ) {
    return translate(this.locale, key, substitutions);
  }
  entity(id) {
    return entityId(id) ? this.hass?.states?.[id] : undefined;
  }
  state(id) {
    return this.entity(id)?.state;
  }
  moreInfo(id) {
    if (!unavailable(this.state(id)))
      this.dispatchEvent(
        new CustomEvent("hass-more-info", {
          detail: { entityId: id },
          bubbles: true,
          composed: true,
        }),
      );
  }
  action(key, body, css = "pill", disabled = false) {
    return `<button type="button" class="${css}" data-action="${key}" ${disabled ? "disabled" : ""}>${body}</button>`;
  }
  homeStatusPill(action, config) {
    return pill(this, action, config, icon);
  }
  cardHeader(config: HeaderOptions) {
    return cardHeader(config);
  }
  actionButton(key) {
    return [
      ...this.content.querySelectorAll<HTMLButtonElement>(
        "button[data-action]",
      ),
    ].find(
      (button) =>
        button.dataset.action === key &&
        !button.disabled &&
        button.getClientRects().length,
    );
  }
  focusAction(key) {
    focusDrawerControl(this.actionButton(key));
  }
  open(key, current = () => this.isConnected) {
    this.returnAction = key;
    this.syncDialog();
    if (this.dialog.open || !this.isConnected) return Promise.resolve(false);
    return this.#drawerController.open({
      waitForStyles: this.dialog.classList.contains("harborline-detail-drawer"),
      current: () => this.isConnected && current(),
    });
  }
  syncDialog() {
    const data = (this as this & HarborlineCardHooks).details?.(
      this.returnAction,
    );
    if (!data) return;
    const markup = `<h2 id="dialog-title"${data.focusHeading ? ' tabindex="-1" autofocus' : ""}>${html(data.title)}</h2>${data.body}<form method="dialog"><button class="pill" type="submit">${html(translate(this.locale, "drawer.close"))}</button></form>`;
    const drawerAllowed =
      this.returnAction !== "security-alarm" &&
      !String(this.returnAction ?? "").endsWith("-confirm");
    if (markup === this.previousDetail) {
      prepareHarborlineDrawer(
        this.dialog,
        drawerAllowed,
        this.hass?.themes?.darkMode,
        this.locale,
      );
      return;
    }
    this.previousDetail = markup;
    const active = this.shadowRoot.activeElement;
    const hadFocus = this.dialog.contains(active);
    preserveDrawerPosition(this.dialog, () => {
      this.dialog.innerHTML = markup;
      prepareHarborlineDrawer(
        this.dialog,
        drawerAllowed,
        this.hass?.themes?.darkMode,
        this.locale,
      );
    });
    if (hadFocus) {
      const nextFocus =
        active?.hasAttribute("data-harborline-drawer-body") && drawerAllowed
          ? "[data-harborline-drawer-body]"
          : data.focusHeading && active?.id === "dialog-title"
            ? "#dialog-title"
            : active?.classList.contains("harborline-drawer-dismiss") &&
                drawerAllowed
              ? ".harborline-drawer-dismiss"
              : "button:not(.harborline-drawer-dismiss)";
      this.dialog
        .querySelector<HTMLElement>(nextFocus)
        ?.focus({ preventScroll: true });
    }
  }
  update() {
    if (!this.cfg || !this.content) return;
    if (!this.isConnected && matchMedia("(max-width:700px)").matches) return;
    if (!mobileLayoutReady(this.shadowRoot, () => this.update())) return;
    if (this.dialog.open) this.syncDialog();
    const result = (this as this & HarborlineCardHooks).render();
    if (result === this.previous) return;
    this.previous = result;
    const action = (this.shadowRoot.activeElement as HTMLElement)?.dataset
      .action;
    this.content.innerHTML = result;
    if (action && !this.dialog.open) this.focusAction(action);
  }
}
