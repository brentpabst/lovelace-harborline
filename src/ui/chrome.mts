import { translate } from "../localization/locale.mjs";
import { trackHarborlineInput } from "./input-focus.mjs";
import { escapeHtml as escape } from "./markup.mjs";
const css = new URL("../styles/theme.css", import.meta.url).href;
const rootStyles = new WeakMap<ParentNode, HTMLLinkElement>();
export const styles = (root: ParentNode): HTMLLinkElement | undefined => {
  if (!root || typeof root.append !== "function") return;
  if (typeof ShadowRoot !== "undefined" && root instanceof ShadowRoot)
    trackHarborlineInput(root);
  const existing = rootStyles.get(root);
  if (existing?.parentNode === root) return existing;
  const link = Object.assign(document.createElement("link"), {
    rel: "stylesheet",
    href: css,
  });
  link.dataset.harborlineSystemStyle = "";
  root.append(link);
  rootStyles.set(root, link);
  return link;
};

export type CardActivation = "button" | "header" | "card";
export type CardInset = "inset" | "full-bleed";
export type CardHeaderDensity = "compact" | "roomy";
export interface CardShellOptions {
  className?: string;
  label?: string;
  variant?: "standard" | "hero" | "media" | "pill";
  activation?: CardActivation;
  inset?: CardInset;
  headerDensity?: CardHeaderDensity;
  header?: string;
  leading?: string;
  data?: Record<`data-${string}`, string>;
}

function cardShellOpening({
  className = "",
  label,
  variant = "standard",
  activation = "button",
  inset = variant === "media" ? "full-bleed" : "inset",
  headerDensity = "compact",
  data = {},
}: CardShellOptions): string {
  const names = [className, activation === "card" ? "card-surface" : ""]
    .filter(Boolean)
    .join(" ");
  return (
    '<ha-card data-harborline-card data-harborline-surface="' +
    variant +
    '" data-harborline-activation="' +
    activation +
    '" data-harborline-inset="' +
    inset +
    '" data-harborline-header-density="' +
    headerDensity +
    '"' +
    (names ? ' class="' + escape(names) + '"' : "") +
    (label ? ' aria-label="' + escape(label) + '"' : "") +
    Object.entries(data)
      .map(([key, value]) => " " + key + '="' + escape(value) + '"')
      .join("") +
    ">"
  );
}

// Each feature supplies its trusted content; both rendering paths use one native shell and slot order.
export function renderCardShell(
  options: CardShellOptions,
  content: string,
): string {
  return (
    cardShellOpening(options) +
    (options.leading ?? "") +
    (options.header ?? "") +
    "<div data-harborline-card-content>" +
    content +
    "</div></ha-card>"
  );
}
export function createCardShell(options: CardShellOptions = {}): HTMLElement {
  const template = document.createElement("template");
  template.innerHTML = cardShellOpening(options) + "</ha-card>";
  return template.content.firstElementChild as HTMLElement;
}
export function cardContent(): HTMLDivElement {
  const content = document.createElement("div");
  content.dataset.harborlineCardContent = "";
  return content;
}
export function mountCardShell(
  shell: HTMLElement,
  options: {
    header?: HTMLElement | null;
    content: Node[] | HTMLDivElement;
    leading?: Node[];
    activation?: CardActivation;
    inset?: CardInset;
  },
): void {
  const content = Array.isArray(options.content)
    ? cardContent()
    : options.content;
  if (Array.isArray(options.content)) content.append(...options.content);
  content.dataset.harborlineCardContent = "";
  if (options.inset) shell.dataset.harborlineInset = options.inset;
  const activation = options.activation ?? "button";
  shell.dataset.harborlineActivation = activation;
  shell.classList.toggle("card-surface", activation === "card");
  shell.replaceChildren(
    ...(options.leading ?? []),
    ...(options.header ? [options.header] : []),
    content,
  );
}
export const cardChevron =
  '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>';

interface CardDetails {
  key?: string;
  label: string;
  popup?: boolean;
  showChevron?: boolean;
}
function renderCardTrigger(
  { key, label, popup = true, showChevron = true }: CardDetails,
  titleText?: string,
): string {
  return (
    '<button type="button" class="' +
    (titleText ? "card-header__title-action" : "card-surface__trigger") +
    '" data-harborline-action' +
    (key ? ' data-action="' + escape(key) + '"' : "") +
    (!titleText && !showChevron ? " data-harborline-action-text" : "") +
    (titleText ? "" : ' aria-label="' + escape(label) + '"') +
    (popup ? ' aria-haspopup="dialog"' : "") +
    ">" +
    (titleText
      ? escape(titleText)
      : showChevron
        ? cardChevron
        : escape(label)) +
    "</button>"
  );
}
type IconMarkup = (name: string) => string;
interface ActionOwner {
  action(action: string, html: string, css: string, disabled?: boolean): string;
}
export interface HeaderOptions {
  title?: string | null;
  subtitle?: string;
  icon?: string;
  kind?: "section" | "eyebrow";
  action?: string | null;
  actionLabel?: string;
  disabled?: boolean;
  popup?: boolean;
  showChevron?: boolean;
}
interface PillOptions {
  title: string;
  titleVisual?: string | null;
  subtitle?: string;
  glyph: string;
  tone?: string;
  alert?: string;
  alertLabel?: string;
  disabled?: boolean;
}
interface ChoiceOptions {
  value: string | number;
  label: string;
  selected?: boolean;
  kind?: string;
  className?: string;
}

/** Canonical semantic header. DOM and template users share markup, typography and one action. */
function renderCardHeader(
  { title, icon, subtitle, kind = "section" }: HeaderOptions,
  details?: CardDetails,
): string {
  const h = kind === "eyebrow" ? "h3" : "h2";
  const titleAction = Boolean(title?.trim() && details?.showChevron === false);
  const titleMarkup = title?.trim()
    ? "<" +
      h +
      ' class="card-header__title" data-harborline-title="' +
      kind +
      '">' +
      (titleAction && details
        ? renderCardTrigger(details, title)
        : escape(title)) +
      "</" +
      h +
      ">"
    : "";
  const glyph = icon?.trim()
    ? '<ha-icon class="card-header__icon" icon="' +
      escape(icon) +
      '" aria-hidden="true"></ha-icon>'
    : "";
  const description =
    titleMarkup || subtitle
      ? '<div class="card-header__copy">' +
        titleMarkup +
        (subtitle
          ? '<p class="card-header__subtitle">' + escape(subtitle) + "</p>"
          : "") +
        "</div>"
      : "";
  if (!glyph && !description && !details) return "";
  return (
    '<header data-harborline-pattern="card-header">' +
    (glyph || description
      ? '<div class="card-header__identity">' + glyph + description + "</div>"
      : "") +
    (details && !titleAction ? renderCardTrigger(details) : "") +
    "</header>"
  );
}

export function cardHeader(options: HeaderOptions = {}): string {
  const { action, actionLabel, disabled, popup, showChevron } = options;
  return renderCardHeader(
    options,
    action && actionLabel?.trim() && !disabled
      ? { key: action, label: actionLabel, popup, showChevron }
      : undefined,
  );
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
    disabled = false,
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
  const arrow = disabled
    ? ""
    : '<span class="home-pill-arrow" aria-hidden="true">' +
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
    disabled,
  );
}
export function drawer(
  dialog: HTMLDialogElement,
  enabled: boolean,
  dark: boolean | undefined,
  attachShared: (root: ShadowRoot) => boolean,
  locale = "en-US",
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
  const existing = dialog.querySelector(":scope > .harborline-drawer-top");
  if (existing) {
    existing
      .querySelector(".harborline-drawer-dismiss")
      ?.setAttribute("aria-label", translate(locale, "drawer.closeDetails"));
    return;
  }
  const row = document.createElement("div");
  row.className = "harborline-drawer-top";
  const close = document.createElement("button");
  close.type = "button";
  close.className = "harborline-drawer-dismiss";
  close.setAttribute("aria-label", translate(locale, "drawer.closeDetails"));
  close.textContent = "×";
  close.onclick = () => dialog.close();
  row.append(close);
  dialog.prepend(row);
}

const interactive =
  'a[href], button, input, select, textarea, label, summary, audio[controls], video[controls], [contenteditable]:not([contenteditable="false"]), [role="button"], [role="link"], [role="switch"], [role="slider"], [role="checkbox"], [role="radio"], [role="combobox"], [role="menuitem"], [role="tab"], [tabindex]:not([tabindex="-1"]), [data-harborline-stop-surface]';
const clickRoots = new WeakSet<ShadowRoot>();

/** One real focusable button controls the action; pointer clicks can delegate from its own shell. */
export function registerCardShellInteraction(root: ShadowRoot): void {
  if (clickRoots.has(root)) return;
  clickRoots.add(root);
  const bound = new WeakSet<HTMLElement>();
  const onSurfaceClick = (event: Event) => {
    if (
      !(event instanceof MouseEvent) ||
      event.defaultPrevented ||
      event.button !== 0
    )
      return;
    const path = event.composedPath();
    const index = path.findIndex(
      (node) => node instanceof HTMLElement && node.matches("ha-card"),
    );
    if (index < 0) return;
    const shell = path[index] as HTMLElement;
    if (
      shell !== event.currentTarget ||
      !shell.hasAttribute("data-harborline-card") ||
      shell.getRootNode() !== root
    )
      return;
    const activation = shell.dataset.harborlineActivation;
    if (activation !== "card" && activation !== "header") return;
    const header = shell.querySelector(
      ':scope > [data-harborline-pattern="card-header"]',
    );
    if (!header || (activation === "header" && !path.includes(header))) return;
    if (
      path
        .slice(0, index)
        .some((node) => node instanceof Element && node.matches(interactive))
    )
      return;
    const trigger = header.querySelector<HTMLButtonElement>(
      "button[data-harborline-action]:enabled",
    );
    trigger?.click();
  };
  // A listener on the shadow root alone does not make a non-interactive
  // surface tappable in touch WebKit; it can emit pointer/touch events but
  // never a click. Bind to each actual owned surface instead. Keep the
  // real button as the single keyboard/AT action and all nested guards.
  const bind = () => {
    for (const shell of root.querySelectorAll<HTMLElement>(
      'ha-card[data-harborline-card][data-harborline-activation="card"], ha-card[data-harborline-card][data-harborline-activation="header"]',
    )) {
      if (bound.has(shell)) continue;
      bound.add(shell);
      shell.addEventListener("click", onSurfaceClick);
    }
  };
  new MutationObserver(bind).observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["data-harborline-activation"],
  });
  bind();
}

const observed = new WeakSet<ShadowRoot>();
export function connect(
  host: HTMLElement,
  root: ShadowRoot,
  cardPattern = "standard",
): void {
  if (!root || observed.has(root)) return;
  observed.add(root);
  registerCardShellInteraction(root);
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

export interface CardHeaderOptions extends HeaderOptions {
  detailsLabel?: string;
  detailPopup?: boolean;
  showChevron?: boolean;
  onDetails?: (event: MouseEvent) => void;
}
export function makeCardHeader({
  detailsLabel,
  detailPopup,
  showChevron,
  onDetails,
  ...options
}: CardHeaderOptions): HTMLElement | null {
  const template = document.createElement("template");
  const label =
    detailsLabel?.trim() ||
    (options.title?.trim()
      ? "Open " + options.title + " details"
      : "Open details");
  template.innerHTML = renderCardHeader(
    options,
    onDetails && !options.disabled
      ? { label, popup: detailPopup, showChevron }
      : undefined,
  );
  const header = template.content.firstElementChild as HTMLElement | null;
  if (onDetails && !options.disabled)
    header
      ?.querySelector<HTMLButtonElement>("[data-harborline-action]")
      ?.addEventListener("click", onDetails);
  return header;
}
