import type { EditorAdapter } from "../ui/editor-schema.mjs";
import {
  asObjectField,
  choice,
  entity,
  field,
  flag,
  form,
  normalizedEditor,
  records,
  text,
} from "../ui/editor-schema.mjs";
import { isEntityId as id } from "../entity-id.mjs";
import type { HomeAssistant, EntityState, LovelaceCard } from "../types.js";
import { asset } from "../ui/assets.mjs";
import { attachHarborlineCardType } from "../ui/drawers.mjs";
import { connect, createCardShell } from "../ui/chrome.mjs";
const cssUrl = "__HARBORLINE_CSS__security-cameras-01.css__";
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
class HarborlineSecurityCameras extends HTMLElement {
  declare _hass: HomeAssistant;
  declare config: CameraConfig;
  declare entries: CameraEntry[];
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
  declare still: HTMLImageElement;
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    connect(this, this.shadowRoot);
    this.serial = 0;
    this.manual = false;
    this.ranking = [];
    this.paused = false;
    this.views = new Map();
  }
  static getStubConfig(
    _hass: HomeAssistant,
    entities: string[] = [],
    entitiesFallback: string[] = [],
  ) {
    const firstCamera = [...entities, ...entitiesFallback].find((entity) =>
      id(entity, "camera"),
    );
    return { cameras: firstCamera ? [firstCamera] : [] };
  }
  static getConfigForm() {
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
        text("title"),
        records(
          "cameras",
          {
            entity: asObjectField(entity("entity", ["camera"], true), "Camera"),
            name: asObjectField(text("name"), "Display name"),
            motion: asObjectField(
              entity("motion", ["binary_sensor"], false, true),
              "Motion sensors",
            ),
            detections: asObjectField(detection, "Detection sources"),
          },
          "entity",
          true,
        ),
        flag("auto_select", true),
        field("event_hold_seconds", {
          number: {
            min: 5,
            max: 300,
            step: 1,
            mode: "box",
            unit_of_measurement: "s",
          },
        }),
      ],
      {
        event_hold_seconds: "Detection hold time",
        auto_select: "Automatic camera selection",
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
    return normalizedEditor(this.getConfigForm(), this.getEditorAdapters());
  }
  setConfig(config: CameraConfig) {
    const keys = new Set();
    const entries = list(config.cameras)
      .map((x) => (typeof x === "string" ? { entity: x } : x))
      .filter((x) => {
        if (!id(x?.entity, "camera") || keys.has(x.entity)) return false;
        keys.add(x.entity);
        return true;
      })
      .map((x) => ({
        entity: x.entity,
        name: x.name,
        motion: list(Array.isArray(x.motion) ? x.motion : [x.motion]).filter(
          (k) => id(k, "binary_sensor"),
        ),
        detections: list(x.detections)
          .map((d) =>
            typeof d === "string" ? { entity: d, label: "Detection" } : d,
          )
          .filter(
            (d) => id(d?.entity, "binary_sensor") || id(d?.entity, "event"),
          )
          .map((d) => ({
            entity: d.entity,
            label: d.label,
            labels: d.labels,
            priority: d.priority === "ring" ? 3 : 2,
          })),
      }));
    if (!entries.length)
      throw new Error("Configure at least one camera entity.");
    this.entries = entries;
    this.config = config;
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
  set hass(value: HomeAssistant) {
    this._hass = value;
    this.toggleAttribute(
      "harborline-ui-dark",
      value?.themes?.darkMode === true,
    );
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
      label: this.config.title || "Exterior cameras",
    });
    const head = el("header", "head");
    const title = el("h2", "", this.config.title || "Exterior cameras");
    head.append(title);
    const feature = el("div", "feature");
    feature.tabIndex = -1;
    this.feature = feature;
    this.feedMount = el("div", "feed");
    this.featureStatus = el("p", "tag");
    this.featureName = el("p", "name");
    feature.append(this.feedMount, this.featureStatus, this.featureName);
    const choices = el("div", "choices");
    choices.setAttribute("aria-label", "Choose a camera");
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
    this.resume = el("button", "resume", "Resume automatic selection");
    this.resume.type = "button";
    this.resume.addEventListener("click", () => {
      this.manual = false;
      this.update();
    });
    const foot = el("div", "foot");
    foot.append(
      el("span", "", "Choose a camera to open its live feed"),
      this.resume,
    );
    card.append(head, feature, choices, foot);
    const base = el("link");
    base.rel = "stylesheet";
    base.href = asset("dashboard/styles/cards/base-refined.css");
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
        const word = /^[a-z][a-z0-9_ -]{0,24}$/i.test(kind)
          ? kind[0].toUpperCase() + kind.slice(1).replaceAll("_", " ")
          : "Detection";
        return {
          label: mapped || d.label || (ring ? "Doorbell rang" : word),
          time,
          priority: ring ? 3 : 2,
          expires: time + eventWindow,
        };
      }
      return s?.state === "on"
        ? {
            label: d.label || "Detection",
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
            label: "Motion",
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
    this.liveEntity = null;
    this.liveCard = null;
    this.feedMount?.replaceChildren();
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
    const serial = this.serial;
    void (async () => {
      try {
        const helpers = await (
          window as unknown as Window & {
            loadCardHelpers(): Promise<{
              createCardElement(config: Record<string, unknown>): CameraElement;
            }>;
          }
        ).loadCardHelpers();
        if (serial !== this.serial || !this.isConnected) return;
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
        native.hass = this._hass;
        this.liveCard = native;
        this.feedMount.replaceChildren(native);
      } catch {
        /* Keep the last available snapshot when native player cannot be loaded. */
      }
    })();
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
      status.textContent = canView ? r.label : "Unavailable";
      this.snapshot(r.c, image);
    }
    this.featureName.textContent = this.label(selected.c);
    const canView = available(this.state(selected.c.entity));
    this.featureStatus.textContent = canView
      ? selected.label
        ? selected.priority === 3
          ? selected.label
          : selected.label + " detected"
        : "Camera view"
      : "Camera unavailable";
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
  labels?: Record<string, string>;
  priority?: string;
}
interface CameraBinding {
  entity: string;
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
