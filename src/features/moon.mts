import { form, text } from "../ui/editor-schema.mjs";
import { escapeHtml as h } from "../ui/markup.mjs";
import { renderCardShell } from "../ui/chrome.mjs";
import { HarborlineCard } from "../ui/lovelace-card.mjs";
import { moonReading, moonSilhouette } from "./moon-reading.mjs";

class HarborlineMoon extends HarborlineCard {
  static stylesheet = "__HARBORLINE_CSS__moon-01.css__";
  static cardSurface = true;
  static rows = 2;
  private refresh?: ReturnType<typeof setInterval>;
  static getConfigForm() {
    return form([text("title")]);
  }
  static getStubConfig() {
    return { title: "Moon" };
  }
  connectedCallback() {
    super.connectedCallback();
    this.refresh ??= setInterval(() => this.update(), 60_000);
  }
  disconnectedCallback() {
    clearInterval(this.refresh);
    this.refresh = undefined;
    super.disconnectedCallback();
  }
  render() {
    const title = this.cfg.title || "Moon";
    const moon = moonReading(new Date());
    const latitude = (this.hass?.config as { latitude?: number } | undefined)
      ?.latitude;
    return renderCardShell(
      {
        className: "card moon-card",
        label: title,
        header: this.cardHeader({ title, kind: "eyebrow" }),
      },
      moon
        ? `<div class="moon-body"><svg class="moon-disk" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24" class="moon-shadow"/><path class="moon-lit" d="${moonSilhouette(moon, latitude)}"/><circle cx="26" cy="26" r="24" class="moon-outline"/></svg><div class="moon-copy"><strong>${h(moon.name)}</strong><span>${moon.percent}% illuminated</span></div></div>`
        : '<div class="moon-body">Moon information unavailable</div>',
    );
  }
}
const tag = "harborline-moon";
if (!customElements.get(tag)) customElements.define(tag, HarborlineMoon);
window.customCards ??= [];
if (!window.customCards.some((card) => card.type === tag))
  window.customCards.push({
    type: tag,
    name: "Harborline Moon",
    description:
      "Compact lunar phase and approximate illumination calculated locally.",
    preview: true,
  });
