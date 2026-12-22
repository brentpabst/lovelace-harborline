import {
  actionCardFields,
  form,
  section,
  normalizedEditor,
  timelineRangeAdapter,
} from "../ui/editor-schema.mjs";
import { describeActivitySlot } from "./security-device-roles.mjs";
import type { HomeAssistant } from "../types.js";
import {
  ActivityDrawerLauncher,
  isActivityConfig,
} from "../ui/activity-drawer-launcher.mjs";
import { connect } from "../ui/chrome.mjs";
import { attachSectionsSpacing } from "../ui/assets.mjs";

// Keep the original frame for existing presentation: security configurations.
const layoutStyles = [
  ":host{display:block;min-width:0;color:var(--primary-text-color)}",
  "header{padding:8px 2px 4px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}",
  "h1{margin:0;font:400 clamp(44px,5vw,70px)/1.05 var(--harborline-font-display,'Libre Baskerville',Georgia,serif);letter-spacing:-.035em}",
  "header .activity-trigger{min-height:44px;white-space:nowrap}",
  ".launch-status{margin:4px 0;color:var(--secondary-text-color);font:inherit}",
  "@media(max-width:700px){header{padding-block:4px 0}}",
].join("\n");

class NavySecurityNavigation extends HTMLElement {
  #launcher?: ActivityDrawerLauncher;
  #hass?: HomeAssistant;
  #sectionGap?: () => void;

  static getConfigForm() {
    return form([section("activity", "Recent activity", actionCardFields())]);
  }
  static getEditorAdapters() {
    return [timelineRangeAdapter(["activity", "range_hours"])];
  }
  static getDeviceEditorOptions() {
    return {
      describe: (config: Record<string, unknown>, hass?: HomeAssistant) =>
        describeActivitySlot(config.activity, hass),
    };
  }
  static getConfigElement() {
    return normalizedEditor(
      this.getConfigForm(),
      this.getEditorAdapters(),
      this.getDeviceEditorOptions(),
    );
  }
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    connect(this, this.shadowRoot);
  }

  setConfig(config: { activity?: Record<string, unknown> }) {
    this.#launcher?.disconnect();
    this.#launcher = undefined;
    const style = document.createElement("style");
    style.textContent = layoutStyles;
    const head = document.createElement("header");
    const title = document.createElement("h1");
    title.textContent = "Security";
    head.append(title);
    if (!isActivityConfig(config.activity)) {
      this.shadowRoot.replaceChildren(style, head);
      return;
    }

    const launcher = (this.#launcher = new ActivityDrawerLauncher(
      this,
      config.activity,
    ));
    if (this.#hass) launcher.hass = this.#hass;
    head.append(launcher.trigger);
    this.shadowRoot.replaceChildren(
      style,
      head,
      launcher.status,
      launcher.dialog,
    );
  }

  get hass() {
    return this.#hass;
  }

  set hass(hass: HomeAssistant) {
    this.#hass = hass;
    if (this.#launcher) this.#launcher.hass = hass;
  }

  connectedCallback() {
    this.#sectionGap = attachSectionsSpacing(this);
  }

  disconnectedCallback() {
    this.#launcher?.disconnect();
    this.#sectionGap?.();
    this.#sectionGap = undefined;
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

window.customCards ??= [];
if (
  !window.customCards.some(
    ({ type }) => type === "harborline-ui-security-navigation",
  )
) {
  window.customCards.push({
    type: "harborline-ui-security-navigation",
    name: "Navy Security · Page heading",
    description: "Security heading with an optional recent-activity drawer.",
    preview: true,
  });
}
