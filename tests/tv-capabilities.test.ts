import assert from "node:assert/strict";
import { test } from "node:test";
const { MediaPlayerFeature, resolveTvPlayer, supportsFeature } = await import(
  new URL("../dist/features/tv-capabilities.mjs", import.meta.url).href
);

test("supportsFeature rejects invalid masks and matches HA media_player bits", () => {
  assert.equal(supportsFeature(89341, MediaPlayerFeature.PLAY), true);
  assert.equal(supportsFeature(89341, MediaPlayerFeature.SEEK), false);
  assert.equal(supportsFeature(Number.NaN, MediaPlayerFeature.PLAY), false);
});

test("resolveTvPlayer hides unsupported controls and preserves unavailable readings", () => {
  const full = resolveTvPlayer(
    {
      states: {
        "media_player.fixture": {
          state: "playing",
          attributes: {
            friendly_name: "Fixture",
            media_title: "Demo",
            source: "HDMI 1",
            source_list: ["HDMI 1", "HDMI 2"],
            sound_mode_list: ["Standard"],
            volume_level: 0.5,
            supported_features: 89341,
          },
        },
      },
      entities: {
        "media_player.fixture": {
          entity_id: "media_player.fixture",
          device_id: "device_fixture",
        },
      },
    },
    { entity: "media_player.fixture", device: "device_fixture" },
  );
  assert.equal(full.canPlay, true);
  assert.equal(full.canSelectSource, true);
  assert.equal(full.subtitle, "Demo");

  const minimal = resolveTvPlayer(
    {
      states: {
        "media_player.off": {
          state: "off",
          attributes: { supported_features: 192 },
        },
      },
    },
    { entity: "media_player.off" },
  );
  assert.equal(minimal.canPlay, false);
  assert.equal(minimal.canTurnOn, true);
  assert.equal(minimal.canSelectSource, false);
});