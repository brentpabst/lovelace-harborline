import type { HomeAssistant } from "../types.js";
import { deviceForEntity } from "../device-entities.mjs";

/** Home Assistant media_player supported_features bit flags. */
export const MediaPlayerFeature = {
  PAUSE: 1,
  SEEK: 2,
  VOLUME_SET: 4,
  VOLUME_MUTE: 8,
  PREVIOUS_TRACK: 16,
  NEXT_TRACK: 32,
  TURN_ON: 64,
  TURN_OFF: 128,
  PLAY_MEDIA: 512,
  VOLUME_STEP: 1024,
  SELECT_SOURCE: 2048,
  STOP: 4096,
  PLAY: 16384,
  SELECT_SOUND_MODE: 65536,
} as const;

export type TvSupplemental = {
  power_on_entity?: string;
  power_off_entity?: string;
};

export type TvResolved = {
  entity?: string;
  controlAllowed: boolean;
  online: boolean;
  state: string;
  attributes: Record<string, unknown>;
  features: number;
  title: string;
  subtitle: string;
  source?: string;
  sourceList: string[];
  soundModes: string[];
  volumeLevel?: number;
  muted: boolean;
  canTurnOn: boolean;
  canTurnOff: boolean;
  canPlay: boolean;
  canPause: boolean;
  canStop: boolean;
  canPrevious: boolean;
  canNext: boolean;
  canMute: boolean;
  canVolumeSet: boolean;
  canVolumeStep: boolean;
  canSelectSource: boolean;
  canSelectSoundMode: boolean;
};

const mediaEntity = (id: unknown): id is string =>
  typeof id === "string" && /^media_player\.[a-z0-9_]+$/.test(id);

export function supportsFeature(mask: number, bit: number): boolean {
  return (
    Number.isSafeInteger(mask) &&
    mask >= 0 &&
    mask <= 0x7fffffff &&
    (mask & bit) === bit
  );
}

function supplementalAllowed(
  hass: HomeAssistant | undefined,
  id: string | undefined,
  owner: string | undefined,
  domain: "switch" | "button",
) {
  if (
    !id ||
    !owner ||
    !id.startsWith(domain + ".") ||
    deviceForEntity(hass, id) !== owner
  )
    return false;
  const entry = hass?.entities?.[id];
  const state = hass?.states?.[id]?.state;
  return Boolean(
    entry &&
    !entry.disabled_by &&
    !entry.hidden &&
    state &&
    !["unavailable", "unknown", ""].includes(state),
  );
}

function mediaLine(attributes: Record<string, unknown>) {
  const parts = [
    attributes.media_title,
    attributes.media_series_title,
    attributes.app_name,
  ].filter((value) => typeof value === "string" && value.trim());
  return parts.length ? String(parts[0]) : "";
}

function sourceLine(attributes: Record<string, unknown>, sourceList: string[]) {
  const source = attributes.source;
  if (typeof source === "string" && source.trim()) return source;
  if (
    typeof attributes.app_name === "string" &&
    attributes.app_name.trim() &&
    !sourceList.includes(attributes.app_name)
  )
    return attributes.app_name;
  return "";
}

export function resolveTvPlayer(
  hass: HomeAssistant | undefined,
  config: {
    entity?: string;
    device?: string;
    supplemental?: TvSupplemental;
  },
): TvResolved {
  const empty: TvResolved = {
    controlAllowed: false,
    online: false,
    state: "unavailable",
    attributes: {},
    features: 0,
    title: "",
    subtitle: "",
    sourceList: [],
    soundModes: [],
    muted: false,
    canTurnOn: false,
    canTurnOff: false,
    canPlay: false,
    canPause: false,
    canStop: false,
    canPrevious: false,
    canNext: false,
    canMute: false,
    canVolumeSet: false,
    canVolumeStep: false,
    canSelectSource: false,
    canSelectSoundMode: false,
  };
  let entity = mediaEntity(config.entity) ? config.entity : undefined;
  const device = typeof config.device === "string" ? config.device : undefined;
  if (!entity && device && hass?.entities) {
    const matches = Object.values(hass.entities).filter(
      (entry) =>
        entry.device_id === device &&
        entry.entity_id.startsWith("media_player.") &&
        !entry.disabled_by &&
        !entry.hidden,
    );
    if (matches.length === 1) entity = matches[0]!.entity_id;
  }
  if (!entity) return { ...empty, entity };
  const row = hass?.states?.[entity];
  const owner = deviceForEntity(hass, entity);
  const controlAllowed = !device || owner === device;
  if (!row)
    return {
      ...empty,
      entity,
      controlAllowed,
    };
  const attributes = row.attributes ?? {};
  const features = Number(attributes.supported_features) || 0;
  const online = !["unavailable", "unknown", ""].includes(row.state);
  const sourceList = Array.isArray(attributes.source_list)
    ? attributes.source_list.filter(
        (item): item is string =>
          typeof item === "string" && item.trim().length > 0,
      )
    : [];
  const soundModes = Array.isArray(attributes.sound_mode_list)
    ? attributes.sound_mode_list.filter(
        (item): item is string =>
          typeof item === "string" && item.trim().length > 0,
      )
    : [];
  const volumeLevel =
    typeof attributes.volume_level === "number" &&
    Number.isFinite(attributes.volume_level)
      ? Math.min(1, Math.max(0, attributes.volume_level))
      : undefined;
  const supplemental = config.supplemental ?? {};
  const canTurnOn =
    online &&
    controlAllowed &&
    (supportsFeature(features, MediaPlayerFeature.TURN_ON) ||
      supplementalAllowed(
        hass,
        supplemental.power_on_entity,
        owner,
        "switch",
      ) ||
      supplementalAllowed(hass, supplemental.power_on_entity, owner, "button"));
  const canTurnOff =
    online &&
    controlAllowed &&
    (supportsFeature(features, MediaPlayerFeature.TURN_OFF) ||
      supplementalAllowed(
        hass,
        supplemental.power_off_entity,
        owner,
        "switch",
      ) ||
      supplementalAllowed(
        hass,
        supplemental.power_off_entity,
        owner,
        "button",
      ));
  return {
    entity,
    controlAllowed,
    online,
    state: row.state,
    attributes,
    features,
    title:
      (typeof attributes.friendly_name === "string" &&
        attributes.friendly_name) ||
      entity,
    subtitle: mediaLine(attributes),
    source: sourceLine(attributes, sourceList),
    sourceList,
    soundModes,
    volumeLevel,
    muted: attributes.is_volume_muted === true,
    canTurnOn,
    canTurnOff,
    canPlay:
      online &&
      controlAllowed &&
      supportsFeature(features, MediaPlayerFeature.PLAY),
    canPause:
      online &&
      controlAllowed &&
      supportsFeature(features, MediaPlayerFeature.PAUSE),
    canStop:
      online &&
      controlAllowed &&
      supportsFeature(features, MediaPlayerFeature.STOP),
    canPrevious:
      online &&
      controlAllowed &&
      supportsFeature(features, MediaPlayerFeature.PREVIOUS_TRACK),
    canNext:
      online &&
      controlAllowed &&
      supportsFeature(features, MediaPlayerFeature.NEXT_TRACK),
    canMute:
      online &&
      controlAllowed &&
      supportsFeature(features, MediaPlayerFeature.VOLUME_MUTE),
    canVolumeSet:
      online &&
      controlAllowed &&
      supportsFeature(features, MediaPlayerFeature.VOLUME_SET),
    canVolumeStep:
      online &&
      controlAllowed &&
      supportsFeature(features, MediaPlayerFeature.VOLUME_STEP),
    canSelectSource:
      online &&
      controlAllowed &&
      supportsFeature(features, MediaPlayerFeature.SELECT_SOURCE) &&
      sourceList.length > 0,
    canSelectSoundMode:
      online &&
      controlAllowed &&
      supportsFeature(features, MediaPlayerFeature.SELECT_SOUND_MODE) &&
      soundModes.length > 0,
  };
}
