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
    if (!dialog.open) focusDrawerControl(options.onClose());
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

/* Reusable header for every Harborline detail drawer. */
export const makeDrawerHeader = (
  header: Element,
  icon: Node,
  title: Node,
  label: Node,
  close: Node,
): Element => {
  const copy = document.createElement("div");
  copy.append(title, label);
  header.classList.add("sheet-head");
  header.replaceChildren(icon, copy, close);
  return header;
};
const detailDrawerKinds: Record<string, readonly [string, string]> = {
  "harborline-ui-home-calendar": [
    "mdi:calendar-blank-outline",
    "Upcoming events",
  ],
  "harborline-ui-home-weather": [
    "mdi:weather-partly-cloudy",
    "Current conditions",
  ],
  "harborline-ui-home-weather-alert-banner": [
    "mdi:weather-lightning",
    "Weather alerts",
  ],
  "harborline-ui-home-security": ["mdi:shield-home-outline", "Entry points"],
  "harborline-ui-home-team-tracker": ["mdi:hockey-sticks", "Hockey"],
  "harborline-security-timeline": [
    "mdi:shield-search-outline",
    "Security activity",
  ],
};
export const decorateDetailDrawer = (dialog: HTMLDialogElement): void => {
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
  if (!subtitle) label.textContent = kind[1];
  const icon = document.createElement("ha-icon");
  icon.setAttribute("icon", kind[0]);
  icon.setAttribute("aria-hidden", "true");
  icon.className = "sheet-device";
  close.classList.add("close-sheet");
  close.setAttribute("aria-label", "Close details");
  top.classList.add("harborline-shared-drawer-head");
  makeDrawerHeader(top, icon, heading, label, close);
  dialog.dataset.harborlineSharedDrawer = "";
};

export function prepareHarborlineDrawer(
  dialog: HTMLDialogElement,
  enabled: boolean,
  dark?: boolean,
): void {
  drawer(dialog, enabled, dark, attachHarborlineSharedStyle);
  decorateDetailDrawer(dialog);
}
