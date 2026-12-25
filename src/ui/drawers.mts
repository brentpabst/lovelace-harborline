import { translate } from "../localization/locale.mjs";
import type { TranslationKey } from "../localization/catalogs.mjs";
import { drawer } from "./chrome.mjs";
const harborlineDrawerStylesheet = new URL(
  "../styles/drawers.css",
  import.meta.url,
).href;
export function attachHarborlineSharedStyle(root: ShadowRoot): boolean {
  if (root.querySelector("link[data-harborline-drawer-style]")) return true;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = harborlineDrawerStylesheet;
  link.setAttribute("data-harborline-drawer-style", "");
  root.append(link);
  return true;
}
export function attachHarborlineCardType(root: ShadowRoot): void {
  if (!root?.host?.isConnected) return;
  root.host.setAttribute("data-harborline-card-type", "");
  const apply = () => {
    if (root.host.isConnected) attachHarborlineSharedStyle(root);
  };
  if (!attachHarborlineSharedStyle(root)) setTimeout(apply, 500);
}
// Harborline-only first paint guard: wait for already-requested styles, never gate the HA shell.
const layoutGateRecords = new WeakMap<ShadowRoot, { ready: boolean }>();
export function mobileLayoutReady(
  root: ShadowRoot,
  repaint: () => void,
): boolean {
  if (!root?.host?.isConnected || !matchMedia("(max-width:700px)").matches)
    return true;
  const saved = layoutGateRecords.get(root);
  if (saved) return saved.ready;
  const record = { ready: false };
  layoutGateRecords.set(root, record);
  const host = root.host;
  host.setAttribute("data-harborline-layout-pending", "");
  host.setAttribute("aria-busy", "true");
  const finish = () => {
    if (record.ready) return;
    record.ready = true;
    clearTimeout(timer);
    host.removeAttribute("data-harborline-layout-pending");
    host.removeAttribute("aria-busy");
    if (host.isConnected) repaint();
  };
  // On failed or slow networks, show the live content rather than holding the view forever.
  const timer = setTimeout(finish, 850);
  const awaitLink = (link: HTMLLinkElement): Promise<void> => {
    if (!link.href || link.sheet) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const settled = () => {
        link.removeEventListener("load", settled);
        link.removeEventListener("error", settled);
        resolve();
      };
      link.addEventListener("load", settled, { once: true });
      link.addEventListener("error", settled, { once: true });
      if (link.sheet) settled();
    });
  };
  attachHarborlineCardType(root);
  // Defer one turn for related shadow assets to enter the DOM before taking the snapshot.
  queueMicrotask(() => {
    const critical = [
      ...root.querySelectorAll<HTMLLinkElement>('link[rel~="stylesheet"]'),
    ];
    Promise.all(critical.map(awaitLink))
      // Wait only for fonts chosen by the active theme, bounded by the gate deadline.
      .then(() => document.fonts?.ready)
      .then(() => {
        if (document.hidden) finish();
        else requestAnimationFrame(() => requestAnimationFrame(finish));
      }, finish);
  });
  return false;
}

type BackdropDismissal = "outside" | "surface" | false;

interface DrawerLifecycle {
  backdrop?: BackdropDismissal | (() => BackdropDismissal);
  /** Clean up this open session and return its current focus target, if any. */
  onClose: () => HTMLElement | null | undefined | void;
}

/** Bind once per dialog. Native Escape/cancel handling is left intact. */
export function bindDrawerLifecycle(
  dialog: HTMLDialogElement,
  options: DrawerLifecycle,
) {
  dialog.addEventListener("close", () => {
    // Ignore a queued close event if this same dialog has already reopened.
    if (!dialog.open) {
      releaseDrawerGestures(dialog);
      focusDrawerControl(options.onClose());
    }
  });
  if (!options.backdrop) return;
  dialog.addEventListener("click", (event) => {
    if (!dialog.open || event.target !== dialog) return;
    const mode =
      typeof options.backdrop === "function"
        ? options.backdrop()
        : options.backdrop;
    if (!mode) return;
    if (mode === "outside") {
      const { left, top, right, bottom } = dialog.getBoundingClientRect();
      if (
        event.clientX >= left &&
        event.clientX <= right &&
        event.clientY >= top &&
        event.clientY <= bottom
      )
        return;
    }
    dialog.close();
  });
}

export function focusDrawerControl(
  target: HTMLElement | null | undefined | void,
) {
  if (target && target.isConnected) target.focus({ preventScroll: true });
}

/** Use native initial focus unless the caller has a named dismiss control. */
export function showDrawer(
  dialog: HTMLDialogElement,
  initialFocus?: HTMLElement | null,
): boolean {
  if (dialog.open || !dialog.isConnected) return false;
  dialog.showModal();
  containDrawerGestures(dialog);
  focusDrawerControl(initialFocus);
  return true;
}

// Some drawers load detail-specific CSS on their first open (notably the scoreboard).
export const drawerReady = async (dialog: HTMLDialogElement): Promise<void> => {
  if (!dialog.classList.contains("harborline-detail-drawer")) return;
  const links = [
    ...(dialog.getRootNode() as ShadowRoot).querySelectorAll<HTMLLinkElement>(
      'link[rel~="stylesheet"]',
    ),
  ].filter((link) => link.href && !link.sheet);
  if (!links.length) return;
  const abort = new AbortController();
  let deadline: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.all(
      links.map(
        (link) =>
          new Promise<Event | void>((resolve) => {
            link.addEventListener("load", resolve, {
              once: true,
              signal: abort.signal,
            });
            link.addEventListener("error", resolve, {
              once: true,
              signal: abort.signal,
            });
            if (link.sheet) resolve();
          }),
      ),
    ),
    new Promise<void>((resolve) => {
      deadline = setTimeout(resolve, 450);
    }),
  ]);
  clearTimeout(deadline);
  abort.abort();
};

type DrawerGestures = {
  dialogs: Set<HTMLDialogElement>;
  abort: AbortController;
};
const drawerGestures = new WeakMap<Document, DrawerGestures>();

function releaseDrawerGestures(dialog: HTMLDialogElement) {
  const owner = dialog.ownerDocument;
  const scope = drawerGestures.get(owner);
  if (!scope) return;
  scope.dialogs.delete(dialog);
  if (scope.dialogs.size) return;
  scope.abort.abort();
  drawerGestures.delete(owner);
}

/** A modal makes the rest inert for input, but may still send backdrop wheel
 * gestures to the viewport. Guard only the active drawer without changing
 * document overflow, scrollbar width, or native keyboard behavior. */
function containDrawerGestures(dialog: HTMLDialogElement) {
  const managed = (item: HTMLDialogElement) =>
    item.hasAttribute("data-harborline-drawer-scroll");
  if (!managed(dialog)) return;
  const owner = dialog.ownerDocument;
  let scope = drawerGestures.get(owner);
  if (!scope) {
    const scopeForDocument: DrawerGestures = {
      dialogs: new Set(),
      abort: new AbortController(),
    };
    scope = scopeForDocument;
    drawerGestures.set(owner, scope);
    const keepScrollInBody = (event: WheelEvent | TouchEvent) => {
      // A removed view may leave a native dialog open only on its detached node.
      for (const item of scopeForDocument.dialogs)
        if (!item.isConnected || !item.open || !managed(item))
          releaseDrawerGestures(item);
      const top = Array.from(scopeForDocument.dialogs).at(-1);
      if (
        !top ||
        !event.cancelable ||
        (event.type === "wheel" && (event as WheelEvent).ctrlKey) ||
        (event.type === "touchmove" &&
          ((event as TouchEvent).touches?.length ?? 0) > 1)
      )
        return;
      const body = currentDrawerBody(top);
      const path = event.composedPath();
      if (
        body &&
        !path.includes(body) &&
        !path.some(
          (item) =>
            item instanceof HTMLDialogElement &&
            item !== top &&
            item.matches(":modal"),
        )
      )
        event.preventDefault();
    };
    const options = {
      capture: true,
      passive: false,
      signal: scope.abort.signal,
    };
    owner.addEventListener("wheel", keepScrollInBody, options);
    owner.addEventListener("touchmove", keepScrollInBody, options);
  }
  scope.dialogs.delete(dialog);
  scope.dialogs.add(dialog);
}

const drawerBodySelector = ":scope > [data-harborline-drawer-body]";

function currentDrawerBody(dialog: HTMLDialogElement) {
  return dialog.querySelector<HTMLElement>(drawerBodySelector);
}

/**
 * Keep one scroll owner inside the existing native dialog. A feature may mark
 * an existing content node; otherwise adopt its data without replacing controls.
 */
export function layoutDrawerBody(
  dialog: HTMLDialogElement,
  locale = "en-US",
): HTMLElement {
  let body = currentDrawerBody(dialog);
  if (!body) {
    body = document.createElement("div");
    body.dataset.harborlineDrawerBody = "";
    const header = dialog.querySelector(
      ":scope > .sheet-head, :scope > .harborline-drawer-top",
    );
    body.append(
      ...Array.from(dialog.childNodes).filter((node) => node !== header),
    );
    dialog.append(body);
  }
  dialog.dataset.harborlineDrawerScroll = "";
  body.tabIndex = 0;
  body.setAttribute("role", "region");
  body.setAttribute("aria-label", translate(locale, "drawer.content"));
  return body;
}

export function preserveDrawerPosition(
  dialog: HTMLDialogElement,
  update: () => void,
): void {
  const previous = currentDrawerBody(dialog);
  const scrollTop = previous?.scrollTop ?? 0;
  const focused = previous?.matches(":focus");
  update();
  const body = currentDrawerBody(dialog);
  if (body && scrollTop) body.scrollTop = scrollTop;
  if (focused) focusDrawerControl(body);
}

/* Reusable header for every Harborline detail drawer. */
export const makeDrawerHeader = (
  header: Element,
  icon: Node | null,
  title: Node,
  label: Node,
  close: Node,
): Element => {
  const copy = document.createElement("div");
  copy.append(title, label);
  header.classList.add("sheet-head");
  header.toggleAttribute("data-drawer-no-icon", !icon);
  header.replaceChildren(...(icon ? [icon] : []), copy, close);
  return header;
};
/** Only mount chrome for a requested or meaningful default HA icon. */
export function optionalDrawerIcon(value: unknown): HTMLElement | null {
  const name = typeof value === "string" ? value.trim() : "";
  if (!/^[a-z][a-z0-9_-]*:[a-z0-9][a-z0-9_-]*$/i.test(name)) return null;
  const icon = document.createElement("ha-icon");
  icon.className = "sheet-device";
  icon.setAttribute("icon", name);
  icon.setAttribute("aria-hidden", "true");
  return icon;
}

const detailDrawerKinds: Record<
  string,
  readonly [string | null, TranslationKey]
> = {
  "harborline-weather": [
    "mdi:weather-partly-cloudy",
    "drawer.currentConditions",
  ],
  "harborline-weather-alerts": [
    "mdi:weather-lightning",
    "drawer.weatherAlerts",
  ],
  "harborline-security-summary": [
    "mdi:shield-home-outline",
    "drawer.entryPoints",
  ],
  "harborline-team-scoreboard": ["mdi:hockey-sticks", "drawer.hockey"],
  "harborline-security-timeline": [null, "drawer.securityActivity"],
};
export const decorateDetailDrawer = (
  dialog: HTMLDialogElement,
  locale = "en-US",
): void => {
  if (!dialog.classList.contains("harborline-detail-drawer")) return;
  const kind =
    detailDrawerKinds[(dialog.getRootNode() as ShadowRoot)?.host?.localName];
  const top = dialog.querySelector(":scope > .harborline-drawer-top");
  const heading = dialog.querySelector(":scope > h2");
  const close = top?.querySelector(".harborline-drawer-dismiss");
  if (!kind || !heading || !close) return;
  const subtitle = dialog.querySelector(":scope > p.micro");
  const label = subtitle ?? document.createElement("p");
  label.classList.remove("micro");
  if (!subtitle) label.textContent = translate(locale, kind[1]);
  const icon = optionalDrawerIcon(kind[0]);
  close.classList.add("close-sheet");
  close.setAttribute("aria-label", translate(locale, "drawer.closeDetails"));
  top.classList.add("harborline-shared-drawer-head");
  makeDrawerHeader(top, icon, heading, label, close);
  dialog.dataset.harborlineSharedDrawer = "";
};

export function prepareHarborlineDrawer(
  dialog: HTMLDialogElement,
  enabled: boolean,
  dark?: boolean,
  locale = "en-US",
): void {
  drawer(dialog, enabled, dark, attachHarborlineSharedStyle, locale);
  if (!enabled) {
    delete dialog.dataset.harborlineDrawerScroll;
    delete dialog.dataset.harborlineSharedDrawer;
    releaseDrawerGestures(dialog);
    return;
  }
  decorateDetailDrawer(dialog, locale);
  if (dialog.hasAttribute("data-harborline-shared-drawer"))
    layoutDrawerBody(dialog, locale);
}

/** Common opening path for drawer producers; callers still own rendering and safety. */
export class DrawerController {
  readonly #dialog: HTMLDialogElement;
  #ticket?: symbol;

  constructor(dialog: HTMLDialogElement, lifecycle: DrawerLifecycle) {
    this.#dialog = dialog;
    bindDrawerLifecycle(dialog, lifecycle);
  }

  cancel(): void {
    this.#ticket = undefined;
  }

  async open({
    focus,
    waitForStyles = true,
    current = () => true,
  }: {
    focus?: HTMLElement | null;
    waitForStyles?: boolean;
    current?: () => boolean;
  } = {}): Promise<boolean> {
    if (this.#dialog.open || !this.#dialog.isConnected) return false;
    const ticket = (this.#ticket = Symbol());
    if (waitForStyles) await drawerReady(this.#dialog);
    if (this.#ticket !== ticket || !current()) return false;
    return showDrawer(this.#dialog, focus);
  }
}
