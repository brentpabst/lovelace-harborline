import assert from "node:assert/strict";
import { test } from "node:test";
const {
  MediaPlayerFeature,
  mediaPlayerServiceAllowed,
  resolveTvPlayer,
  supplementalEntityAllowed,
  supportsFeature,
} = await import(
  new URL("../dist/features/tv-capabilities.mjs", import.meta.url).href
);

const playing = {
  state: "playing",
  attributes: {
    friendly_name: "Fixture",
    media_title: "Demo",
    source: "HDMI 1",
    source_list: ["HDMI 1", "HDMI 2"],
    sound_mode_list: ["Standard", "Movie"],
    sound_mode: "Standard",
    volume_level: 0.5,
    is_volume_muted: false,
    supported_features: 90495,
  },
};

test("supportsFeature rejects invalid masks and matches HA media_player bits", () => {
  assert.equal(MediaPlayerFeature.TURN_ON, 128);
  assert.equal(MediaPlayerFeature.TURN_OFF, 256);
  assert.equal(supportsFeature(90495, MediaPlayerFeature.PLAY), true);
  assert.equal(
    supportsFeature(90495 - MediaPlayerFeature.SEEK, MediaPlayerFeature.SEEK),
    false,
  );
  assert.equal(supportsFeature(Number.NaN, MediaPlayerFeature.PLAY), false);
});

test("resolveTvPlayer does not invent source selection, mute, or volume", () => {
  const full = resolveTvPlayer(
    {
      states: { "media_player.fixture": playing },
      entities: {
        "media_player.fixture": {
          entity_id: "media_player.fixture",
          device_id: "device_fixture",
        },
      },
    },
    { entity: "media_player.fixture", device: "device_fixture" },
  );
  assert.equal(full.selectedSource, "HDMI 1");
  assert.equal(full.canMute, true);
  assert.equal(full.volumeLevel, 0.5);

  const unknownMute = resolveTvPlayer(
    {
      states: {
        "media_player.fixture": {
          state: "playing",
          attributes: {
            ...playing.attributes,
            is_volume_muted: undefined,
            supported_features: 90495 - MediaPlayerFeature.VOLUME_MUTE,
          },
        },
      },
    },
    { entity: "media_player.fixture" },
  );
  assert.equal(unknownMute.mutedKnown, false);
  assert.equal(unknownMute.canMute, false);

  const straySource = resolveTvPlayer(
    {
      states: {
        "media_player.fixture": {
          state: "on",
          attributes: {
            source: "HDMI 9",
            source_list: ["HDMI 1"],
            supported_features: MediaPlayerFeature.SELECT_SOURCE,
          },
        },
      },
    },
    { entity: "media_player.fixture" },
  );
  assert.equal(straySource.selectedSource, undefined);
  assert.equal(straySource.sourceLabel, "HDMI 9");

  const noVolume = resolveTvPlayer(
    {
      states: {
        "media_player.fixture": {
          state: "on",
          attributes: {
            supported_features: MediaPlayerFeature.VOLUME_SET,
          },
        },
      },
    },
    { entity: "media_player.fixture" },
  );
  assert.equal(noVolume.volumeLevel, undefined);
  assert.equal(noVolume.canVolumeSet, true);
});

test("malformed capability lists stay empty and unsupported", () => {
  const player = resolveTvPlayer(
    {
      states: {
        "media_player.fixture": {
          state: "on",
          attributes: {
            source_list: ["", 2, null],
            sound_mode_list: [false, "Movie"],
            supported_features:
              MediaPlayerFeature.SELECT_SOURCE |
              MediaPlayerFeature.SELECT_SOUND_MODE,
          },
        },
      },
    },
    { entity: "media_player.fixture" },
  );
  assert.deepEqual(player.sourceList, []);
  assert.equal(player.canSelectSource, false);
  assert.deepEqual(player.soundModes, ["Movie"]);
});

test("device mismatch blocks control flags and supplemental dispatch helpers", () => {
  const player = resolveTvPlayer(
    {
      states: { "media_player.fixture": playing },
      entities: {
        "media_player.fixture": {
          entity_id: "media_player.fixture",
          device_id: "device_a",
        },
        "button.other_power": {
          entity_id: "button.other_power",
          device_id: "device_b",
        },
      },
    },
    {
      entity: "media_player.fixture",
      device: "device_b",
      supplemental: { power_on_entity: "button.other_power" },
    },
  );
  assert.equal(player.controlAllowed, false);
  assert.equal(player.canPlay, false);
  assert.equal(
    supplementalEntityAllowed(
      {
        states: { "button.other_power": { state: "unknown" } },
        entities: {
          "button.other_power": {
            entity_id: "button.other_power",
            device_id: "device_a",
          },
        },
      },
      "button.other_power",
      "device_a",
      "button",
    ),
    true,
  );
  assert.equal(
    supplementalEntityAllowed(
      {
        states: { "switch.other_power": { state: "unknown" } },
        entities: {
          "switch.other_power": {
            entity_id: "switch.other_power",
            device_id: "device_a",
          },
        },
      },
      "switch.other_power",
      "device_a",
      "switch",
    ),
    false,
  );
});

test("mediaPlayerServiceAllowed fails closed for stale or guessed commands", () => {
  const player = resolveTvPlayer(
    { states: { "media_player.fixture": playing } },
    { entity: "media_player.fixture" },
  );
  assert.equal(mediaPlayerServiceAllowed(player, "media_play"), true);
  assert.equal(
    mediaPlayerServiceAllowed(player, "volume_mute", {
      is_volume_muted: true,
    }),
    true,
  );
  assert.equal(
    mediaPlayerServiceAllowed(player, "volume_mute", {
      is_volume_muted: "true",
    }),
    false,
  );
  assert.equal(
    mediaPlayerServiceAllowed(player, "select_source", { source: "Plex" }),
    false,
  );
  assert.equal(
    mediaPlayerServiceAllowed(player, "volume_set", { volume_level: 0.5 }),
    true,
  );
  const offline = { ...player, online: false };
  assert.equal(mediaPlayerServiceAllowed(offline, "media_play"), false);
});
