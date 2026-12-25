import assert from "node:assert/strict";
import { test } from "node:test";
import { editorFormCases } from "./editor-form-cases.ts";
import { wikiCards } from "../scripts/wiki-catalog.ts";
import type { EditorNode } from "../src/ui/editor-schema.mjs";

type Definition = {
  schema: EditorNode[];
  computeLabel: (node: { name: string }) => string;
  computeHelper: (node: { name: string }) => string | undefined;
};
type Config = Record<string, unknown>;
type Card = {
  getConfigForm: (config?: Config) => Definition;
  getConfigElement?: () => NativeMock;
};
class NativeMock extends EventTarget {
  children: NativeMock[] = [];
  attrs: Record<string, string> = {};
  hidden = false;
  textContent = "";
  shadowRoot = new NativeMockShadow();
  setAttribute(key: string, value: string) {
    this.attrs[key] = value;
  }
  attachShadow() {
    return this.shadowRoot;
  }
  append(...items: NativeMock[]) {
    this.children.push(...items);
  }
  replaceChildren(...items: NativeMock[]) {
    this.children = items;
  }
  schema!: EditorNode[];
  data!: Config;
  computeLabel!: Definition["computeLabel"];
  computeHelper!: Definition["computeHelper"];
  declare hass?: unknown;
  declare setConfig?: (config: Config) => void;
}
class NativeMockShadow {
  children: NativeMock[] = [];
  append(...items: NativeMock[]) {
    this.children.push(...items);
  }
}
const registry = new Map<string, Card>();
const customCards: unknown[] = [];
Object.defineProperties(globalThis, {
  HTMLElement: { configurable: true, value: NativeMock },
  window: { configurable: true, value: { customCards } },
  customCards: { configurable: true, value: customCards },
  document: {
    configurable: true,
    value: {
      getElementById: () => true,
      createElement: (tag: string) => {
        const Custom = registry.get(tag) as unknown as
          (new () => NativeMock) | undefined;
        return Custom ? new Custom() : new NativeMock();
      },
    },
  },
  customElements: {
    configurable: true,
    value: {
      get: (tag: string) => registry.get(tag),
      define: (tag: string, value: Card) => registry.set(tag, value),
      whenDefined: (tag: string) => Promise.resolve(registry.get(tag)),
    },
  },
});
await import(new URL("../dist/harborline.js", import.meta.url).href);
const api = (await import(
  new URL("../dist/ui/editor-schema.mjs", import.meta.url).href
)) as typeof import("../src/ui/editor-schema.mjs");
const copy = (await import(
  new URL("../dist/localization/editor-copy.mjs", import.meta.url).href
)) as typeof import("../src/localization/editor-copy.mjs");

const variants: Config[] = [
  ...["none", "navigate", "more-info", "assist"].map((action) => ({
    variant: "pill",
    tap_action: { action },
  })),
  { clock: { enabled: true, quote_entity: "sensor.example" } },
  { clock: { enabled: false } },
  { slots: { actions: { type: "button" }, status: { type: "tile" } } },
  { slots: { actions: { type: "custom:harborline-security-timeline" } } },
  ...["washer", "dryer", "dishwasher", "vacuum"].flatMap((kind) => [
    { kind },
    { kind, device: "example-device" },
    { kind, entity: "sensor.example" },
  ]),
  ...["auto", "card", "pill", "details", "wind", "sky"].map((presentation) => ({
    presentation,
  })),
  { auto_select: true },
  { aqi_standard: "us", show_source: true },
];
function assertSelector(original: unknown, translated: unknown) {
  if (Array.isArray(original)) {
    assert(Array.isArray(translated));
    assert.equal(original.length, translated.length);
    original.forEach((item, i) => assertSelector(item, translated[i]));
    return;
  }
  if (!original || typeof original !== "object") {
    assert.deepEqual(translated, original);
    return;
  }
  assert(translated && typeof translated === "object");
  const target = translated as Record<string, unknown>;
  assert.deepEqual(Object.keys(target), Object.keys(original));
  for (const [key, value] of Object.entries(original)) {
    if (key === "label" && typeof value === "string") {
      assert(copy.hasEditorCopy(value), "Missing selector label: " + value);
      assert.equal(target[key], copy.editorCs[value]);
    } else assertSelector(value, target[key]);
  }
}

test("all 18 cards and documented/conditional editor schemas have complete Czech copy; every selector value and filter is preserved", () => {
  assert.equal(wikiCards.length, 18);
  for (const { tag, examples } of wikiCards) {
    const card = registry.get(tag)!;
    assert.equal(
      typeof card.getConfigElement,
      "function",
      tag + " must receive locale through native adapter",
    );
    const configs = [
      {},
      ...examples.map(({ config }) => config),
      ...editorFormCases()
        .filter(({ card }) => card.type === "custom:" + tag)
        .map(({ card }) => card),
      ...variants,
    ];
    for (const config of configs) {
      const english = card.getConfigForm(config);
      const czech = api.localizeEditorDefinition(english, "cs-CZ");
      assert.equal(api.localizeEditorDefinition(english, "en-GB"), english);
      assert.equal(api.localizeEditorDefinition(english, "de-DE"), english);
      function walk(a: EditorNode[], b: EditorNode[]) {
        assert.equal(a.length, b.length);
        for (const [i, node] of a.entries()) {
          const localized = b[i];
          assert.equal(node.name, localized.name);
          const label = english.computeLabel(node);
          assert(
            copy.hasEditorCopy(label),
            tag + " missing field label: " + label,
          );
          assert.equal(czech.computeLabel(localized), copy.editorCs[label]);
          const helper = english.computeHelper(node);
          if (helper) {
            assert(
              copy.hasEditorCopy(helper),
              tag + " missing helper: " + helper,
            );
            assert.equal(czech.computeHelper(localized), copy.editorCs[helper]);
          }
          if ("schema" in node) {
            assert("schema" in localized);
            assert(
              copy.hasEditorCopy(node.title),
              tag + " missing section: " + node.title,
            );
            assert.equal(localized.title, copy.editorCs[node.title]);
            walk(node.schema, localized.schema);
          } else {
            assert("selector" in localized);
            assertSelector(node.selector, localized.selector);
          }
        }
      }
      walk(english.schema, czech.schema);
    }
  }
});

test("native editor entrypoint updates Czech and English copy without translating configuration", () => {
  const card = registry.get("harborline-moon")!;
  const editor = card.getConfigElement!();
  const data = {
    title: "Temperature",
    entity: "sensor.example",
    arbitrary: { label: "Status" },
  };
  editor.setConfig!(data);
  const form = editor.shadowRoot.children[0];
  assert.equal(form.computeLabel({ name: "title" }), "Title (optional)");
  editor.hass = { language: "en", locale: { language: "cs-CZ" } };
  assert.equal(form.computeLabel({ name: "title" }), "Název (volitelné)");
  assert.deepEqual(form.data, data);
  form.dispatchEvent(
    new CustomEvent("value-changed", {
      detail: { value: { ...data, title: "Nový název" } },
    }),
  );
  assert.deepEqual(form.data, { ...data, title: "Nový název" });
  editor.hass = { language: "en" };
  assert.equal(form.computeLabel({ name: "title" }), "Title (optional)");
  assert.deepEqual(form.data, { ...data, title: "Nový název" });
});

test("device role diagnostics localize owned labels without altering friendly names or explicit user labels", async () => {
  const { describeResolvedDeviceRoles } = (await import(
    new URL("../dist/device-entities.mjs", import.meta.url).href
  )) as typeof import("../src/device-entities.mjs");
  const hass = {
    locale: { language: "cs" },
    states: {
      "sensor.fixture": {
        entity_id: "sensor.fixture",
        state: "1",
        attributes: { friendly_name: "Temperature" },
      },
    },
  };
  const resolved = {
    temperature: { status: "explicit" as const, entity: "sensor.fixture" },
  };
  assert.deepEqual(describeResolvedDeviceRoles(hass, resolved), [
    "Teplota: Temperature (vlastní přiřazení)",
  ]);
  assert.deepEqual(
    describeResolvedDeviceRoles(
      hass,
      resolved,
      { temperature: "Temperature" },
      true,
    ),
    ["Temperature: Temperature (vlastní přiřazení)"],
  );
});
