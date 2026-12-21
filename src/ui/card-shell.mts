import { sharedStylesheet } from "./chrome.mjs";

class HarborlinePageHeading extends HTMLElement {
  declare header: HTMLElement;
  declare h1: HTMLHeadingElement;
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.header = document.createElement("header");
    this.header.className = "harborline-page-heading";
    this.h1 = document.createElement("h1");
    this.header.append(this.h1);
    this.shadowRoot.append(sharedStylesheet(), this.header);
  }
  setConfig(config: { title?: string }) {
    this.h1.textContent = config.title || "Dashboard";
  }
  getCardSize() {
    return 1;
  }
}
if (!customElements.get("harborline-page-heading"))
  customElements.define("harborline-page-heading", HarborlinePageHeading);
