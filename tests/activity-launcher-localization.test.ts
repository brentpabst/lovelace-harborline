import assert from "node:assert/strict";
import { test } from "node:test";
import type { HomeAssistant } from "../src/types.js";

class MockElement extends EventTarget {
  textContent = "";
  attrs: Record<string, string> = {};
  dataset: Record<string, string> = {};
  hidden = false;
  open = false;
  id = "";
  setAttribute(name: string, value: string) {
    this.attrs[name] = value;
  }
  removeAttribute(name: string) {
    delete this.attrs[name];
  }
}
Object.defineProperty(globalThis, "document", {
  configurable: true,
  value: {
    createElement(tag: string) {
      if (tag === "template")
        return { content: { querySelector: () => new MockElement() } };
      return new MockElement();
    },
  },
});
const { ActivityDrawerLauncher, activityLauncherCopy } = (await import(
  new URL("../dist/ui/activity-drawer-launcher.mjs", import.meta.url).href
)) as {
  ActivityDrawerLauncher: new (
    host: MockElement,
    config: Record<string, unknown>,
  ) => { trigger: MockElement; status: MockElement; hass: HomeAssistant };
  activityLauncherCopy: (hass?: HomeAssistant) => Record<string, string>;
};

test("header activity launcher and visible failure text update when HA locale changes", () => {
  const launcher = new ActivityDrawerLauncher(new MockElement(), {
    type: "custom:harborline-security-timeline",
    title: "User title",
  });
  assert.equal(launcher.trigger.textContent, "Activity");
  assert.equal(launcher.trigger.attrs["aria-label"], "Open security activity");
  const hass = { states: {}, locale: { language: "cs-CZ" } };
  launcher.status.hidden = false;
  launcher.hass = hass;
  assert.equal(launcher.trigger.textContent, "Aktivita");
  assert.equal(
    launcher.trigger.attrs["aria-label"],
    "Otevřít bezpečnostní aktivitu",
  );
  assert.match(launcher.status.textContent, /Aktivitu se nepodařilo načíst/);
  const copy = activityLauncherCopy(hass);
  assert.equal(copy.title, "Nedávná aktivita");
  assert.equal(copy.subtitle, "Bezpečnostní aktivita");
  assert.equal(copy.close, "Zavřít aktivitu");
  launcher.hass = { states: {}, language: "en-US" };
  assert.equal(launcher.trigger.textContent, "Activity");
  assert.equal(launcher.trigger.attrs["aria-label"], "Open security activity");
  assert.match(launcher.status.textContent, /Activity couldn’t load/);
});
