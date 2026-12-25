import { resolveLocale, translate } from "../localization/locale.mjs";
import type { HomeAssistant } from "../types.js";
import { ChildCardHost, nativeLeafCardTypes } from "./child-card-host.mjs";
import { cardChevron, drawer, styles } from "./chrome.mjs";
import {
  attachHarborlineSharedStyle,
  DrawerController,
  layoutDrawerBody,
  makeDrawerHeader,
  optionalDrawerIcon,
} from "./drawers.mjs";
import { choice, field, section, text } from "./editor-schema.mjs";

type Config = {
  id: string;
  title: string;
  subtitle?: string;
  trigger_label?: string;
  trigger_style?: "pill" | "inline";
  icon?: string;
  card?: unknown;
  unavailable_text?: string;
};

const key = Symbol.for("harborline.configured-drawer.registry");
type Registry = Document & { [key]?: Map<string, Set<ConfiguredDrawer>> };
const registered = () => ((document as Registry)[key] ??= new Map());
const hash = () => location.hash.slice(1);
const events = ["hashchange", "popstate", "location-changed"] as const;
const string = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";

export function drawerFields() {
  return section("drawer", "Optional drawer", [
    text("id"),
    text("title"),
    text("subtitle"),
    text("trigger_label"),
    choice("trigger_style", [
      { value: "pill", label: "Filled pill" },
      { value: "inline", label: "Inline link" },
    ]),
    field("icon", { icon: {} }),
    field("card", { object: {} }),
    text("unavailable_text"),
  ]);
}

function focusedControl(): HTMLElement | undefined {
  let element = document.activeElement;
  while (element?.shadowRoot?.activeElement)
    element = element.shadowRoot.activeElement;
  return element instanceof HTMLElement && element !== document.body
    ? element
    : undefined;
}

export class ConfiguredDrawer {
  readonly #owner: HTMLElement;
  readonly #controller: DrawerController;
  readonly #trigger = document.createElement("button");
  readonly #dialog = document.createElement("dialog");
  readonly #body = document.createElement("div");
  readonly #fallback = document.createElement("p");
  readonly #nested = new ChildCardHost(
    this.#body,
    nativeLeafCardTypes,
    globalThis,
    {
      allowInstalledCustom: true,
      // The optional drawer may reuse an installed leaf summary without
      // reviving a feature-specific pill. ChildCardHost still rejects the
      // generic Card and Header wrappers, preventing recursive composition.
      allowHarborlineLeaf: true,
      onUnavailable: () => {
        this.#fallback.hidden = false;
      },
    },
  );
  #config?: Config;
  #hass?: HomeAssistant;
  #registeredId?: string;
  #returnFocus?: HTMLElement;
  #opening?: symbol;
  #generation = 0;
  #visibility?: ResizeObserver;
  #openRoute?: string;

  constructor(owner: HTMLElement) {
    this.#owner = owner;
    this.#dialog.id = "harborline-configured-drawer";
    this.#trigger.type = "button";
    this.#trigger.className = "pill configurable-drawer-trigger";
    this.#trigger.hidden = true;
    this.#trigger.setAttribute("aria-haspopup", "dialog");
    this.#trigger.setAttribute("aria-controls", this.#dialog.id);
    this.#trigger.setAttribute("data-harborline-stop-surface", "");
    this.#trigger.addEventListener("click", () => this.open());
    this.#fallback.setAttribute("role", "status");
    this.#fallback.hidden = true;
    this.#controller = new DrawerController(this.#dialog, {
      backdrop: "outside",
      onClose: () => {
        this.#generation++;
        this.#opening = undefined;
        this.#controller.cancel();
        this.#nested.clear();
        const target = this.#returnFocus;
        this.#returnFocus = undefined;
        const route = this.#openRoute;
        const sameRoute = route === location.pathname;
        this.#openRoute = undefined;
        if (!route || !this.#registeredId || hash() !== this.#registeredId)
          return sameRoute ? target : undefined;
        history.replaceState(
          history.state,
          "",
          location.pathname + location.search,
        );
        this.#signal();
        return target;
      },
    });
  }

  get triggerLabel(): string | undefined {
    return this.#config
      ? this.#config.trigger_label ||
          translate(resolveLocale(this.#hass), "generic.openTitleDetails", {
            title: this.#config.title,
          })
      : undefined;
  }

  setConfig(
    input: unknown,
    triggerSlot: HTMLElement,
    showTrigger = true,
  ): void {
    this.disconnect();
    this.#trigger.remove();
    this.#dialog.remove();
    this.#trigger.hidden = true;
    this.#config = undefined;
    if (!input || typeof input !== "object" || Array.isArray(input)) return;
    const raw = input as Partial<Config>;
    const id = string(raw.id);
    const title = string(raw.title);
    if (!/^[a-z][a-z0-9_-]{0,63}$/.test(id) || !title) return;
    let card: unknown;
    try {
      card = structuredClone(raw.card);
    } catch {
      card = false;
    }
    this.#config = {
      id,
      title,
      subtitle: string(raw.subtitle),
      card,
      trigger_label: string(raw.trigger_label),
      trigger_style: raw.trigger_style === "inline" ? "inline" : "pill",
      icon: string(raw.icon),
      unavailable_text: string(raw.unavailable_text),
    };
    const root = this.#owner.shadowRoot;
    root?.append(this.#dialog);
    if (showTrigger && this.#config.trigger_label) {
      if (root) {
        styles(root);
        attachHarborlineSharedStyle(root);
      }
      this.#trigger.replaceChildren();
      this.#trigger.dataset.harborlineTriggerStyle =
        this.#config.trigger_style ?? "pill";
      if (this.#config.icon) {
        const icon = document.createElement("ha-icon");
        icon.setAttribute("icon", this.#config.icon);
        icon.setAttribute("aria-hidden", "true");
        this.#trigger.append(icon);
      }
      const caption = document.createElement("span");
      caption.textContent = this.#config.trigger_label;
      this.#trigger.append(caption);
      if (this.#config.trigger_style === "inline") {
        const arrow = document.createElement("span");
        arrow.className = "configurable-drawer-chevron";
        arrow.setAttribute("aria-hidden", "true");
        arrow.innerHTML = cardChevron;
        this.#trigger.append(arrow);
      }
      this.#trigger.hidden = false;
      triggerSlot.append(this.#trigger);
    }
    if (this.#owner.isConnected) this.connect();
  }

  set hass(value: HomeAssistant) {
    this.#hass = value;
    this.#nested.hass = value;
    if (this.#dialog.open) {
      const locale = resolveLocale(value);
      this.#dialog
        .querySelector(".harborline-drawer-dismiss")
        ?.setAttribute("aria-label", translate(locale, "drawer.closeDetails"));
      layoutDrawerBody(this.#dialog, locale);
      this.#fallback.textContent =
        this.#config?.unavailable_text ||
        translate(locale, "drawer.unavailable");
    }
    this.#dialog.dataset.harborlinePalette = value.themes?.darkMode
      ? "dark"
      : "light";
  }

  connect(): void {
    if (!this.#config || this.#registeredId) return;
    this.#registeredId = this.#config.id;
    const entries = registered();
    const owners =
      entries.get(this.#registeredId) ?? new Set<ConfiguredDrawer>();
    owners.add(this);
    entries.set(this.#registeredId, owners);
    for (const event of events) window.addEventListener(event, this.#sync);
    if (typeof ResizeObserver === "function") {
      this.#visibility = new ResizeObserver(this.#sync);
      this.#visibility.observe(this.#owner);
    }
    queueMicrotask(this.#sync);
  }

  disconnect(): void {
    this.#generation++;
    this.#controller.cancel();
    this.#opening = undefined;
    const id = this.#registeredId;
    if (id) {
      const owners = registered().get(id);
      owners?.delete(this);
      if (!owners?.size) registered().delete(id);
      this.#registeredId = undefined;
      for (const event of events) window.removeEventListener(event, this.#sync);
    }
    this.#visibility?.disconnect();
    this.#visibility = undefined;
    this.#returnFocus = undefined;
    this.#openRoute = undefined;
    if (id === hash()) queueMicrotask(() => this.#signal());
    if (this.#dialog.open) this.#dialog.close();
    this.#nested.clear();
  }

  open(): void {
    if (!this.#ownsFragment()) return;
    const id = this.#registeredId;
    if (hash() !== id) history.pushState(history.state, "", "#" + id);
    this.#signal();
  }

  #signal(): void {
    window.dispatchEvent(
      new CustomEvent("location-changed", {
        detail: { replace: false },
      }),
    );
  }

  #ownsFragment(): boolean {
    const id = this.#registeredId;
    if (!id) return false;
    return (
      [...(registered().get(id) ?? [])].find(
        (candidate) =>
          candidate.#owner.isConnected &&
          candidate.#owner.getClientRects().length > 0,
      ) === this
    );
  }

  #sync = (): void => {
    if (hash() === this.#registeredId && this.#ownsFragment())
      void this.#show();
    else if (this.#dialog.open || this.#opening) {
      this.#generation++;
      this.#opening = undefined;
      if (this.#dialog.open) this.#dialog.close();
      this.#nested.clear();
    }
  };

  async #show(): Promise<void> {
    const config = this.#config;
    // Native close queues a close event. Until that event clears the owned
    // route, ignore a resize or location signal for the closing session.
    if (!config || this.#dialog.open || this.#opening || this.#openRoute)
      return;
    const ticket = (this.#opening = Symbol());
    const generation = ++this.#generation;
    try {
      this.#returnFocus = focusedControl();
      this.#dialog.replaceChildren();
      drawer(
        this.#dialog,
        true,
        Boolean(this.#hass?.themes?.darkMode),
        attachHarborlineSharedStyle,
        resolveLocale(this.#hass),
      );
      const head = this.#dialog.querySelector(".harborline-drawer-top");
      const close = head?.querySelector<HTMLButtonElement>(
        ".harborline-drawer-dismiss",
      );
      if (!head || !close) return;
      const icon = optionalDrawerIcon(config.icon);
      const title = document.createElement("h2");
      title.id = "harborline-configured-drawer-title";
      title.textContent = config.title;
      this.#dialog.setAttribute("aria-labelledby", title.id);
      const subtitle = document.createElement("p");
      subtitle.id = "harborline-configured-drawer-subtitle";
      subtitle.textContent = config.subtitle ?? "";
      if (config.subtitle)
        this.#dialog.setAttribute("aria-describedby", subtitle.id);
      else this.#dialog.removeAttribute("aria-describedby");
      this.#dialog.dataset.harborlineSharedDrawer = "";
      head.classList.add("harborline-shared-drawer-head");
      close.classList.add("close-sheet");
      makeDrawerHeader(
        head,
        icon,
        title,
        config.subtitle ? subtitle : document.createDocumentFragment(),
        close,
      );
      this.#fallback.textContent =
        config.unavailable_text ||
        translate(resolveLocale(this.#hass), "drawer.unavailable");
      this.#fallback.hidden = true;
      layoutDrawerBody(this.#dialog, resolveLocale(this.#hass)).append(
        this.#body,
        this.#fallback,
      );
      const opened = await this.#controller.open({
        focus: close,
        current: () =>
          generation === this.#generation &&
          hash() === config.id &&
          this.#ownsFragment(),
      });
      if (!opened) return;
      this.#openRoute = location.pathname;
      const result = await this.#nested.setConfig(config.card);
      if (generation === this.#generation && result !== "mounted")
        this.#fallback.hidden = false;
    } finally {
      if (ticket === this.#opening) this.#opening = undefined;
    }
  }
}
