import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";

const HA_TURN_ON = 128;
const HA_TURN_OFF = 256;
const HA_MASK_WITH_PLAY = 16384;

const {
  MediaPlayerFeature,
  decodeTvSourceKey,
  encodeTvSourceKey,
  isTvStubPreview,
  parseMediaPlayerFeatures,
  resolveTvPlayer,
  supplementalEntityAllowed,
  supportsFeature,
} = await import(
  new URL("../dist/features/tv-capabilities.mjs", import.meta.url).href
);

const baseEntity = "media_player.fixture";
const registry = (device_id: string, extra: string[] = []) => ({
  [baseEntity]: { entity_id: baseEntity, device_id },
  ...Object.fromEntries(
    extra.map((entity_id) => [entity_id, { entity_id, device_id }]),
  ),
});

test("living-room fixture mask keeps source, power, and volume controls", () => {
  const livingMask = 90045;
  const player = resolveTvPlayer(
    {
      states: {
        [baseEntity]: {
          state: "playing",
          attributes: {
            supported_features: livingMask,
            source_list: ["HDMI 1"],
            volume_level: 0.5,
          },
        },
      },
    },
    { entity: baseEntity },
  );
  assert.equal(player.canTurnOn, true);
  assert.equal(player.canTurnOff, true);
  assert.equal(player.canSelectSource, true);
  assert.equal(player.canVolumeStep, true);
  assert.equal(player.canStop, true);
});

test("HA Core 2026.12.3 power bits: 128 on only, 256 off only, 64 is not power", () => {
  assert.equal(MediaPlayerFeature.TURN_ON, HA_TURN_ON);
  assert.equal(MediaPlayerFeature.TURN_OFF, HA_TURN_OFF);
  const onOnly = resolveTvPlayer(
    {
      states: {
        [baseEntity]: {
          state: "on",
          attributes: { supported_features: HA_TURN_ON },
        },
      },
    },
    { entity: baseEntity },
  );
  assert.equal(onOnly.canTurnOn, true);
  assert.equal(onOnly.canTurnOff, false);
  const offOnly = resolveTvPlayer(
    {
      states: {
        [baseEntity]: {
          state: "on",
          attributes: { supported_features: HA_TURN_OFF },
        },
      },
    },
    { entity: baseEntity },
  );
  assert.equal(offOnly.canTurnOn, false);
  assert.equal(offOnly.canTurnOff, true);
  const notPower = resolveTvPlayer(
    {
      states: {
        [baseEntity]: {
          state: "playing",
          attributes: {
            supported_features: 64,
          },
        },
      },
    },
    { entity: baseEntity },
  );
  assert.equal(notPower.canTurnOn, false);
  assert.equal(notPower.canTurnOff, false);
  assert.equal(
    supportsFeature(HA_TURN_ON | HA_MASK_WITH_PLAY, HA_TURN_ON),
    true,
  );
});

test("parseMediaPlayerFeatures rejects malformed masks without coercing extras", () => {
  assert.equal(parseMediaPlayerFeatures(2048.5), 0);
  assert.equal(parseMediaPlayerFeatures(-1), 0);
  assert.equal(parseMediaPlayerFeatures("2048.5"), 0);
  assert.equal(parseMediaPlayerFeatures("nope"), 0);
  assert.equal(parseMediaPlayerFeatures("2048"), 2048);
  assert.equal(parseMediaPlayerFeatures(Number.NaN), 0);
  const player = resolveTvPlayer(
    {
      states: {
        [baseEntity]: {
          state: "on",
          attributes: { supported_features: "1e3" },
        },
      },
    },
    { entity: baseEntity },
  );
  assert.equal(player.canPlay, false);
  assert.equal(player.canSelectSource, false);
});

test("encoded drawer source keys round-trip and reject injection-shaped labels", () => {
  const malicious = 'HDMI & "test"<>';
  const list = ["HDMI 1", malicious];
  const key = encodeTvSourceKey(malicious);
  assert.match(key, /^source:n:[A-Za-z0-9_-]+$/);
  assert.equal(decodeTvSourceKey(key, list), malicious);
  assert.equal(decodeTvSourceKey('source:HDMI & "test"', list), undefined);
  assert.equal(decodeTvSourceKey("source:i:1", list), undefined);
  const reordered = [malicious, "HDMI 1"];
  assert.equal(decodeTvSourceKey(key, reordered), malicious);
  assert.equal(decodeTvSourceKey(key, ["HDMI 1"]), undefined);
});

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
type TvInstance = {
  cfg: Record<string, unknown>;
  _hass: object;
  returnAction?: string;
  render(): string;
  details(): { body: string };
  activate(key: string): void;
  pending: boolean;
  player(): { sourceList: string[] };
};
const Tv = registered.get("harborline-tv")!.prototype as TvInstance;

function tvCard(cfg: Record<string, unknown>, hass: object): TvInstance {
  const card = Object.create(Tv) as TvInstance;
  card.cfg = cfg;
  card._hass = hass;
  card.pending = false;
  return card;
}

test("media_player callService is invoked with the Home Assistant receiver", async () => {
  const entity = baseEntity;
  const recorded: { receiver?: unknown; args?: unknown[] } = {};
  const hass = {
    locale: { language: "en-US" },
    states: {
      [entity]: {
        state: "playing",
        attributes: {
          supported_features: MediaPlayerFeature.VOLUME_STEP,
          volume_level: 0.5,
        },
      },
    },
    entities: registry("device_a"),
    async callService(this: unknown, ...args: unknown[]) {
      recorded.receiver = this;
      recorded.args = args;
    },
  };
  const card = tvCard({ entity }, hass);
  card.activate("volume:up");
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(
    recorded.receiver,
    hass,
    "callService must run with the Home Assistant object as receiver",
  );
  assert.deepEqual(recorded.args, [
    "media_player",
    "volume_up",
    {},
    { entity_id: entity },
  ]);
});

test("stub preview differs from configured but unresolved device bindings", () => {
  assert.equal(isTvStubPreview({}), true);
  assert.equal(isTvStubPreview({ device: "device_tv" }), false);
  const stub = tvCard({}, { locale: { language: "en-US" }, states: {} });
  assert.match(stub.render(), /Choose a media player in the card editor/);
  const ambiguous = tvCard(
    { device: "device_tv" },
    {
      locale: { language: "en-US" },
      entities: registry("device_tv", ["media_player.one", "media_player.two"]),
      states: {},
    },
  );
  assert.match(ambiguous.render(), /Multiple media players are on this device/);
  assert.doesNotMatch(
    ambiguous.render(),
    /Choose a media player in the card editor/,
  );
  const resolved = tvCard(
    { device: "device_tv" },
    {
      locale: { language: "en-US" },
      entities: registry("device_tv"),
      states: {
        [baseEntity]: {
          state: "on",
          attributes: { supported_features: HA_TURN_ON },
        },
      },
    },
  );
  assert.doesNotMatch(
    resolved.render(),
    /Choose a media player in the card editor/,
  );
});

test("drawer markup uses stable encoded source keys for hostile labels", () => {
  const hostile = 'Plex"><img alt="';
  const card = tvCard(
    { entity: baseEntity },
    {
      locale: { language: "en-US" },
      states: {
        [baseEntity]: {
          state: "on",
          attributes: {
            source_list: ["HDMI 1", hostile],
            supported_features:
              MediaPlayerFeature.SELECT_SOURCE | MediaPlayerFeature.TURN_ON,
          },
        },
      },
    },
  );
  card.returnAction = "tv-details";
  const { body } = card.details();
  const key = encodeTvSourceKey(hostile);
  assert.match(
    body,
    new RegExp(`data-action="${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`),
  );
  assert.doesNotMatch(body, /data-action="source:Plex/);
  assert.doesNotMatch(body, /data-action="source:i:/);
  assert.match(body, /Plex&quot;&gt;&lt;img alt=&quot;/);
});

test("drawer keeps the active source pressed but not disabled-styled", () => {
  const card = tvCard(
    { entity: baseEntity, show_details: true },
    {
      locale: { language: "en-US" },
      states: {
        [baseEntity]: {
          state: "on",
          attributes: {
            source: "HDMI 1",
            source_list: ["HDMI 1", "HDMI 2"],
            supported_features: MediaPlayerFeature.SELECT_SOURCE,
          },
        },
      },
    },
  );
  card.returnAction = "tv-details";
  const { body } = card.details();
  assert.match(body, /aria-pressed="true"[\s\S]*?HDMI 1/);
  assert.doesNotMatch(
    body,
    /aria-pressed="true"[\s\S]*?data-action="[^"]+"[\s\S]*?disabled/,
  );
});

test("drawer source action survives reordered list and fails when source removed", async () => {
  const entity = baseEntity;
  const target = "HDMI 2";
  const hostile = "Other input";
  const card = tvCard(
    { entity },
    {
      locale: { language: "en-US" },
      states: {
        [entity]: {
          state: "on",
          attributes: {
            source_list: ["HDMI 1", target],
            supported_features: MediaPlayerFeature.SELECT_SOURCE,
          },
        },
      },
    },
  );
  const key = encodeTvSourceKey(target);
  const writes: unknown[][] = [];
  type SourceState = {
    state: string;
    attributes: { source_list: string[]; supported_features?: number };
  };
  const hass = card._hass as {
    states: Record<string, SourceState>;
    callService?: (...args: unknown[]) => Promise<void>;
  };
  hass.callService = async (...args: unknown[]) => {
    writes.push(args);
  };
  card._hass = hass;
  hass.states[entity]!.attributes.source_list = [target, "HDMI 1"];
  void card.activate(key);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0]?.[2], { source: target });
  writes.length = 0;
  hass.states[entity]!.attributes.source_list = [hostile, "HDMI 1"];
  void card.activate(key);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(writes.length, 0);
});

test("supplemental dispatch gates stay tied to configured device and entity", () => {
  const button = "button.fixture_power";
  assert.equal(
    supplementalEntityAllowed(
      {
        states: { [button]: { state: "unknown" } },
        entities: { [button]: { entity_id: button, device_id: "device_a" } },
      },
      button,
      "device_a",
      "button",
    ),
    true,
  );
  assert.equal(
    supplementalEntityAllowed(
      {
        states: { "switch.fixture_power": { state: "unknown" } },
        entities: {
          "switch.fixture_power": {
            entity_id: "switch.fixture_power",
            device_id: "device_a",
          },
        },
      },
      "switch.fixture_power",
      "device_a",
      "switch",
    ),
    false,
  );
});

test("power on and off affordances use distinct icons", () => {
  const card = tvCard(
    { entity: baseEntity },
    {
      locale: { language: "en-US" },
      states: {
        [baseEntity]: {
          state: "playing",
          attributes: {
            supported_features: 90045,
            source_list: ["HDMI 1"],
            volume_level: 0.4,
          },
        },
      },
    },
  );
  const markup = card.render();
  assert.match(markup, /data-action="power:on"/);
  assert.match(markup, /data-action="power:off"/);
  assert.match(markup, /data-action="power:on"[\s\S]*?mdi:power"/);
  assert.match(markup, /data-action="power:off"[\s\S]*?mdi:power-off"/);
});

test("tv control tokens are host-scoped so drawer siblings inherit sizing", () => {
  const css = readFileSync(resolve("src/styles/extracted/tv-01.css"), "utf8");
  assert.match(css, /^:host\s*\{[\s\S]*--tv-control-size/m);
  assert.match(css, /dialog\.harborline-detail-drawer\s*\{[\s\S]*--sheet-tile/);
  assert.doesNotMatch(
    css,
    /--tv-control-surface:\s*var\(--sheet-[^)]+,\s*var\(--tv-control-surface\)/,
  );
  assert.doesNotMatch(css, /\.tv-card\s*\{[^}]*--tv-control-surface/);
  assert.match(css, /@media \(max-width: 700px\)\s*\{\s*:host/);
});
