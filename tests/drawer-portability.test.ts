import assert from "node:assert/strict";
import { test } from "node:test";

const { drawer } = await import(new URL("../dist/ui/chrome.mjs", import.meta.url).href) as {
  drawer(dialog: object, enabled: boolean, dark: boolean, attach: () => boolean): void;
};
const { attachHarborlineCardType } = await import(new URL("../dist/ui/drawers.mjs", import.meta.url).href) as {
  attachHarborlineCardType(root: object): void;
};

test("shared drawer behavior is independent of the dashboard route", () => {
  for (const pathname of ["/lovelace-harborline/home", "/ordinary-dashboard/overview"]) {
    const roles = new Set<string>();
    const attrs = new Set<string>();
    const children: { className?: string }[] = [];
    const shadow = {
      host: { isConnected: true, setAttribute: (key: string) => attrs.add(key) },
      append: (child: object) => children.push(child), querySelector: () => null,
    };
    Object.defineProperties(globalThis, {
      location: { configurable: true, value: { pathname } },
      document: { configurable: true, value: {
        createElement: () => ({ dataset: {}, append() {}, setAttribute() {} }),
        getElementById: () => true,
      } },
    });
    const el = {
      classList: { toggle: (key: string, on: boolean) => on ? roles.add(key) : roles.delete(key) },
      dataset: {} as DOMStringMap, getRootNode: () => shadow, querySelector: () => null,
      prepend: (child: object) => children.push(child),
    };
    attachHarborlineCardType(shadow);
    assert(attrs.has("data-harborline-card-type"));
    drawer(el, true, false, () => true);
    assert(roles.has("harborline-detail-drawer"));
    assert.equal(el.dataset.harborlinePalette, "light");
    assert.equal(children.filter((child) => child.className === "harborline-drawer-top").length, 1);
    drawer(el, false, false, () => true);
    assert(!roles.has("harborline-detail-drawer"));
  }
});
