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
  decodeTvSourceKey,
  encodeTvSourceKey,
  isTvStubPreview,
  mediaPlayerServiceAllowed,
  resolveTvPlayer,
  supplementalEntityAllowed,
  supportsFeature,
  type TvSupplemental,
} from "./tv-capabilities.mjs";

const sleepMs = 20000;
const mdi = (name: string) =>
  `<ha-icon icon="mdi:${name}" aria-hidden="true"></ha-icon>`;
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

  setConfig(cfg: Record<string, unknown>) {
    if (
      typeof cfg?.entity === "string" &&
      cfg.entity.trim() &&
      !mediaEntity(cfg.entity)
    )
      throw Error("Choose a valid media_player entity.");
    super.setConfig({
      show_details: true,
      ...cfg,
      supplemental: {
        power_on_entity:
          typeof cfg.power_on_entity === "string"
            ? cfg.power_on_entity
            : undefined,
        power_off_entity:
          typeof cfg.power_off_entity === "string"
            ? cfg.power_off_entity
            : undefined,
      } satisfies TvSupplemental,
    });
  }

  constructor() {
    super();
    this.pending = false;
    const onChange = (event: Event) => {
      const target = event.target as HTMLElement;
      const source = target.closest<HTMLSelectElement>(
        "select[data-tv-source]",
      );
      if (source?.value) this.selectSource(source.value);
      const sound = target.closest<HTMLSelectElement>("select[data-tv-sound]");
      if (sound?.value) this.selectSoundMode(sound.value);
      const volume = target.closest<HTMLInputElement>("input[data-tv-volume]");
      if (volume && !volume.disabled)
        this.setVolume(Number(volume.value) / 100);
    };
    this.content.addEventListener("change", onChange);
    this.dialog.addEventListener("change", onChange);
    this.dialog.addEventListener("click", (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>(
        "button[data-action]",
      );
      if (button && !button.disabled)
        this.activate(button.dataset.action ?? "");
    });
  }

  private supplemental(): TvSupplemental {
    return {
      power_on_entity: this.cfg?.power_on_entity,
      power_off_entity: this.cfg?.power_off_entity,
    };
  }

  private supplementalIntentEntity(
    intent: "power_on" | "power_off",
  ): string | undefined {
    const raw =
      intent === "power_on"
        ? this.supplemental().power_on_entity
        : this.supplemental().power_off_entity;
    return typeof raw === "string" && raw.trim() ? raw.trim() : undefined;
  }

  private supplementalDomain(
    id: string | undefined,
  ): "switch" | "button" | undefined {
    if (id?.startsWith("button.")) return "button";
    if (id?.startsWith("switch.")) return "switch";
    return undefined;
  }

  private configuredDevice() {
    const device = this.cfg?.device;
    return typeof device === "string" ? device.trim() : device;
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
        ? this.iconButton(
            "transport:previous",
            "tv.previous",
            mdi("skip-previous"),
          )
        : "",
      showPlay
        ? this.iconButton("transport:play", "tv.play", mdi("play"))
        : showPause
          ? this.iconButton("transport:pause", "tv.pause", mdi("pause"))
          : "",
      player.canStop
        ? this.iconButton("transport:stop", "tv.stop", mdi("stop"))
        : "",
      player.canNext
        ? this.iconButton("transport:next", "tv.next", mdi("skip-next"))
        : "",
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
      ? this.iconButton("volume:down", "tv.volumeDown", mdi("minus"))
      : "";
    const stepUp = player.canVolumeStep
      ? this.iconButton("volume:up", "tv.volumeUp", mdi("plus"))
      : "";
    const mute = player.canMute
      ? this.iconButton(
          "volume:mute",
          player.muted ? "tv.unmute" : "tv.mute",
          mdi(player.muted ? "volume-off" : "volume-high"),
        )
      : "";
    const slider = player.canVolumeSet
      ? '<label class="tv-volume-slider"><span class="visually-hidden">' +
        h(this.t("tv.volume")) +
        '</span><input type="range" min="0" max="100" step="1" data-tv-volume' +
        (player.volumeLevel === undefined || this.pending ? " disabled" : "") +
        (player.volumeLevel === undefined
          ? ""
          : ' value="' + String(Math.round(player.volumeLevel * 100)) + '"') +
        (player.volumeLevel === undefined
          ? ' aria-valuetext="' + h(this.t("common.unavailable")) + '"'
          : "") +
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

  private selectOptions(
    list: string[],
    selected: string | undefined,
    placeholder: TranslationKey,
  ) {
    const blank =
      '<option value="" disabled' +
      (selected ? "" : " selected") +
      ">" +
      h(this.t(placeholder)) +
      "</option>";
    return (
      blank +
      list
        .map(
          (item) =>
            '<option value="' +
            h(item) +
            '"' +
            (item === selected ? " selected" : "") +
            ">" +
            h(item) +
            "</option>",
        )
        .join("")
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
      this.selectOptions(
        player.sourceList,
        player.selectedSource,
        "tv.chooseSource",
      ) +
      "</select></label>"
    );
  }

  private power(player: ReturnType<typeof resolveTvPlayer>) {
    const on = player.canTurnOn
      ? this.iconButton("power:on", "tv.powerOn", mdi("power"))
      : "";
    const off = player.canTurnOff
      ? this.iconButton("power:off", "tv.powerOff", mdi("power-off"))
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
    if (!player.entity) {
      const preview = isTvStubPreview(this.cfg ?? {});
      const message = preview
        ? this.t("tv.configurePreview")
        : player.bindingIssue === "ambiguous"
          ? this.t("tv.ambiguousDevice")
          : this.t("tv.unresolvedDevice");
      return renderCardShell(
        {
          className: "card tv-card",
          label: title,
          header: this.cardHeader({ title, kind: "eyebrow" }),
        },
        '<p class="tv-empty" role="status">' + h(message) + "</p>",
      );
    }
    const status = player.online
      ? this.stateLabel(player.state)
      : this.t("common.unavailable");
    const headerSubtitle = [player.subtitle, player.sourceLabel]
      .filter(Boolean)
      .join(" · ");
    const details =
      this.cfg?.show_details !== false &&
      player.online &&
      (player.canSelectSource || player.canSelectSoundMode);
    const header = this.cardHeader({
      title,
      subtitle: headerSubtitle || undefined,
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
      "</span></div>" +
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
    const sources =
      player.canSelectSource &&
      player.sourceList
        .map((item) => {
          const selected = item === player.selectedSource;
          return this.action(
            encodeTvSourceKey(item),
            h(item),
            "tv-drawer-source",
            this.pending,
          ).replace(
            "<button ",
            '<button aria-pressed="' + String(selected) + '" ',
          );
        })
        .join("");
    const sound =
      player.canSelectSoundMode && player.soundModes.length
        ? '<label class="tv-drawer-sound"><span>' +
          h(this.t("tv.soundMode")) +
          "</span><select data-tv-sound" +
          (this.pending ? " disabled" : "") +
          ">" +
          this.selectOptions(
            player.soundModes,
            player.selectedSoundMode,
            "tv.chooseSoundMode",
          ) +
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
      if (action === "mute") {
        const player = this.player();
        if (!player.mutedKnown) return;
        void this.service("volume_mute", {
          is_volume_muted: !player.muted,
        });
      }
      if (action === "up") void this.service("volume_up");
      if (action === "down") void this.service("volume_down");
      return;
    }
    if (key.startsWith("source:")) {
      const player = this.player();
      const source = decodeTvSourceKey(key, player.sourceList);
      if (source) void this.selectSource(source);
    }
  }

  private async begin() {
    const player = this.player();
    if (
      this.pending ||
      !player.entity ||
      !this.hass?.callService ||
      !player.online ||
      !player.controlAllowed
    )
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
    if (!mediaPlayerServiceAllowed(player, service, data)) return;
    if (!(await this.begin())) return;
    const latest = this.player();
    if (
      latest.entity !== player.entity ||
      !mediaPlayerServiceAllowed(latest, service, data)
    ) {
      this.finish();
      return;
    }
    const hass = this.hass;
    if (!hass) {
      this.finish();
      return;
    }
    const callService = hass.callService;
    if (typeof callService !== "function") {
      this.finish();
      return;
    }
    try {
      await callService("media_player", service, data, {
        entity_id: latest.entity,
      });
      this.finish();
    } catch {
      this.finish("tv.updateFailed");
    }
  }

  private supplementalStillRequired(
    player: ReturnType<typeof resolveTvPlayer>,
    intent: "power_on" | "power_off",
  ) {
    return intent === "power_on"
      ? !supportsFeature(player.features, MediaPlayerFeature.TURN_ON)
      : !supportsFeature(player.features, MediaPlayerFeature.TURN_OFF);
  }

  private async supplementalService(intent: "power_on" | "power_off") {
    const player = this.player();
    const id = this.supplementalIntentEntity(intent);
    const domain = this.supplementalDomain(id);
    const owner = deviceForEntity(this.hass, player.entity);
    const service =
      domain === "button"
        ? "press"
        : intent === "power_on"
          ? "turn_on"
          : "turn_off";
    if (
      !id ||
      !domain ||
      !player.entity ||
      !this.hass?.callService ||
      !player.online ||
      !player.controlAllowed ||
      !this.supplementalStillRequired(player, intent) ||
      !supplementalEntityAllowed(this.hass, id, owner, domain)
    )
      return;
    const snapshot = {
      entity: player.entity,
      device: this.configuredDevice(),
      configEntity: this.cfg?.entity,
      supplementalId: id,
      owner,
      domain,
      service,
      intent,
    };
    if (!(await this.begin())) return;
    const currentId = this.supplementalIntentEntity(intent);
    const currentDomain = this.supplementalDomain(currentId);
    const latest = this.player();
    const latestOwner = deviceForEntity(this.hass, latest.entity);
    const callService = this.hass?.callService;
    if (
      !callService ||
      !currentId ||
      currentDomain !== snapshot.domain ||
      currentId !== snapshot.supplementalId ||
      latest.entity !== snapshot.entity ||
      !latest.online ||
      !latest.controlAllowed ||
      !this.supplementalStillRequired(latest, intent) ||
      this.configuredDevice() !== snapshot.device ||
      this.cfg?.entity !== snapshot.configEntity ||
      latestOwner !== snapshot.owner ||
      (typeof snapshot.device === "string" &&
        snapshot.device &&
        latestOwner !== snapshot.device) ||
      !supplementalEntityAllowed(
        this.hass,
        currentId,
        latestOwner,
        snapshot.domain,
      )
    ) {
      this.finish();
      return;
    }
    try {
      await callService(
        snapshot.domain,
        snapshot.service,
        {},
        {
          entity_id: currentId,
        },
      );
      this.finish();
    } catch {
      this.finish("tv.updateFailed");
    }
  }

  private async powerOn() {
    const player = this.player();
    if (supportsFeature(player.features, MediaPlayerFeature.TURN_ON))
      return this.service("turn_on");
    return this.supplementalService("power_on");
  }

  private async powerOff() {
    const player = this.player();
    if (supportsFeature(player.features, MediaPlayerFeature.TURN_OFF))
      return this.service("turn_off");
    return this.supplementalService("power_off");
  }

  private async selectSource(source: string) {
    if (!source || source === this.player().selectedSource) return;
    await this.service("select_source", { source });
  }

  private async selectSoundMode(mode: string) {
    if (!mode) return;
    await this.service("select_sound_mode", { sound_mode: mode });
  }

  private async setVolume(level: number) {
    if (!Number.isFinite(level)) return;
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
