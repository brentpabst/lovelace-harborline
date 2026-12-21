import { cardTrigger } from "./chrome.mjs";
export { sharedStylesheet } from "./page-heading.mjs";
interface CardHeaderOptions {
  title: string;
  icon?: string;
  onDetails?: (event: MouseEvent) => void;
}
export function makeCardHeader({
  title,
  icon,
  onDetails,
}: CardHeaderOptions): HTMLElement {
  const header = document.createElement("header");
  header.className = "card-head harborline-card-header";
  const name = document.createElement("div");
  name.className = "name";
  if (icon) {
    const glyph = document.createElement("ha-icon");
    glyph.className = "appliance-icon";
    glyph.setAttribute("icon", icon);
    glyph.setAttribute("aria-hidden", "true");
    name.append(glyph);
  }
  const heading = document.createElement("h2");
  heading.className = "card-title";
  heading.textContent = title;
  name.append(heading);
  header.append(name);
  if (onDetails) {
    const template = document.createElement("template");
    template.innerHTML = cardTrigger(`Open ${title} details`);
    const detail = template.content.firstElementChild as HTMLButtonElement;
    detail.addEventListener("click", onDetails);
    header.append(detail);
  }
  return header;
}
