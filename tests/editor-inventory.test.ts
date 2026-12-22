import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { standaloneArtifacts } from "../scripts/package-card.ts";

type Editable = {
  getConfigForm?: () => {
    schema: Array<{ name: string; schema?: unknown[]; selector?: object }>;
  };
  getConfigElement?: () => HTMLElement;
};
test("every registered Harborline card and compatibility presentation has a visual editor", async () => {
  const elements = new Map<string, Editable>();
  const cards: { type: string; name: string; description?: string }[] = [];
  Object.defineProperties(globalThis, {
    HTMLElement: { configurable: true, value: class {} },
    window: { configurable: true, value: { customCards: cards } },
    customCards: { configurable: true, value: cards },
    document: { configurable: true, value: { getElementById: () => true } },
    customElements: {
      configurable: true,
      value: {
        get: (name: string) => elements.get(name),
        define: (name: string, value: Editable) => elements.set(name, value),
        whenDefined: (name: string) => Promise.resolve(elements.get(name)),
      },
    },
  });
  await import(new URL("../dist/harborline.js", import.meta.url).href);
  const expected = new Set([
    ...standaloneArtifacts.map((artifact) => artifact.tag),
    ...cards.map((card) => card.type),
    "harborline-page",
    "harborline-weather-feature",
    "harborline-hockey-feature",
    "harborline-ui-live-heading",
    "harborline-ui-station-heading",
    "harborline-ui-security-navigation",
    "harborline-ui-home-section-title",
  ]);
  assert(expected.size >= 23);
  const assignmentInventory = await readFile(
    new URL("../docs/device-assignment.md", import.meta.url),
    "utf8",
  );
  const shellInventory = await readFile(
    new URL("../docs/card-shell-contract.md", import.meta.url),
    "utf8",
  );
  for (const tag of expected) {
    assert(
      shellInventory.includes("`" + tag + "`"),
      "CardShell role is not documented: " + tag,
    );
    assert(
      assignmentInventory.includes("`" + tag + "`"),
      "Device assignment model is not documented: " + tag,
    );
    const picker = cards.find((card) => card.type === tag);
    assert(
      picker?.name.trim() && picker.description?.trim(),
      "Missing picker name or description: " + tag,
    );
    const type = elements.get(tag);
    assert(type, "Missing registered card: " + tag);
    assert(
      typeof type.getConfigForm === "function" ||
        typeof type.getConfigElement === "function",
      "YAML-only card: " + tag,
    );
    if (tag === "harborline-card")
      assert.equal(
        typeof type.getConfigForm,
        "function",
        "The generic editor is discoverable by the same schema tooling",
      );
    if (type.getConfigForm)
      assert(type.getConfigForm().schema.length > 0, "Empty editor: " + tag);
  }
});
