import { escapeHtml as escape } from "./markup.mjs";
const css = new URL("../styles/theme.css", import.meta.url).href;
const rootStyles = new WeakMap<ParentNode, HTMLLinkElement>();
export const styles = (root: ParentNode): HTMLLinkElement | undefined => {
  if (!root || typeof root.append !== "function") return;
  if (rootStyles.has(root) && rootStyles.get(root).parentNode === root)
    return rootStyles.get(root);
  const link = Object.assign(document.createElement("link"), {
    rel: "stylesheet",
    href: css,
  });
  link.dataset.harborlineSystemStyle = "";
  root.append(link);
  rootStyles.set(root, link);
  return link;
};
export interface CardShellOptions {
  className?: string;
  label?: string;
  variant?: "standard" | "hero" | "media";
  opensOnClick?: boolean;
  data?: Record<`data-${string}`, string>;
}
function cardShellOpening({
  className = "",
  label,
  variant = "standard",
  opensOnClick = false,
  data = {},
}: CardShellOptions): string {
  return `<ha-card data-harborline-card data-harborline-surface="${variant}" class="${escape(className)}${opensOnClick ? " card-surface" : ""}"${label ? ` aria-label="${escape(label)}"` : ""}${Object.entries(
    data,
  )
    .map(([k, value]) => ` ${k}="${escape(value)}"`)
    .join("")}>`;
}
// Feature renderers own the content. Both template and DOM callers use the same native shell.
export function renderCardShell(
  options: CardShellOptions,
  content: string,
): string {
  return cardShellOpening(options) + content + "</ha-card>";
}
export function createCardShell(options: CardShellOptions): HTMLElement {
  const template = document.createElement("template");
  template.innerHTML = renderCardShell(options, "");
  return template.content.firstElementChild as HTMLElement;
}
export const cardChevron =
  '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>';
export function cardTrigger(label: string, action?: string): string {
  return `<button type="button" class="card-surface__trigger"${action ? ` data-action="${escape(action)}"` : ""} aria-label="${escape(label)}" aria-haspopup="dialog">${cardChevron}</button>`;
}
type IconMarkup = (name: string) => string;
interface ActionOwner {
  action(action: string, html: string, css: string, disabled?: boolean): string;
}
interface HeaderOptions {
  title?: string | null;
  subtitle?: string;
  kind?: string;
  action?: string | null;
  actionLabel?: string;
  disabled?: boolean;
  wholeCard?: boolean;
}
interface PillOptions {
  title: string;
  titleVisual?: string | null;
  subtitle?: string;
  glyph: string;
  tone?: string;
  alert?: string;
  alertLabel?: string;
}
interface ChoiceOptions {
  value: string | number;
  label: string;
  selected?: boolean;
  kind?: string;
  className?: string;
}

// Markup slots here accept only the existing trusted renderer's icon/label fragments.
export function cardHeader(
  owner: ActionOwner,
  {
    title,
    subtitle,
    kind = "section",
    action,
    actionLabel,
    disabled = false,
    wholeCard = false,
  }: HeaderOptions = {},
  icon?: IconMarkup,
): string {
  const role = kind === "eyebrow" ? "eyebrow" : "section",
    h = role === "eyebrow" ? "h3" : "h2";
  const titleMarkup = title
    ? `<${h} class="${role === "eyebrow" ? "eyebrow " : ""}card-header__title card-header__title--${role}" data-harborline-title="${role}">${escape(title)}</${h}>`
    : "";
  const button =
    action && actionLabel
      ? wholeCard && !disabled
        ? cardTrigger(actionLabel, action)
        : owner.action(
            action,
            `${escape(actionLabel)} ${icon("arrow")}`,
            "link card-header__link",
            disabled,
          )
      : "";
  const description =
    subtitle && titleMarkup
      ? `<div>${titleMarkup}<p class="micro">${escape(subtitle)}</p></div>`
      : titleMarkup;
  return description || button
    ? `<header data-harborline-pattern="card-header">${description}${button}</header>`
    : "";
}
export function pill(
  owner: ActionOwner,
  action: string,
  {
    title,
    titleVisual = null,
    subtitle = "",
    glyph,
    tone = "",
    alert = "",
    alertLabel = "",
  }: PillOptions,
  icon: IconMarkup,
): string {
  const copy =
    '<span class="home-pill-copy"><strong class="home-pill-title">' +
    (titleVisual ?? escape(title)) +
    "</strong>" +
    (subtitle
      ? '<small class="home-pill-subtitle ' +
        escape(tone) +
        '">' +
        escape(subtitle) +
        "</small>"
      : "") +
    "</span>";
  const badge = alert
    ? '<span class="home-pill-alert" aria-label="' +
      escape(alertLabel) +
      '">' +
      alert +
      "</span>"
    : "";
  const arrow =
    '<span class="home-pill-arrow" aria-hidden="true">' +
    icon("chevron") +
    "</span>";
  return owner.action(
    action,
    '<span class="home-pill-icon" aria-hidden="true">' +
      glyph +
      "</span>" +
      copy +
      badge +
      arrow,
    "pill home-status-pill",
  );
}
export function drawer(
  dialog: HTMLDialogElement,
  enabled: boolean,
  dark: boolean | undefined,
  attachShared: (root: ShadowRoot) => boolean,
): void {
  const active = Boolean(enabled);
  dialog.classList.toggle("harborline-detail-drawer", active);
  if (!active) {
    dialog.querySelector(":scope > .harborline-drawer-top")?.remove();
    return;
  }
  if (typeof dark === "boolean")
    dialog.dataset.harborlinePalette = dark ? "dark" : "light";
  styles(dialog.getRootNode() as ShadowRoot);
  if (!attachShared(dialog.getRootNode() as ShadowRoot)) return;
  if (dialog.querySelector(":scope > .harborline-drawer-top")) return;
  const row = document.createElement("div");
  row.className = "harborline-drawer-top";
  const close = document.createElement("button");
  close.type = "button";
  close.className = "harborline-drawer-dismiss";
  close.setAttribute("aria-label", "Close details");
  close.textContent = "×";
  close.onclick = () => dialog.close();
  row.append(close);
  dialog.prepend(row);
}

const observed = new WeakSet<ShadowRoot>();
export function connect(
  host: HTMLElement,
  root: ShadowRoot,
  cardPattern = "standard",
): void {
  if (!root || observed.has(root)) return;
  observed.add(root);
  queueMicrotask(() => {
    host.dataset.harborlineSystem = cardPattern;
  });
  const apply = () => {
    styles(root);
    for (const el of root.querySelectorAll("h1"))
      el.dataset.harborlineTitle = "page";
    for (const [selector, name] of [
      [".home-status-pill", "pill"],
      [".wx-alert-banner, .alert-banner", "alert-banner"],
      [".cycle-fact, .wx-metric, .desk-climate-reading", "metric"],
      [
        ".cycle-countdown-bar, .sheet-timebar, .track, .sheet-timeline",
        "progress",
      ],
      ["[role=tooltip], .wx-mini, svg[role=img]", "trend"],
      ["[data-harborline-cycle-title],ha-card.shell h2,h2.card-title", "title"],
    ])
      for (const e of root.querySelectorAll<HTMLElement | SVGElement>(selector))
        e.dataset.harborlinePattern = name;
  };
  new MutationObserver(apply).observe(root, { childList: true, subtree: true });
  apply();
}

/** Presentation only; the owning feature still decides which action is valid. */
export function choiceButton({
  value,
  label,
  selected = false,
  kind = "action",
  className = "",
}: ChoiceOptions): string {
  const attr = kind === "filter" ? "data-filter" : "data-action";
  const css = className ? ' class="' + escape(className) + '"' : "";
  return (
    '<button type="button" ' +
    attr +
    '="' +
    escape(value) +
    '"' +
    css +
    ' data-harborline-pattern="choice" aria-pressed="' +
    String(Boolean(selected)) +
    '">' +
    escape(label) +
    "</button>"
  );
}

/** Walk an element and each enclosing shadow host without leaving the rendered view. */
export function* composedElements(start: Element): IterableIterator<Element> {
  for (
    let node: Element | undefined = start;
    node;
    node = (node.getRootNode() as ShadowRoot)?.host
  ) {
    yield node;
  }
}

const cardShellStyles = new URL("../styles/card-shell.css", import.meta.url);
export const sharedStylesheet = (): HTMLLinkElement => {
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = cardShellStyles.href;
  return link;
};
interface CardHeaderOptions {
  title: string;
  tone?: "compact";
  showChevron?: boolean;
  detailPopup?: boolean;
  icon?: string;
  onDetails?: (event: MouseEvent) => void;
}
export function makeCardHeader({
  title,
  icon,
  tone,
  showChevron = true,
  detailPopup = true,
  onDetails,
}: CardHeaderOptions): HTMLElement {
  const header = document.createElement("header");
  header.className = "card-head harborline-card-header";
  if (tone) header.dataset.headerTone = tone;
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
  if (onDetails && !showChevron) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "harborline-card-title-trigger";
    button.textContent = title;
    if (detailPopup) button.setAttribute("aria-haspopup", "dialog");
    button.addEventListener("click", onDetails);
    heading.append(button);
  } else {
    heading.textContent = title;
  }
  name.append(heading);
  header.append(name);
  if (onDetails && showChevron) {
    const template = document.createElement("template");
    template.innerHTML = cardTrigger(`Open ${title} details`);
    const detail = template.content.firstElementChild as HTMLButtonElement;
    if (!detailPopup) detail.removeAttribute("aria-haspopup");
    detail.addEventListener("click", onDetails);
    header.append(detail);
  }
  return header;
}
