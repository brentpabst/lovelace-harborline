import type { HomeAssistant, LovelaceCard } from "../types.js";
import { asset } from "./assets.mjs";
import { choiceButton, drawer } from "./chrome.mjs";
import {
  attachHarborlineSharedStyle,
  drawerReady,
  makeDrawerHeader,
} from "./drawers.mjs";

const timelineTag = "harborline-security-timeline";
const activityType = "custom:" + timelineTag;
type ActivityConfig = Record<string, unknown> & { type: string };

export function isActivityConfig(config: unknown): config is ActivityConfig {
  return (
    !!config &&
    typeof config === "object" &&
    !Array.isArray(config) &&
    "type" in config &&
    config.type === activityType
  );
}

/** Observe only an explicitly installed timeline; never import or register one. */
export async function activityTimelineReady(current: () => boolean) {
  const deadline = performance.now() + 1800;
  while (current()) {
    if (customElements.get(timelineTag)) return true;
    if (performance.now() >= deadline) break;
    await new Promise<void>((resolve) => setTimeout(resolve, 40));
  }
  return false;
}

/** Preserve the existing native Sections spacing without changing routes or navigation. */
export function attachActivitySectionsSpacing(host: HTMLElement) {
  for (
    let root = host.getRootNode();
    root instanceof ShadowRoot;
    root = root.host.getRootNode()
  ) {
    if (root.host.localName !== "hui-sections-view") continue;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = asset("dashboard/styles/theme/sections-gutters.css");
    root.append(link);
    return link;
  }
}

/** Private composition of the existing choice button, drawer and timeline. */
export class ActivityDrawerLauncher {
  readonly trigger: HTMLButtonElement;
  readonly status = document.createElement("p");
  readonly dialog = document.createElement("dialog");
  readonly #host: HTMLElement;
  readonly #config: ActivityConfig;
  #hass?: HomeAssistant;
  #timeline?: LovelaceCard;
  #opening?: symbol;

  constructor(host: HTMLElement, config: ActivityConfig) {
    this.#host = host;
    this.#config = config;
    this.dialog.id = "harborline-security-activity-drawer";
    this.dialog.setAttribute(
      "aria-labelledby",
      "harborline-security-activity-title",
    );
    this.status.className = "launch-status";
    this.status.hidden = true;
    this.status.setAttribute("role", "status");

    const template = document.createElement("template");
    template.innerHTML = choiceButton({
      value: "open-security-activity",
      label: "Activity",
      className: "activity-trigger",
    });
    this.trigger = template.content.querySelector("button");
    this.trigger.removeAttribute("aria-pressed");
    this.trigger.setAttribute("aria-haspopup", "dialog");
    this.trigger.setAttribute("aria-controls", this.dialog.id);
    this.trigger.setAttribute("aria-label", "Open security activity");
    this.trigger.addEventListener("click", () => void this.#open());
    this.dialog.addEventListener("close", () => {
      if (this.dialog.open || this.#opening) return;
      this.#timeline?.remove();
      if (this.trigger.isConnected) this.trigger.focus({ preventScroll: true });
    });
    this.dialog.addEventListener("click", (event) => {
      if (event.target !== this.dialog) return;
      const { left, right, top, bottom } = this.dialog.getBoundingClientRect();
      if (
        event.clientX < left ||
        event.clientX > right ||
        event.clientY < top ||
        event.clientY > bottom
      )
        this.dialog.close();
    });
  }

  set hass(hass: HomeAssistant) {
    this.#hass = hass;
    if (this.#timeline?.isConnected) this.#timeline.hass = hass;
    if (this.dialog.open) this.dialog.dataset.harborlinePalette = this.palette;
  }

  get palette(): "dark" | "light" {
    return this.#hass?.themes?.darkMode ? "dark" : "light";
  }

  disconnect() {
    this.#opening = undefined;
    if (this.dialog.open) this.dialog.close();
    this.#timeline?.remove();
  }

  async #open() {
    if (!this.trigger.isConnected || this.#opening || this.dialog.open) return;
    const ticket = (this.#opening = Symbol("activity"));
    const current = () =>
      this.#opening === ticket &&
      this.#host.isConnected &&
      this.trigger.isConnected &&
      this.dialog.isConnected;
    this.status.hidden = true;
    try {
      const ready = await activityTimelineReady(current);
      if (!current()) return;
      if (!ready) throw Error("Activity resource not ready");
      this.dialog.replaceChildren();
      drawer(
        this.dialog,
        true,
        this.palette === "dark",
        attachHarborlineSharedStyle,
      );
      const top = this.dialog.querySelector<HTMLElement>(
        ":scope > .harborline-drawer-top",
      );
      const close = top?.querySelector<HTMLButtonElement>(
        ".harborline-drawer-dismiss",
      );
      if (!top || !close) throw Error("Drawer style not ready");
      top.classList.add("harborline-shared-drawer-head");
      close.classList.add("close-sheet");
      close.setAttribute("aria-label", "Close activity");
      close.autofocus = true;

      const icon = document.createElement("ha-icon");
      icon.className = "sheet-device";
      icon.setAttribute("icon", "mdi:shield-search-outline");
      icon.setAttribute("aria-hidden", "true");
      const title = document.createElement("h2");
      title.id = "harborline-security-activity-title";
      title.textContent = "Recent activity";
      const label = document.createElement("p");
      label.textContent = "Security activity";
      makeDrawerHeader(top, icon, title, label, close);
      this.dialog.dataset.harborlineSharedDrawer = "";

      if (!this.#timeline) {
        const timeline = document.createElement(timelineTag) as LovelaceCard;
        timeline.setConfig({ ...this.#config, presentation: "drawer" });
        this.#timeline = timeline;
      }
      if (this.#hass) this.#timeline.hass = this.#hass;
      this.dialog.append(this.#timeline);
      await drawerReady(this.dialog);
      if (!current()) return;
      this.dialog.showModal();
      close.focus({ preventScroll: true });
    } catch {
      if (current()) {
        this.#timeline?.remove();
        this.status.textContent =
          "Activity couldn’t load. Refresh Home Assistant and try again.";
        this.status.hidden = false;
      }
    } finally {
      if (this.#opening === ticket) this.#opening = undefined;
    }
  }
}
