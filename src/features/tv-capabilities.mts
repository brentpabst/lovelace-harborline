import type { HomeAssistant } from "../types.js";
import { deviceForEntity } from "../device-entities.mjs";

/** Home Assistant media_player supported_features bit flags (HA Core 2026.12.3). */
export const MediaPlayerFeature = {
  PAUSE: 1,
  SEEK: 2,
  VOLUME_SET: 4,
  VOLUME_MUTE: 8,
  PREVIOUS_TRACK: 16,
  NEXT_TRACK: 32,
  TURN_ON: 128,
  TURN_OFF: 256,
  PLAY_MEDIA: 512,
  VOLUME_STEP: 1024,
  SELECT_SOURCE: 2048,
  STOP: 4096,
  PLAY: 16384,
  SELECT_SOUND_MODE: 65536,
} as const;

export type TvBindingIssue = "missing" | "ambiguous";

/** HA attribute supported_features must be a safe non-negative integer or capabilities are ignored. */
export function parseMediaPlayerFeatures(value: unknown): number {
  if (typeof value === "string") {
    if (!/^\d+$/.test(value)) return 0;
    value = Number(value);
  }
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)
    return 0;
  return value;
}

export function isTvStubPreview(config: {
  entity?: unknown;
  device?: unknown;
}): boolean {
  const hasDevice =
    typeof config.device === "string" && config.device.trim().length > 0;
  const hasEntity =
    typeof config.entity === "string" && config.entity.trim().length > 0;
  return !hasDevice && !hasEntity;
}

function base64UrlEncode(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let i = 0; i < bytes.length; i++)
    binary += String.fromCharCode(bytes[i]!);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function base64UrlDecode(encoded: string): string | undefined {
  try {
    const padded = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const pad = padded.length % 4 ? "=".repeat(4 - (padded.length % 4)) : "";
    const binary = atob(padded + pad);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  } catch {
    return undefined;
  }
}

/** Stable drawer action key for a source label (not list position). */
export function encodeTvSourceKey(source: string): string {
  return "source:n:" + base64UrlEncode(source);
}

export function decodeTvSourceKey(
  key: string,
  sourceList: readonly string[],
): string | undefined {
  const match = /^source:n:([A-Za-z0-9_-]+)$/.exec(key);
  if (!match) return undefined;
  const label = base64UrlDecode(match[1]!);
  if (!label || !sourceList.includes(label)) return undefined;
  return label;
}

export type TvSupplemental = {
  power_on_entity?: string;
  power_off_entity?: string;
};

export type TvResolved = {
  entity?: string;
  bindingIssue?: TvBindingIssue;
  controlAllowed: boolean;
  online: boolean;
  state: string;
  attributes: Record<string, unknown>;
  features: number;
  title: string;
  subtitle: string;
  sourceLabel: string;
  selectedSource?: string;
  sourceList: string[];
  selectedSoundMode?: string;
  soundModes: string[];
  volumeLevel?: number;
  mutedKnown: boolean;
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

export function supplementalEntityAllowed(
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
  if (!entry || entry.disabled_by || entry.hidden || !state) return false;
  if (state === "unavailable" || state === "") return false;
  if (domain === "switch" && state === "unknown") return false;
  return true;
}

function mediaLine(attributes: Record<string, unknown>) {
  const parts = [
    attributes.media_title,
    attributes.media_series_title,
    attributes.app_name,
  ].filter((value) => typeof value === "string" && value.trim());
  return parts.length ? String(parts[0]) : "";
}

function sourceLabel(
  attributes: Record<string, unknown>,
  sourceList: string[],
) {
  const source = attributes.source;
  if (typeof source === "string" && source.trim()) return source.trim();
  if (
    typeof attributes.app_name === "string" &&
    attributes.app_name.trim() &&
    !sourceList.includes(attributes.app_name)
  )
    return attributes.app_name.trim();
  return "";
}

function listChoice(value: unknown, list: string[]) {
  return typeof value === "string" && list.includes(value) ? value : undefined;
}

export function mediaPlayerServiceAllowed(
  player: TvResolved,
  service: string,
  data: Record<string, unknown> = {},
): boolean {
  if (!player.online || !player.controlAllowed || !player.entity) return false;
  switch (service) {
    case "turn_on":
      return supportsFeature(player.features, MediaPlayerFeature.TURN_ON);
    case "turn_off":
      return supportsFeature(player.features, MediaPlayerFeature.TURN_OFF);
    case "media_play":
      return player.canPlay;
    case "media_pause":
      return player.canPause;
    case "media_stop":
      return player.canStop;
    case "media_previous_track":
      return player.canPrevious;
    case "media_next_track":
      return player.canNext;
    case "volume_up":
      return player.canVolumeStep;
    case "volume_down":
      return player.canVolumeStep;
    case "volume_mute":
      return (
        player.canMute &&
        player.mutedKnown &&
        typeof data.is_volume_muted === "boolean"
      );
    case "volume_set":
      return (
        player.canVolumeSet &&
        typeof data.volume_level === "number" &&
        Number.isFinite(data.volume_level)
      );
    case "select_source":
      return (
        player.canSelectSource &&
        typeof data.source === "string" &&
        player.sourceList.includes(data.source)
      );
    case "select_sound_mode":
      return (
        player.canSelectSoundMode &&
        typeof data.sound_mode === "string" &&
        player.soundModes.includes(data.sound_mode)
      );
    default:
      return false;
  }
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
    sourceLabel: "",
    sourceList: [],
    soundModes: [],
    mutedKnown: false,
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
  const device =
    typeof config.device === "string" && config.device.trim()
      ? config.device.trim()
      : undefined;
  let bindingIssue: TvBindingIssue | undefined;
  if (!entity && device && hass?.entities) {
    const matches = Object.values(hass.entities).filter((entry) => {
      if (!entry) return false;
      return (
        entry.device_id === device &&
        entry.entity_id.startsWith("media_player.") &&
        !entry.disabled_by &&
        !entry.hidden
      );
    });
    if (matches.length === 1) entity = matches[0]!.entity_id;
    else if (matches.length === 0) bindingIssue = "missing";
    else bindingIssue = "ambiguous";
  }
  if (!entity) return { ...empty, entity, bindingIssue };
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
  const features = parseMediaPlayerFeatures(attributes.supported_features);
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
  const mutedKnown = typeof attributes.is_volume_muted === "boolean";
  const muted = mutedKnown ? attributes.is_volume_muted === true : false;
  const supplemental = config.supplemental ?? {};
  const canTurnOn =
    online &&
    controlAllowed &&
    (supportsFeature(features, MediaPlayerFeature.TURN_ON) ||
      supplementalEntityAllowed(
        hass,
        supplemental.power_on_entity,
        owner,
        "switch",
      ) ||
      supplementalEntityAllowed(
        hass,
        supplemental.power_on_entity,
        owner,
        "button",
      ));
  const canTurnOff =
    online &&
    controlAllowed &&
    (supportsFeature(features, MediaPlayerFeature.TURN_OFF) ||
      supplementalEntityAllowed(
        hass,
        supplemental.power_off_entity,
        owner,
        "switch",
      ) ||
      supplementalEntityAllowed(
        hass,
        supplemental.power_off_entity,
        owner,
        "button",
      ));
  const label = sourceLabel(attributes, sourceList);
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
    sourceLabel: label,
    selectedSource: listChoice(attributes.source, sourceList),
    sourceList,
    selectedSoundMode: listChoice(attributes.sound_mode, soundModes),
    soundModes,
    volumeLevel,
    mutedKnown,
    muted,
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
      mutedKnown &&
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
