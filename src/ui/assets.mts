// Resolve against this module so both HACS and a versioned manual folder work.
export function asset(path: string): string {
  return new URL("../assets/" + path, import.meta.url).href;
}

// One stylesheet per opted-in native Sections view; owners release independently.
const sectionSpacing = new WeakMap<
  ShadowRoot,
  { link: HTMLLinkElement; count: number }
>();
export function attachSectionsSpacing(
  host: HTMLElement,
): (() => void) | undefined {
  for (
    let root = host.getRootNode();
    root instanceof ShadowRoot;
    root = root.host.getRootNode()
  ) {
    if (root.host.localName !== "hui-sections-view") continue;
    const view = root;
    let entry = sectionSpacing.get(view);
    if (!entry) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = asset("dashboard/styles/theme/sections-gutters.css");
      link.dataset.harborlineSectionSpacing = "";
      view.append(link);
      entry = { link, count: 0 };
      sectionSpacing.set(view, entry);
    }
    entry.count++;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      const active = sectionSpacing.get(view);
      if (active && --active.count === 0) {
        active.link.remove();
        sectionSpacing.delete(view);
      }
    };
  }
}
