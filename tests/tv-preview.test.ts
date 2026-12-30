import assert from "node:assert/strict";
import { test } from "node:test";

const registered = new Map<string, CustomElementConstructor>();
Object.defineProperties(globalThis, {
  HTMLElement: { configurable: true, value: class {} },
  customElements: {
    configurable: true,
    value: {
      get: (tag: string) => registered.get(tag),
      define: (tag: string, ctor: CustomElementConstructor) =>
        registered.set(tag, ctor),
    },
  },
  window: { configurable: true, value: {} },
});
await import(new URL("../dist/features/tv.mjs", import.meta.url).href);
const Tv = registered.get("harborline-tv")!;

test("native picker stub configuration renders without throwing", () => {
  const card = Object.create(Tv.prototype);
  const stub = Tv.getStubConfig();
  assert.deepEqual(stub, {});
  card.setConfig(stub);
  card._hass = { locale: { language: "en-US" }, states: {} };
  card.cfg = stub;
  const markup = card.render();
  assert.match(markup, /Choose a media player in the card editor/);
  assert.doesNotMatch(markup, /data-tv-volume/);
});

test("unconfigured preview avoids fabricated transport, mute, or source UI", () => {
  const card = Object.create(Tv.prototype);
  card.setConfig({});
  card._hass = {
    locale: { language: "en-US" },
    states: {
      "media_player.living": {
        state: "on",
        attributes: {
          source_list: ["HDMI 1"],
          supported_features: 2048,
        },
      },
    },
  };
  card.cfg = { entity: "media_player.living" };
  const markup = card.render();
  assert.match(markup, /Select source/);
  assert.doesNotMatch(markup, /<option value="HDMI 1" selected/);
  assert.doesNotMatch(markup, /mdi:volume/);
});
