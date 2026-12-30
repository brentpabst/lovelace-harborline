import { translate, resolveLocale } from "../localization/locale.mjs";
import type { TranslationKey } from "../localization/catalogs.mjs";
import type { EditorAdapter } from "../ui/editor-schema.mjs";
import {
  asObjectField,
  choice,
  device,
  entity,
  field,
  flag,
  form,
  normalizedEditor,
  records,
  section,
  text,
} from "../ui/editor-schema.mjs";
import {
  describeDeviceRoles,
  deviceForEntity,
  resolveDeviceRoles,
  type DeviceRole,
} from "../device-entities.mjs";
import { isEntityId as id } from "../entity-id.mjs";
import type { HomeAssistant, EntityState, LovelaceCard } from "../types.js";
import { asset } from "../ui/assets.mjs";
import { attachHarborlineCardType } from "../ui/drawers.mjs";
import {
  connect,
  createCardShell,
  makeCardHeader,
  mountCardShell,
} from "../ui/chrome.mjs";
const cssUrl = "__HARBORLINE_CSS__security-cameras-01.css__";
const LIVE_RETRY_DELAYS_MS = [500, 1_000, 2_000, 4_000, 8_000] as const;
interface CameraNodeFactory {
  <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className?: string,
    text?: string,
  ): HTMLElementTagNameMap[K];
  (tag: string, className?: string, text?: string): HTMLElement;
}
const el: CameraNodeFactory = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};
const available = (state: EntityState) =>
  state && !["unavailable", "unknown", "off"].includes(state.state);
const list = (c) => (Array.isArray(c) ? c : []);
const eventRole = (
  types: readonly string[],
  deviceClass?: string,
): DeviceRole => ({
  domains: ["event"],
  match: ({ state }) => {
    const declared = state.attributes.event_types;
    return (
      Array.isArray(declared) &&
      declared.length > 0 &&
      declared.every(
        (value) => typeof value === "string" && types.includes(value),
      ) &&
      (!deviceClass ||
        !state.attributes.device_class ||
        state.attributes.device_class === deviceClass)
    );
  },
});
const cameraRoles = {
  camera: { domains: ["camera"] },
  motion: { domains: ["binary_sensor"], deviceClasses: ["motion"] },
  ring: eventRole(["ring"], "doorbell"),
  motionEvent: eventRole(["motion"], "motion"),
  smart: eventRole(["person", "vehicle", "car", "animal", "pet", "package"]),
} satisfies Record<string, DeviceRole>;

/** Read-only, device-scoped discovery; explicit detector mappings remain authoritative. */
export function discoverCameraEntries(
  config: CameraConfig,
  hass?: HomeAssistant,
) {
  const keys = new Set<string>();
  let unresolved = 0;
  const entries: CameraEntry[] = [];
  for (const row of list(config?.cameras)) {
    const x: CameraBinding = typeof row === "string" ? { entity: row } : row;
    if (!x) continue;
    const detected = x.device
      ? resolveDeviceRoles(hass, {
          device: x.device,
          roles: cameraRoles,
          overrides: { camera: x.entity },
        })
      : {};
    const entity = detected.camera ?? x.entity;
    if (!id(entity, "camera") || keys.has(entity)) {
      if (x.device) unresolved++;
      continue;
    }
    keys.add(entity);
    const sameDevice = x.device && deviceForEntity(hass, entity) === x.device;
    const implicit = !sameDevice
      ? []
      : ([
          detected.ring && { entity: detected.ring, priority: "ring" },
          detected.motionEvent && {
            entity: detected.motionEvent,
            defaultLabel: "cameras.motion",
            priority: "motion",
          },
          detected.smart && { entity: detected.smart },
        ].filter(Boolean) as CameraDetection[]);
    const detections = list(x.detections ?? implicit)
      .map((d) =>
        typeof d === "string"
          ? { entity: d, defaultLabel: "cameras.detection" }
          : d,
      )
      .filter((d) => id(d?.entity, "binary_sensor") || id(d?.entity, "event"))
      .map((d) => ({
        entity: d.entity,
        label: d.label,
        defaultLabel: d.defaultLabel,
        labels: d.labels,
        priority: d.priority === "ring" ? 3 : d.priority === "motion" ? 1 : 2,
      }));
    const motion =
      x.motion ?? (sameDevice && detected.motion ? [detected.motion] : []);
    entries.push({
      entity,
      name: x.name,
      motion: list(Array.isArray(motion) ? motion : [motion]).filter((k) =>
        id(k, "binary_sensor"),
      ),
      detections,
    });
  }
  return { entries, unresolved };
}
class HarborlineSecurityCameras extends HTMLElement {
  declare _hass: HomeAssistant;
  declare config: CameraConfig;
  declare entries: CameraEntry[];
  declare unresolvedCameras: number;
  declare observer: IntersectionObserver;
  declare ranking: string[];
  declare views: Map<
    string,
    {
      option: HTMLButtonElement;
      image: HTMLImageElement;
      label: HTMLElement;
      status: HTMLElement;
    }
  >;
  declare serial: number;
  declare visible: boolean;
  declare paused: boolean;
  declare manual: boolean;
  declare active: string;
  declare visibility: () => void;
  declare timer: ReturnType<typeof setTimeout>;
  declare feature: HTMLDivElement;
  declare featureName: HTMLElement;
  declare featureStatus: HTMLElement;
  declare feedMount: HTMLDivElement;
  declare resume: HTMLButtonElement;
  declare liveCard: CameraElement;
  declare liveEntity: string;
  declare liveMode: boolean;
  declare livePending: boolean;
  declare liveRetryAttempt: number;
  declare liveRetryTimer: ReturnType<typeof setTimeout>;
  declare still: HTMLImageElement;
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    connect(this, this.shadowRoot);
    this.serial = 0;
    this.livePending = false;
    this.liveRetryAttempt = 0;
    this.manual = false;
    this.ranking = [];
    this.paused = false;
    this.views = new Map();
  }
  static getStubConfig(
    hass: HomeAssistant,
    entities: string[] = [],
    entitiesFallback: string[] = [],
  ) {
    const firstCamera = [...entities, ...entitiesFallback].find((entity) =>
      id(entity, "camera"),
    );
    const assigned = deviceForEntity(hass, firstCamera);
    return {
      cameras: assigned
        ? [{ device: assigned }]
        : firstCamera
          ? [firstCamera]
          : [],
    };
  }
  static getConfigForm(config: Record<string, unknown> = {}) {
    const detection = records(
      "detections",
      {
        entity: asObjectField(
          entity("entity", ["event", "binary_sensor"], true),
          "Detection entity",
        ),
        label: asObjectField(text("label"), "Display label"),
        priority: asObjectField(
          choice("priority", [
            { value: "ring", label: "Doorbell ring" },
            { value: "detection", label: "Normal detection" },
            { value: "motion", label: "Motion" },
          ]),
          "Priority",
        ),
        labels: asObjectField(
          records(
            "labels",
            {
              event: asObjectField(
                { ...text("event"), required: true },
                "Event type",
              ),
              label: asObjectField(
                { ...text("label"), required: true },
                "Display label",
              ),
            },
            "event",
          ),
          "Event type labels",
        ),
      },
      "entity",
    );
    return form(
      [
        records(
          "cameras",
          {
            device: asObjectField(
              device("device", [{ domain: "camera" }]),
              "Camera device",
            ),
            name: asObjectField(text("name"), "Display name (optional)"),
            entity: asObjectField(
              entity("entity", ["camera"]),
              "Camera entity override (optional)",
            ),
            motion: asObjectField(
              entity("motion", ["binary_sensor"], false, true),
              "Advanced: motion sensors",
            ),
            detections: asObjectField(detection, "Advanced: detection sources"),
          },
          "entity",
          true,
        ),
        text("title"),
        flag("auto_select", true),
        section(
          "advanced",
          "Advanced display options",
          [
            ...(config.auto_select === false
              ? []
              : [
                  field("event_hold_seconds", {
                    number: {
                      min: 5,
                      max: 300,
                      step: 1,
                      mode: "box",
                      unit_of_measurement: "s",
                    },
                  }),
                ]),
          ],
          true,
        ),
      ],
      {
        event_hold_seconds: "Detection hold time",
        auto_select: "Automatic camera selection",
      },
      {
        cameras:
          "Choose one device per feed. A unique stream is assigned automatically; choose an entity directly for multiple streams or when no device exists. Optional, unambiguous motion and known event detections are discovered from registry metadata. Explicit detection mappings override discovery.",
        auto_select:
          "Automatically prefer doorbell rings, then detections, then motion. Manual selection holds until Resume automatic.",
        event_hold_seconds:
          "How long to keep a detected camera selected (default 40 seconds).",
      },
    );
  }
  static getEditorAdapters(): EditorAdapter[] {
    return [
      {
        path: ["cameras"],
        project: (value) =>
          Array.isArray(value)
            ? value.map((entry) => {
                if (typeof entry === "string") return { entity: entry };
                return {
                  ...entry,
                  ...(typeof entry.motion === "string"
                    ? { motion: [entry.motion] }
                    : {}),
                  ...(Array.isArray(entry.detections)
                    ? {
                        detections: entry.detections.map((d) =>
                          typeof d === "string"
                            ? { entity: d, label: "Detection" }
                            : {
                                ...d,
                                ...(d.labels &&
                                typeof d.labels === "object" &&
                                !Array.isArray(d.labels)
                                  ? {
                                      labels: Object.entries(d.labels).map(
                                        ([event, label]) => ({ event, label }),
                                      ),
                                    }
                                  : {}),
                              },
                        ),
                      }
                    : {}),
                };
              })
            : value,
        restore: (value) =>
          Array.isArray(value)
            ? value.map((entry) => ({
                ...entry,
                ...(Array.isArray(entry.detections)
                  ? {
                      detections: entry.detections.map((d) => ({
                        ...d,
                        ...(Array.isArray(d.labels)
                          ? {
                              labels: Object.fromEntries(
                                d.labels.map((pair) => [
                                  pair.event,
                                  pair.label,
                                ]),
                              ),
                            }
                          : {}),
                      })),
                    }
                  : {}),
              }))
            : value,
      },
    ];
  }
  static getConfigElement() {
    return normalizedEditor(
      (config) => this.getConfigForm(config),
      this.getEditorAdapters(),
      {
        describe(config, hass) {
          return list(config.cameras).flatMap((row, index) => {
            if (!row?.device) return [];
            const stream = resolveDeviceRoles(hass, {
              device: row.device,
              roles: { camera: cameraRoles.camera },
              overrides: { camera: row.entity },
            });
            const own =
              stream.camera &&
              deviceForEntity(hass, stream.camera) === row.device;
            return describeDeviceRoles(
              hass,
              {
                device: row.device,
                roles: {
                  camera: cameraRoles.camera,
                  ...(own && row.motion === undefined
                    ? { motion: cameraRoles.motion }
                    : {}),
                  ...(own && row.detections === undefined
                    ? {
                        ring: cameraRoles.ring,
                        motionEvent: cameraRoles.motionEvent,
                        smart: cameraRoles.smart,
                      }
                    : {}),
                },
                overrides: { camera: row.entity },
              },
              {
                camera: "Camera " + (index + 1),
                motion: "Motion sensor",
                ring: "Doorbell event",
                motionEvent: "Motion event",
                smart: "Smart detection",
              },
            );
          });
        },
      },
    );
  }
  setConfig(config: CameraConfig) {
    const assigned = discoverCameraEntries(config, this._hass);
    if (!assigned.entries.length && !assigned.unresolved)
      throw new Error("Configure at least one camera device or entity.");
    this.config = config;
    this.applyEntries(assigned);
  }
  applyEntries(assigned: ReturnType<typeof discoverCameraEntries>) {
    this.entries = assigned.entries;
    this.unresolvedCameras = assigned.unresolved;
    this.manual = false;
    this.active = null;
    this.paused = false;
    this.build();
    this.update();
  }
  getCardSize() {
    return 5;
  }
  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: "auto" };
  }
  get locale() {
    return resolveLocale(this._hass);
  }
  set hass(value: HomeAssistant) {
    const priorLocale = this.locale;
    this._hass = value;
    this.toggleAttribute(
      "harborline-ui-dark",
      value?.themes?.darkMode === true,
    );
    if (
      this.config?.cameras?.some(
        (row) => typeof row === "object" && row?.device,
      )
    ) {
      const assigned = discoverCameraEntries(this.config, value);
      if (
        this.unresolvedCameras !== assigned.unresolved ||
        JSON.stringify(this.entries) !== JSON.stringify(assigned.entries)
      ) {
        this.applyEntries(assigned);
        return;
      }
    }
    if (priorLocale !== this.locale && this.entries) this.build();
    this.update();
  }
  connectedCallback() {
    if (!this.visibility) this.visibility = () => this.update();
    attachHarborlineCardType(this.shadowRoot);
    document.addEventListener("visibilitychange", this.visibility);
    this.observer = new IntersectionObserver(([e]) => {
      this.visible = e.isIntersecting;
      this.update();
    });
    this.observer.observe(this);
    this.update();
  }
  disconnectedCallback() {
    this.observer?.disconnect();
    document.removeEventListener("visibilitychange", this.visibility);
    clearTimeout(this.timer);
    this.visible = false;
    this.stopFeed();
  }
  build() {
    this.stopFeed();
    const style = el("link");
    style.rel = "stylesheet";
    style.href = cssUrl;
    const card = createCardShell({
      className: "shell",
      label: this.config.title || translate(this.locale, "cameras.title"),
    });
    const head = makeCardHeader({
      title: this.config.title || translate(this.locale, "cameras.title"),
    });
    const feature = el("div", "feature");
    feature.tabIndex = -1;
    this.feature = feature;
    this.feedMount = el("div", "feed");
    this.feedMount.dataset.harborlineStopSurface = "";
    this.featureStatus = el("p", "tag");
    this.featureName = el("p", "name");
    feature.append(this.feedMount, this.featureStatus, this.featureName);
    const choices = el("div", "choices");
    choices.setAttribute(
      "aria-label",
      translate(this.locale, "cameras.choose"),
    );
    choices.setAttribute("role", "group");
    this.views = new Map();
    for (const camera of this.entries) {
      const option = el("button", "choice");
      option.type = "button";
      const image = el("img", "thumb");
      image.alt = "";
      const label = el("span", "label");
      const status = el("span", "choice-status");
      option.append(image, label, status);
      option.addEventListener("click", (event) => {
        this.select(camera.entity);
        if (event.detail === 0 && !option.getClientRects().length)
          this.feature.focus();
      });
      this.views.set(camera.entity, { option, image, label, status });
      choices.append(option);
    }
    this.resume = el(
      "button",
      "resume",
      translate(this.locale, "cameras.resume"),
    );
    this.resume.type = "button";
    this.resume.addEventListener("click", () => {
      this.manual = false;
      this.update();
    });
    const foot = el("div", "foot");
    foot.append(
      el(
        "span",
        "",
        this.unresolvedCameras
          ? translate(this.locale, "cameras.overrides")
          : translate(this.locale, "cameras.openFeed"),
      ),
      this.resume,
    );
    mountCardShell(card, { header: head, content: [feature, choices, foot] });
    const base = el("link");
    base.rel = "stylesheet";
    base.href = asset("dashboard/styles/cards/base-refined.css");
    if (!this.entries.length) {
      this.featureStatus.textContent = translate(
        this.locale,
        "cameras.unavailable",
      );
      this.featureName.textContent = translate(
        this.locale,
        "cameras.selectEntity",
      );
      this.resume.hidden = true;
    }
    this.shadowRoot.replaceChildren(base, style, card);
    attachHarborlineCardType(this.shadowRoot);
  }
  state(e) {
    return this._hass?.states?.[e];
  }
  label(c) {
    return (
      c.name ||
      this.state(c.entity)?.attributes?.friendly_name ||
      c.entity.slice(7).replaceAll("_", " ")
    );
  }
  rank(c) {
    const now = Date.now();
    const cfgWindow = Number(this.config.event_hold_seconds ?? 40);
    const eventWindow =
      1000 *
      (Number.isFinite(cfgWindow) ? Math.max(5, Math.min(300, cfgWindow)) : 40);
    const newest = (items) =>
      items.sort((l, r) => r.priority - l.priority || r.time - l.time)[0];
    const signal = (d) => {
      const s = this.state(d.entity);
      if (d.entity.startsWith("event.")) {
        const time = Date.parse(s?.state);
        if (
          !Number.isFinite(time) ||
          time > now + 3000 ||
          now - time > eventWindow
        )
          return null;
        const kind = String(s?.attributes?.event_type ?? "");
        const ring = d.priority === 3 || /doorbell|^ring$/.test(kind);
        const mapped =
          d.labels && Object.hasOwn(d.labels, kind)
            ? d.labels[kind]
            : undefined;
        const kinds: Record<string, TranslationKey> = {
          person: "cameras.person",
          vehicle: "cameras.vehicle",
          car: "cameras.vehicle",
          animal: "cameras.animal",
          pet: "cameras.animal",
          package: "cameras.package",
          motion: "cameras.motion",
          ring: "cameras.ring",
        };
        const word = Object.hasOwn(kinds, kind)
          ? translate(this.locale, kinds[kind])
          : /^[a-z][a-z0-9_ -]{0,24}$/i.test(kind)
            ? kind[0].toUpperCase() + kind.slice(1).replaceAll("_", " ")
            : translate(this.locale, "cameras.detection");
        return {
          label:
            mapped ||
            d.label ||
            (d.defaultLabel
              ? translate(this.locale, d.defaultLabel)
              : undefined) ||
            (ring ? translate(this.locale, "cameras.ring") : word),
          time,
          priority: ring ? 3 : d.priority === 1 ? 1 : 2,
          expires: time + eventWindow,
        };
      }
      return s?.state === "on"
        ? {
            label:
              d.label ||
              (d.defaultLabel
                ? translate(this.locale, d.defaultLabel)
                : translate(this.locale, "cameras.detection")),
            time: Date.parse(s.last_changed) || 0,
            priority: d.priority,
          }
        : null;
    };
    return (
      newest(
        [
          ...c.detections,
          ...c.motion.map((entity) => ({
            entity,
            label: translate(this.locale, "cameras.motion"),
            priority: 1,
          })),
        ]
          .map(signal)
          .filter(Boolean),
      ) ?? { label: "", priority: 0, time: 0 }
    );
  }
  select(entity) {
    this.active = entity;
    this.manual = true;
    this.update();
  }
  // Keep the native player mounted on state updates. Only replace on camera change or hiding.
  stopFeed() {
    this.serial++;
    clearTimeout(this.liveRetryTimer);
    this.liveRetryTimer = undefined;
    this.liveRetryAttempt = 0;
    this.livePending = false;
    this.liveEntity = null;
    this.liveCard = null;
    this.feedMount?.replaceChildren();
  }
  scheduleLiveRetry(camera: CameraEntry, allowLive: boolean) {
    if (
      !allowLive ||
      this.liveRetryAttempt >= LIVE_RETRY_DELAYS_MS.length ||
      this.liveRetryTimer
    )
      return;
    const delay =
      LIVE_RETRY_DELAYS_MS[
        Math.min(this.liveRetryAttempt, LIVE_RETRY_DELAYS_MS.length - 1)
      ];
    const serial = this.serial;
    const entity = camera.entity;
    this.liveRetryTimer = setTimeout(() => {
      this.liveRetryTimer = undefined;
      if (serial !== this.serial || !this.isConnected) return;
      if (this.liveEntity !== entity || this.liveMode !== allowLive) return;
      if (this.liveCard || this.livePending) return;
      this.liveRetryAttempt++;
      this.attachLivePlayer(camera, allowLive, serial);
    }, delay);
  }
  attachLivePlayer(camera: CameraEntry, allowLive: boolean, serial: number) {
    if (!allowLive || serial !== this.serial || !this.isConnected) return;
    this.livePending = true;
    void (async () => {
      try {
        const helpers = await (
          window as unknown as Window & {
            loadCardHelpers(): Promise<{
              createCardElement(config: Record<string, unknown>): CameraElement;
            }>;
          }
        ).loadCardHelpers();
        if (
          serial !== this.serial ||
          !this.isConnected ||
          this.liveEntity !== camera.entity ||
          this.liveMode !== allowLive
        )
          return;
        const native = helpers.createCardElement({
          type: "picture-entity",
          entity: camera.entity,
          camera_image: camera.entity,
          camera_view: "live",
          show_name: false,
          show_state: false,
          tap_action: { action: "none" },
          hold_action: { action: "none" },
          double_tap_action: { action: "none" },
        });
        if (
          serial !== this.serial ||
          !this.isConnected ||
          this.liveEntity !== camera.entity ||
          this.liveMode !== allowLive
        )
          return;
        native.hass = this._hass;
        this.liveCard = native;
        this.livePending = false;
        this.liveRetryAttempt = 0;
        this.feedMount.replaceChildren(native);
      } catch {
        this.livePending = false;
        if (
          serial !== this.serial ||
          !this.isConnected ||
          this.liveEntity !== camera.entity ||
          this.liveMode !== allowLive
        )
          return;
        this.scheduleLiveRetry(camera, allowLive);
      }
    })();
  }
  snapshot(camera, image) {
    const picture = this.state(camera.entity)?.attributes?.entity_picture;
    if (
      typeof picture === "string" &&
      picture.startsWith("/api/camera_proxy/")
    ) {
      if (image.getAttribute("src") !== picture)
        image.setAttribute("src", picture);
    } else image.removeAttribute("src");
  }
  setFeed(camera, allowLive) {
    if (this.liveEntity === camera.entity && this.liveMode === allowLive) {
      if (this.liveCard) this.liveCard.hass = this._hass;
      if (this.still?.isConnected) this.snapshot(camera, this.still);
      if (
        allowLive &&
        !this.liveCard &&
        !this.livePending &&
        !this.liveRetryTimer
      )
        this.scheduleLiveRetry(camera, allowLive);
      return;
    }
    this.stopFeed();
    this.liveEntity = camera.entity;
    this.liveMode = allowLive;
    this.still = el("img", "still");
    this.still.alt = this.label(camera);
    this.snapshot(camera, this.still);
    this.feedMount.append(this.still);
    if (!allowLive) return;
    this.attachLivePlayer(camera, allowLive, this.serial);
  }
  update() {
    if (!this.entries?.length || !this._hass) return;
    const ranks = this.entries.map((c, index) => ({
      c,
      index,
      ...this.rank(c),
    }));
    const ordered = ranks.filter(({ c }) => available(this.state(c.entity)));
    const preferred =
      ordered
        .filter((r) => r.priority)
        .sort(
          (l, r) =>
            r.priority - l.priority || r.time - l.time || l.index - r.index,
        )[0] ??
      ordered[0] ??
      ranks[0];
    const now = Date.now();
    const manual = this.manual;
    clearTimeout(this.timer);
    const expiry = Math.min(...ranks.map((r) => r.expires ?? Infinity));
    if (this.isConnected && Number.isFinite(expiry))
      this.timer = setTimeout(
        () => this.update(),
        Math.max(20, expiry - now + 20),
      );
    const automatic = this.config.auto_select !== false;
    if (!this.active || (automatic && !manual))
      this.active = preferred.c.entity;
    const selected = ranks.find((r) => r.c.entity === this.active) ?? preferred;
    for (const r of ranks) {
      const { option, image, label, status } = this.views.get(r.c.entity);
      const isActive = r.c.entity === this.active;
      option.setAttribute("aria-pressed", String(isActive));
      label.textContent = this.label(r.c);
      const canView = available(this.state(r.c.entity));
      status.textContent = canView
        ? r.label
        : translate(this.locale, "cameras.offline");
      this.snapshot(r.c, image);
    }
    this.featureName.textContent = this.label(selected.c);
    const canView = available(this.state(selected.c.entity));
    this.featureStatus.textContent = canView
      ? selected.label
        ? selected.priority === 3
          ? selected.label
          : translate(this.locale, "cameras.detected", {
              label: selected.label,
            })
        : translate(this.locale, "cameras.view")
      : translate(this.locale, "cameras.unavailable");
    this.resume.hidden = !manual || !automatic;
    if (this.isConnected)
      this.setFeed(
        selected.c,
        Boolean(
          canView &&
          Number(
            this.state(selected.c.entity)?.attributes?.supported_features,
          ) & 2 &&
          this.visible === true &&
          !document.hidden,
        ),
      );
  }
}
if (!customElements.get("harborline-security-cameras"))
  customElements.define(
    "harborline-security-cameras",
    HarborlineSecurityCameras,
  );
(
  window as typeof window & {
    customCards?: Array<{
      type: string;
      name: string;
      description: string;
      preview?: boolean;
    }>;
  }
).customCards ??= [];
if (
  !(
    window as typeof window & {
      customCards?: Array<{
        type: string;
        name: string;
        description: string;
        preview?: boolean;
      }>;
    }
  ).customCards.some((c) => c.type === "harborline-security-cameras")
)
  (
    window as typeof window & {
      customCards?: Array<{
        type: string;
        name: string;
        description: string;
        preview?: boolean;
      }>;
    }
  ).customCards.push({
    type: "harborline-security-cameras",
    name: "Harborline Security Cameras",
    description: "Featured exterior stream and camera selectors.",
  });

interface CameraDetection {
  entity: string;
  label?: string;
  defaultLabel?: "cameras.motion" | "cameras.detection";
  labels?: Record<string, string>;
  priority?: string;
}
interface CameraBinding {
  device?: string;
  entity?: string;
  name?: string;
  motion?: string | string[];
  detections?: Array<string | CameraDetection>;
}
interface CameraConfig {
  title?: string;
  auto_select?: boolean;
  event_hold_seconds?: number;
  cameras: Array<string | CameraBinding>;
}
interface CameraEntry {
  entity: string;
  name?: string;
  motion: string[];
  detections: Array<Omit<CameraDetection, "priority"> & { priority: number }>;
}
type CameraElement = LovelaceCard;
