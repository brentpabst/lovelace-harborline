import type { HomeAssistant, LovelaceCard } from "../types.js";
import { asset } from "../ui/assets.mjs";
import {
  attachHarborlineSharedStyle,
  makeDrawerHeader,
  drawerReady,
  bindDrawerLifecycle,
  showDrawer,
} from "../ui/drawers.mjs";
import { choiceButton, connect, drawer } from "../ui/chrome.mjs";

/* Keep the native HA tab. Activity is a drawer of this existing Security header. */
const timelineTag = "harborline-security-timeline";
const layoutStyles = [
  ":host{display:block;min-width:0;color:var(--primary-text-color)}",
  "header{padding:8px 2px 4px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}",
  "h1{margin:0;font:400 clamp(44px,5vw,70px)/1.05 var(--harborline-font-display,'Libre Baskerville',Georgia,serif);letter-spacing:-.035em}",
  "header .activity-trigger{min-height:44px;white-space:nowrap}",
  ".launch-status{margin:4px 0;color:var(--secondary-text-color);font:inherit}",
  "@media(max-width:700px){header{padding-block:4px 0}}",
].join("\n");

function element<K extends keyof HTMLElementTagNameMap>(
  name: K,
  className?: string,
  copy?: string,
): HTMLElementTagNameMap[K];
function element(name: string, className?: string, copy?: string): HTMLElement;
function element(name: string, className?: string, copy?: string) {
  const node = document.createElement(name);
  if (className) node.className = className;
  if (copy) node.textContent = copy;
  return node;
}

class NavySecurityNavigation extends HTMLElement {
  declare _activity: Record<string, unknown>;
  declare _dialog: HTMLDialogElement;
  declare _hass: HomeAssistant;
  declare _status: HTMLElement;
  declare _timeline: TimelineElement;
  declare _trigger: HTMLButtonElement;
  declare _opening: symbol;
  declare sectionGap: HTMLLinkElement;
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    connect(this, this.shadowRoot);
  }
  setConfig(config: { activity?: Record<string, unknown> }) {
    this._opening = null;
    if (this._dialog?.open) this._dialog.close();
    this._timeline?.remove();
    this._timeline = null;
    this._activity =
      config.activity?.type === "custom:" + timelineTag
        ? config.activity
        : null;
    const style = element("style");
    style.textContent = layoutStyles;
    const head = element("header");
    head.append(element("h1", null, "Security"));
    const dialog = (this._dialog = element("dialog"));
    dialog.id = "harborline-security-activity-drawer";
    dialog.setAttribute(
      "aria-labelledby",
      "harborline-security-activity-title",
    );
    bindDrawerLifecycle(dialog, {
      backdrop: "outside",
      onClose: () => {
        if (this._dialog !== dialog) return;
        this._timeline?.remove();
        return this.isConnected ? this._trigger : null;
      },
    });
    this._status = element("p", "launch-status");
    this._status.hidden = true;
    this._status.setAttribute("role", "status");
    if (this._activity) {
      const template = element("template");
      template.innerHTML = choiceButton({
        value: "open-security-activity",
        label: "Activity",
        className: "activity-trigger",
      });
      const trigger = (this._trigger =
        template.content.querySelector("button"));
      trigger.removeAttribute("aria-pressed");
      trigger.setAttribute("aria-haspopup", "dialog");
      trigger.setAttribute("aria-controls", this._dialog.id);
      trigger.setAttribute("aria-label", "Open security activity");
      trigger.addEventListener("click", () => void this._openActivity());
      head.append(trigger);
    }
    this.shadowRoot.replaceChildren(style, head, this._status, this._dialog);
  }
  get hass() {
    return this._hass;
  }
  set hass(hass) {
    this._hass = hass;
    // The drawer is the sole mounted feed. Scope polling to actual use.
    if (this._timeline?.isConnected) this._timeline.hass = hass;
    if (this._dialog?.open)
      this._dialog.dataset.harborlinePalette = hass?.themes?.darkMode
        ? "dark"
        : "light";
  }
  async _openActivity() {
    if (
      !this._activity ||
      this._opening ||
      this._dialog?.open ||
      !this.isConnected
    )
      return;
    const ticket = (this._opening = Symbol("activity"));
    const current = () => this._opening === ticket && this.isConnected;
    const dialog = this._dialog;
    this._status.hidden = true;
    try {
      let deadline;
      const mounted = await Promise.race([
        customElements.whenDefined(timelineTag).then(() => true),
        new Promise((resolve) => {
          deadline = setTimeout(() => resolve(false), 1800);
        }),
      ]);
      clearTimeout(deadline);
      if (!current()) return;
      if (!mounted) throw Error("Activity resource not ready");
      dialog.replaceChildren();
      drawer(
        dialog,
        true,
        this._hass?.themes?.darkMode === true,
        attachHarborlineSharedStyle,
      );
      const top = dialog.querySelector<HTMLElement>(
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
      const icon = element("ha-icon", "sheet-device");
      icon.setAttribute("icon", "mdi:shield-search-outline");
      icon.setAttribute("aria-hidden", "true");
      const title = element("h2", null, "Recent activity");
      title.id = "harborline-security-activity-title";
      makeDrawerHeader(
        top,
        icon,
        title,
        element("p", null, "Security activity"),
        close,
      );
      dialog.dataset.harborlineSharedDrawer = "";
      if (!this._timeline) {
        const timeline = document.createElement(timelineTag) as TimelineElement;
        timeline.setConfig({ ...this._activity, presentation: "drawer" });
        this._timeline = timeline;
      }
      if (this._hass) this._timeline.hass = this._hass;
      dialog.append(this._timeline);
      await drawerReady(dialog);
      if (!current()) return;
      showDrawer(dialog, close);
    } catch {
      if (current()) {
        this._timeline?.remove();
        this._status.textContent =
          "Activity couldn’t load. Refresh Home Assistant and try again.";
        this._status.hidden = false;
      }
    } finally {
      if (this._opening === ticket) this._opening = null;
    }
  }
  connectedCallback() {
    for (
      let root = this.getRootNode();
      root instanceof ShadowRoot;
      root = root.host.getRootNode()
    ) {
      if (root.host.localName !== "hui-sections-view") continue;
      this.sectionGap = element("link");
      this.sectionGap.rel = "stylesheet";
      this.sectionGap.href = asset(
        "dashboard/styles/theme/sections-gutters.css",
      );
      root.append(this.sectionGap);
      break;
    }
  }
  disconnectedCallback() {
    this._opening = null;
    if (this._dialog?.open) this._dialog.close();
    this.sectionGap?.remove();
    this._timeline?.remove();
  }
  getCardSize() {
    return 2;
  }
}
if (!customElements.get("harborline-ui-security-navigation"))
  customElements.define(
    "harborline-ui-security-navigation",
    NavySecurityNavigation,
  );

type TimelineElement = LovelaceCard;
