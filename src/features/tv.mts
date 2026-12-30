import {
  device,
  entity,
  flag,
  form,
  normalizedEditor,
  section,
  text,
} from "../ui/editor-schema.mjs";
import { escapeHtml as h } from "../ui/markup.mjs";
import { renderCardShell } from "../ui/chrome.mjs";
import { HarborlineCard } from "../ui/lovelace-card.mjs";
import { deviceForEntity, describeDeviceRoles } from "../device-entities.mjs";
import type { TranslationKey } from "../localization/catalogs.mjs";
import { editorCopy, editorRoleCopy } from "../localization/editor-copy.mjs";
import { resolveLocale } from "../localization/locale.mjs";
import type { HomeAssistant } from "../types.js";
import {
  MediaPlayerFeature,
  resolveTvPlayer,
  supportsFeature,
  type TvSupplemental,
} from "./tv-capabilities.mjs";

const sleepMs = 20000;
const mediaEntity = (id: unknown): id is string =>
  typeof id === "string" && /^media_player\.[a-z0-9_]+$/.test(id);

const stateKeys: Record<string, TranslationKey> = {
  off: "tv.off",
  on: "tv.on",
  playing: "tv.playing",
  paused: "tv.paused",
  idle: "tv.idle",
  standby: "tv.standby",
};

class HarborlineTv extends HarborlineCard {
  declare pending: boolean;
  declare feedback?: TranslationKey;
  declare timer?: ReturnType<typeof setTimeout>;

  static stylesheet = "__HARBORLINE_CSS__tv-01.css__";
  static cardSurface = true;
  static rows = 3;

  static getConfigForm(config: Record<string, unknown> = {}) {
    const supplemental = Boolean(config.entity || config.device);
    return form(
      [
        device("device", [{ domain: "media_player" }]),
        entity("entity", ["media_player"]),
        text("title"),
        flag("show_details", true),
        ...(supplemental
          ? [
              section(
                "advanced",
                "Advanced supplemental controls",
                [
                  entity("power_on_entity", ["switch", "button"]),
                  entity("power_off_entity", ["switch", "button"]),
                ],
                true,
              ),
            ]
          : []),
      ],
      {
        device: "Television device",
        entity: "Media player entity",
        title: "Title (optional)",
        show_details: "Show input and sound details",
        power_on_entity: "Power on (switch or button, optional)",
        power_off_entity: "Power off (switch or button, optional)",
      },
      {
        device:
          "Choose a television or media player device. A unique media_player on the device is selected automatically; if ambiguous, select its entity.",
        entity:
          "Explicit media_player entity when no device is selected or to override an ambiguous device.",
        title: "Defaults to the entity friendly name or Television.",
        show_details:
          "Opens a drawer with the full source list and sound mode controls when supported.",
        power_on_entity:
          "Used only when the media player does not advertise turn on. Must belong to the same device when a device is selected.",
        power_off_entity:
          "Used only when the media player does not advertise turn off. Must belong to the same device when a device is selected.",
      },
    );
  }

  static getDeviceEditorOptions() {
    return {
      describe: (config: Record<string, unknown>, hass?: HomeAssistant) => {
        const binding = {
          device: config.device,
          roles: { entity: { domains: ["media_player"] } },
          overrides: { entity: config.entity },
        };
        const locale = resolveLocale(hass);
        const label = editorRoleCopy(locale, "Television");
        const descriptions = describeDeviceRoles(
          hass,
          binding,
          { entity: label },
          true,
        );
        const player = resolveTvPlayer(hass, config);
        if (player.entity && !player.controlAllowed)
          descriptions.push(
            label +
              editorCopy(locale, ": Controls unavailable for this device"),
          );
        return descriptions;
      },
    };
  }

  static getConfigElement() {
    return normalizedEditor(
      (config) => this.getConfigForm(config),
      [],
      this.getDeviceEditorOptions(),
    );
  }

  static getStubConfig() {
    return { entity: "" };
  }

  setConfig(cfg) {
    if (
      !mediaEntity(cfg?.entity) &&
      !(typeof cfg?.device === "string" && cfg.device)
    )
      throw Error("Choose a television device or media_player entity.");
    super.setConfig({
      show_details: true,
      ...cfg,
      supplemental: {
        power_on_entity: cfg.power_on_entity,
        power_off_entity: cfg.power_off_entity,
      } satisfies TvSupplemental,
    });
  }

  constructor() {
    super();
    this.pending = false;
    this.content.addEventListener("change", (event) => {
      const target = event.target as HTMLElement;
      const source = target.closest<HTMLSelectElement>(
        "select[data-tv-source]",
      );
      if (source) this.selectSource(source.value);
      const sound = target.closest<HTMLSelectElement>("select[data-tv-sound]");
      if (sound) this.selectSoundMode(sound.value);
      const volume = target.closest<HTMLInputElement>("input[data-tv-volume]");
      if (volume) this.setVolume(Number(volume.value) / 100);
    });
  }

  private supplemental(): TvSupplemental {
    return {
      power_on_entity: this.cfg?.power_on_entity,
      power_off_entity: this.cfg?.power_off_entity,
    };
  }

  player() {
    return resolveTvPlayer(this.hass, {
      entity: this.cfg?.entity,
      device: this.cfg?.device,
      supplemental: this.supplemental(),
    });
  }

  disconnectedCallback() {
    clearTimeout(this.timer);
    super.disconnectedCallback();
  }

  private stateLabel(state: string) {
    return Object.hasOwn(stateKeys, state) ? this.t(stateKeys[state]) : state;
  }

  private volumePercent(level?: number) {
    if (level === undefined) return "—";
    return new Intl.NumberFormat(this.locale, {
      style: "percent",
      maximumFractionDigits: 0,
    }).format(level);
  }

  private iconButton(
    key: string,
    label: TranslationKey,
    body: string,
    disabled = false,
  ) {
    return this.action(key, body, "tv-btn", disabled).replace(
      "<button ",
      '<button aria-label="' + h(this.t(label)) + '" ',
    );
  }

  private transport(player: ReturnType<typeof resolveTvPlayer>) {
    const playing = player.state === "playing";
    const showPlay = player.canPlay && (!playing || player.state === "paused");
    const showPause = player.canPause && playing;
    const buttons = [
      player.canPrevious
        ? this.iconButton("transport:previous", "tv.previous", "⏮")
        : "",
      showPlay
        ? this.iconButton("transport:play", "tv.play", "▶")
        : showPause
          ? this.iconButton("transport:pause", "tv.pause", "⏸")
          : "",
      player.canStop ? this.iconButton("transport:stop", "tv.stop", "⏹") : "",
      player.canNext ? this.iconButton("transport:next", "tv.next", "⏭") : "",
    ].filter(Boolean);
    return buttons.length
      ? '<div class="tv-transport" role="group" aria-label="' +
          h(this.t("tv.playback")) +
          '">' +
          buttons.join("") +
          "</div>"
      : "";
  }

  private volume(player: ReturnType<typeof resolveTvPlayer>) {
    if (
      !player.canMute &&
      !player.canVolumeSet &&
      !player.canVolumeStep &&
      player.volumeLevel === undefined
    )
      return "";
    const stepDown = player.canVolumeStep
      ? this.iconButton("volume:down", "tv.volumeDown", "−")
      : "";
    const stepUp = player.canVolumeStep
      ? this.iconButton("volume:up", "tv.volumeUp", "+")
      : "";
    const mute = player.canMute
      ? this.iconButton(
          "volume:mute",
          player.muted ? "tv.unmute" : "tv.mute",
          player.muted ? "🔇" : "🔊",
        )
      : "";
    const slider = player.canVolumeSet
      ? '<label class="tv-volume-slider"><span class="visually-hidden">' +
        h(this.t("tv.volume")) +
        '</span><input type="range" min="0" max="100" step="1" data-tv-volume value="' +
        (player.volumeLevel === undefined
          ? "0"
          : String(Math.round(player.volumeLevel * 100))) +
        '"' +
        (this.pending ? " disabled" : "") +
        " /></label>"
      : '<span class="tv-volume-readout">' +
        h(this.volumePercent(player.volumeLevel)) +
        "</span>";
    return (
      '<div class="tv-volume" role="group" aria-label="' +
      h(this.t("tv.volume")) +
      '">' +
      mute +
      stepDown +
      slider +
      stepUp +
      "</div>"
    );
  }

  private sourceSelect(player: ReturnType<typeof resolveTvPlayer>) {
    if (!player.canSelectSource) return "";
    return (
      '<label class="tv-source"><span>' +
      h(this.t("tv.source")) +
      "</span><select data-tv-source" +
      (this.pending ? " disabled" : "") +
      ">" +
      player.sourceList
        .map(
          (item) =>
            '<option value="' +
            h(item) +
            '"' +
            (item === player.source ? " selected" : "") +
            ">" +
            h(item) +
            "</option>",
        )
        .join("") +
      "</select></label>"
    );
  }

  private power(player: ReturnType<typeof resolveTvPlayer>) {
    const on = player.canTurnOn
      ? this.iconButton("power:on", "tv.powerOn", this.t("tv.on"))
      : "";
    const off = player.canTurnOff
      ? this.iconButton("power:off", "tv.powerOff", this.t("tv.off"))
      : "";
    if (!on && !off) return "";
    return (
      '<div class="tv-power" role="group" aria-label="' +
      h(this.t("tv.power")) +
      '">' +
      on +
      off +
      "</div>"
    );
  }

  render() {
    const player = this.player();
    const title = this.cfg?.title || player.title || this.t("tv.title");
    const status = player.online
      ? this.stateLabel(player.state)
      : this.t("common.unavailable");
    const subtitle = [player.subtitle, player.source]
      .filter(Boolean)
      .join(" · ");
    const details =
      this.cfg?.show_details !== false &&
      player.online &&
      (player.sourceList.length > 1 || player.canSelectSoundMode);
    const header = this.cardHeader({
      title,
      subtitle: subtitle || undefined,
      kind: "eyebrow",
      action: details ? "tv-details" : null,
      actionLabel: this.t("tv.details"),
      popup: true,
    });
    const body =
      '<div class="tv-status' +
      (!player.online ? " is-offline" : "") +
      '"><span class="tv-state">' +
      h(status) +
      "</span>" +
      (player.subtitle
        ? '<span class="tv-now-playing">' + h(player.subtitle) + "</span>"
        : "") +
      "</div>" +
      this.power(player) +
      this.transport(player) +
      this.volume(player) +
      this.sourceSelect(player) +
      '<small class="tv-feedback" role="status">' +
      h(
        this.pending
          ? this.t("tv.updating")
          : this.feedback
            ? this.t(this.feedback)
            : "",
      ) +
      "</small>";
    return renderCardShell(
      {
        className: "card tv-card",
        label: title,
        header,
        ...(details ? { activation: "button" as const } : {}),
      },
      body,
    );
  }

  details() {
    const player = this.player();
    const sources = player.sourceList
      .map((item) =>
        this.action(
          "source:" + item,
          h(item),
          "tv-drawer-source",
          this.pending || item === player.source,
        ),
      )
      .join("");
    const sound =
      player.canSelectSoundMode && player.soundModes.length
        ? '<label class="tv-drawer-sound"><span>' +
          h(this.t("tv.soundMode")) +
          "</span><select data-tv-sound" +
          (this.pending ? " disabled" : "") +
          ">" +
          player.soundModes
            .map((mode) => {
              const current = player.attributes.sound_mode;
              return (
                '<option value="' +
                h(mode) +
                '"' +
                (mode === current ? " selected" : "") +
                ">" +
                h(mode) +
                "</option>"
              );
            })
            .join("") +
          "</select></label>"
        : "";
    return {
      title: this.cfg?.title || player.title || this.t("tv.title"),
      body:
        (sources
          ? '<section aria-label="' +
            h(this.t("tv.sources")) +
            '"><h3>' +
            h(this.t("tv.sources")) +
            '</h3><div class="tv-drawer-sources">' +
            sources +
            "</div></section>"
          : "") + sound,
      focusHeading: true,
    };
  }

  activate(key: string) {
    if (key === "tv-details") {
      this.open("tv-details");
      return;
    }
    if (key.startsWith("power:")) {
      if (key === "power:on") void this.powerOn();
      if (key === "power:off") void this.powerOff();
      return;
    }
    if (key.startsWith("transport:")) {
      const action = key.split(":")[1];
      if (action === "play") void this.service("media_play");
      if (action === "pause") void this.service("media_pause");
      if (action === "stop") void this.service("media_stop");
      if (action === "previous") void this.service("media_previous_track");
      if (action === "next") void this.service("media_next_track");
      return;
    }
    if (key.startsWith("volume:")) {
      const action = key.split(":")[1];
      if (action === "mute")
        void this.service("volume_mute", {
          is_volume_muted: !this.player().muted,
        });
      if (action === "up") void this.service("volume_up");
      if (action === "down") void this.service("volume_down");
      return;
    }
    if (key.startsWith("source:")) {
      void this.selectSource(key.slice("source:".length));
    }
  }

  private async begin() {
    if (this.pending || !this.player().controlAllowed || !this.player().online)
      return false;
    this.pending = true;
    this.feedback = undefined;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.finish("tv.notConfirmed"), sleepMs);
    this.update();
    return true;
  }

  private finish(message?: TranslationKey) {
    clearTimeout(this.timer);
    this.pending = false;
    if (message) this.feedback = message;
    this.update();
  }

  private async service(service: string, data: Record<string, unknown> = {}) {
    const player = this.player();
    if (!(await this.begin()) || !player.entity || !this.hass?.callService)
      return;
    try {
      await this.hass.callService("media_player", service, data, {
        entity_id: player.entity,
      });
      this.finish();
    } catch {
      this.finish("tv.updateFailed");
    }
  }

  private async supplementalService(
    id: string | undefined,
    domain: "switch" | "button",
    service: string,
  ) {
    if (!(await this.begin()) || !id || !this.hass?.callService) return;
    const owner = deviceForEntity(this.hass, this.player().entity);
    if (deviceForEntity(this.hass, id) !== owner) {
      this.finish("tv.updateFailed");
      return;
    }
    try {
      await this.hass.callService(domain, service, {}, { entity_id: id });
      this.finish();
    } catch {
      this.finish("tv.updateFailed");
    }
  }

  private async powerOn() {
    const player = this.player();
    if (supportsFeature(player.features, MediaPlayerFeature.TURN_ON))
      return this.service("turn_on");
    const supplemental = this.supplemental().power_on_entity;
    const domain = supplemental?.startsWith("button.")
      ? "button"
      : supplemental?.startsWith("switch.")
        ? "switch"
        : undefined;
    if (domain === "button")
      return this.supplementalService(supplemental, "button", "press");
    if (domain === "switch")
      return this.supplementalService(supplemental, "switch", "turn_on");
  }

  private async powerOff() {
    const player = this.player();
    if (supportsFeature(player.features, MediaPlayerFeature.TURN_OFF))
      return this.service("turn_off");
    const supplemental = this.supplemental().power_off_entity;
    const domain = supplemental?.startsWith("button.")
      ? "button"
      : supplemental?.startsWith("switch.")
        ? "switch"
        : undefined;
    if (domain === "button")
      return this.supplementalService(supplemental, "button", "press");
    if (domain === "switch")
      return this.supplementalService(supplemental, "switch", "turn_off");
  }

  private async selectSource(source: string) {
    const player = this.player();
    if (!player.canSelectSource || !player.sourceList.includes(source)) return;
    await this.service("select_source", { source });
  }

  private async selectSoundMode(mode: string) {
    const player = this.player();
    if (!player.canSelectSoundMode || !player.soundModes.includes(mode)) return;
    await this.service("select_sound_mode", { sound_mode: mode });
  }

  private async setVolume(level: number) {
    const player = this.player();
    if (!player.canVolumeSet || !Number.isFinite(level)) return;
    await this.service("volume_set", {
      volume_level: Math.min(1, Math.max(0, level)),
    });
  }
}

const tag = "harborline-tv";
if (!customElements.get(tag)) customElements.define(tag, HarborlineTv);
window.customCards ??= [];
if (!window.customCards.some((entry) => entry.type === tag))
  window.customCards.push({
    type: tag,
    name: "Harborline TV",
    description:
      "Compact television status with power, volume, input and playback controls that follow media_player capabilities.",
    preview: true,
  });
