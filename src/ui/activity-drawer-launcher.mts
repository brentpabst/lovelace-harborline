import type { HomeAssistant, LovelaceCard } from "../types.js";
import { resolveLocale, translate } from "../localization/locale.mjs";
import { choiceButton, drawer } from "./chrome.mjs";
import {
  attachHarborlineSharedStyle,
  layoutDrawerBody,
  makeDrawerHeader,
  optionalDrawerIcon,
  DrawerController,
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

/** Owned launcher text only; timeline configuration stays verbatim. */
export const activityLauncherCopy = (hass?: HomeAssistant) => {
  const locale = resolveLocale(hass);
  return {
    locale,
    trigger: translate(locale, "activity.launcher"),
    open: translate(locale, "activity.launcherOpen"),
    close: translate(locale, "activity.launcherClose"),
    title: translate(locale, "activity.title"),
    subtitle: translate(locale, "activity.launcherSubtitle"),
    unavailable: translate(locale, "activity.launcherUnavailable"),
  };
};

/** Private composition of the existing choice button, drawer and timeline. */
export class ActivityDrawerLauncher {
  readonly trigger: HTMLButtonElement;
  readonly status = document.createElement("p");
  readonly dialog = document.createElement("dialog");
  readonly #host: HTMLElement;
  readonly #controller: DrawerController;
  readonly #config: ActivityConfig;
  #hass?: HomeAssistant;
  #timeline?: LovelaceCard;
  #opening?: symbol;
  #modalCopy?: {
    title: HTMLElement;
    label: HTMLElement;
    close: HTMLButtonElement;
    body?: HTMLElement;
  };
  #copyLocale?: string;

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
      label: activityLauncherCopy().trigger,
      className: "activity-trigger",
    });
    this.trigger = template.content.querySelector("button");
    this.trigger.removeAttribute("aria-pressed");
    this.trigger.setAttribute("aria-haspopup", "dialog");
    this.trigger.setAttribute("aria-controls", this.dialog.id);
    this.#syncCopy();
    this.trigger.addEventListener("click", () => void this.#open());
    this.#controller = new DrawerController(this.dialog, {
      backdrop: "outside",
      onClose: () => {
        if (this.dialog.open || this.#opening) return;
        this.#timeline?.remove();
        return this.trigger.isConnected ? this.trigger : null;
      },
    });
  }

  set hass(hass: HomeAssistant) {
    this.#hass = hass;
    this.#syncCopy();
    if (this.#timeline?.isConnected) this.#timeline.hass = hass;
    if (this.dialog.open) this.dialog.dataset.harborlinePalette = this.palette;
  }

  #syncCopy() {
    const copy = activityLauncherCopy(this.#hass);
    if (copy.locale === this.#copyLocale) return;
    this.#copyLocale = copy.locale;
    this.trigger.textContent = copy.trigger;
    this.trigger.setAttribute("aria-label", copy.open);
    if (!this.status.hidden) this.status.textContent = copy.unavailable;
    if (this.#modalCopy) {
      this.#modalCopy.title.textContent = copy.title;
      this.#modalCopy.label.textContent = copy.subtitle;
      this.#modalCopy.close.setAttribute("aria-label", copy.close);
      this.#modalCopy.body?.setAttribute(
        "aria-label",
        translate(copy.locale, "drawer.content"),
      );
    }
  }

  get palette(): "dark" | "light" {
    return this.#hass?.themes?.darkMode ? "dark" : "light";
  }

  disconnect() {
    this.#opening = undefined;
    this.#controller.cancel();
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
      this.#modalCopy = undefined;
      this.dialog.replaceChildren();
      const copy = activityLauncherCopy(this.#hass);
      drawer(
        this.dialog,
        true,
        this.palette === "dark",
        attachHarborlineSharedStyle,
        copy.locale,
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
      close.setAttribute("aria-label", copy.close);
      close.autofocus = true;

      const icon = optionalDrawerIcon(this.#config.icon);
      const title = document.createElement("h2");
      title.id = "harborline-security-activity-title";
      title.textContent = copy.title;
      const label = document.createElement("p");
      label.textContent = copy.subtitle;
      this.#modalCopy = { title, label, close };
      makeDrawerHeader(top, icon, title, label, close);
      this.dialog.dataset.harborlineSharedDrawer = "";

      if (!this.#timeline) {
        const timeline = document.createElement(timelineTag) as LovelaceCard;
        timeline.setConfig({ ...this.#config, presentation: "drawer" });
        this.#timeline = timeline;
      }
      if (this.#hass) this.#timeline.hass = this.#hass;
      const body = layoutDrawerBody(this.dialog, copy.locale);
      this.#modalCopy.body = body;
      body.append(this.#timeline);
      await this.#controller.open({ focus: close, current });
    } catch {
      if (current()) {
        this.#timeline?.remove();
        this.status.textContent = activityLauncherCopy(this.#hass).unavailable;
        this.status.hidden = false;
      }
    } finally {
      if (this.#opening === ticket) this.#opening = undefined;
    }
  }
}
