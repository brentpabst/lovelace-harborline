import { cardTrigger } from "./chrome.mjs";
const css = new URL("../styles/card-shell.css",import.meta.url);
export const sharedStylesheet = (): HTMLLinkElement => {
  const link=document.createElement("link");link.rel="stylesheet";link.href=css.href;
  return link;
};
interface CardHeaderOptions {
  title: string;
  icon?: string;
  onDetails?: (event: MouseEvent) => void;
}
export function makeCardHeader({title,icon,onDetails}: CardHeaderOptions): HTMLElement {
  const header=document.createElement("header");header.className="card-head harborline-card-header";
  const name=document.createElement("div");name.className="name";
  if(icon){const glyph=document.createElement("ha-icon");glyph.className="appliance-icon";glyph.setAttribute("icon",icon);glyph.setAttribute("aria-hidden","true");name.append(glyph);}
  const heading=document.createElement("h2");heading.className="card-title";heading.textContent=title;name.append(heading);header.append(name);
  if(onDetails){const template=document.createElement("template");template.innerHTML=cardTrigger(`Open ${title} details`);const detail=template.content.firstElementChild as HTMLButtonElement;detail.addEventListener("click",onDetails);header.append(detail);}
  return header;
}
class HarborlinePageHeading extends HTMLElement {
  declare header: HTMLElement;
  declare h1: HTMLHeadingElement;
  constructor(){super();this.attachShadow({mode:"open"});this.header=document.createElement("header");this.header.className="harborline-page-heading";this.h1=document.createElement("h1");this.header.append(this.h1);this.shadowRoot.append(sharedStylesheet(),this.header);}
  setConfig(config: { title?: string }){this.h1.textContent=config.title||"Dashboard";}
  getCardSize(){return 1;}
}
if(!customElements.get("harborline-page-heading"))customElements.define("harborline-page-heading",HarborlinePageHeading);
