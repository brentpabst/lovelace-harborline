import { resolveLocale, translate } from "../localization/locale.mjs";
import { ConfiguredDrawer, drawerFields } from "./configurable-drawer.mjs";
import {
  actionCardFields,
  asObjectField,
  entity,
  field,
  flag,
  number,
  records,
  choice,
  form,
  headingClockFields,
  normalizedEditor,
  timelineRangeAdapter,
  section,
  statusCardFields,
  text,
} from "./editor-schema.mjs";
import { sharedStylesheet, styles } from "./chrome.mjs";
import { attachSectionsSpacing } from "./assets.mjs";
import { HeadingClockContent } from "./page-heading-clock.mjs";
import type { HeadingClockConfig } from "./page-heading-clock.mjs";
import { ChildCardHost } from "./child-card-host.mjs";
import {
  HeadingStatusContent,
  PlainHeadingPeerRowAlignment,
  PlainHeadingStatusAlignment,
} from "./heading-status.mjs";
import {
  ActivityDrawerLauncher,
  activityTimelineReady,
  isActivityConfig,
} from "./activity-drawer-launcher.mjs";
import type { ChildSlotResult } from "./child-card-host.mjs";
import { describeActivitySlot } from "../features/security-device-roles.mjs";
import type { HomeAssistant } from "../types.js";

const slotTypes = {
  status: ["tile", "custom:mushroom-entity-card"],
  actions: ["button"],
} as const;
const names = ["status", "actions"] as const;
type SlotName = (typeof names)[number];
type Slot = {
  slot: HTMLElement;
  target: HTMLElement;
  message: HTMLElement;
  host: ChildCardHost;
  config: unknown;
  fallback: unknown;
  label: string;
};
const unavailableLabels = {
  status: "heading.statusUnavailable",
  actions: "heading.actionUnavailable",
} as const;
type HeadingConfig = {
  drawer?: unknown;
  title?: string;
  subtitle?: string;
  clock?: HeadingClockConfig & { enabled?: boolean };
  sections_style?: "even-gutters";
  status_items?: unknown;
  status_alignment?: "center" | "baseline";
  slots?: Partial<Record<SlotName, unknown>>;
  fallbacks?: Partial<Record<SlotName, { card?: unknown; label?: string }>>;
};

function makeSlot(name: SlotName): Slot {
  const slot = document.createElement("div");
  slot.className = "page-heading-slot";
  slot.dataset.headingSlot = name;
  slot.hidden = true;
  const target = document.createElement("div");
  const message = document.createElement("p");
  message.className = "page-heading-slot-message";
  message.hidden = true;
  slot.append(target, message);
  return {
    slot,
    target,
    message,
    host: new ChildCardHost(target, slotTypes[name]),
    config: undefined,
    fallback: undefined,
    label: "",
  };
}

function ownConfig(config: unknown): unknown {
  try {
    return structuredClone(config);
  } catch {
    return undefined;
  }
}

// Shared private implementation. Only the public canonical tag owns editor APIs.
export class PageHeadingSurface extends HTMLElement {
  readonly #frame = document.createElement("header");
  readonly #text = document.createElement("div");
  readonly #eyebrowReserve = document.createElement("p");
  readonly #heading = document.createElement("h1");
  readonly #subtitle = document.createElement("p");
  readonly #status = new HeadingStatusContent();
  readonly #statusAlignment = new PlainHeadingStatusAlignment(
    this.#frame,
    this.#heading,
    this.#status.element,
  );
  readonly #peerAlignment = new PlainHeadingPeerRowAlignment(
    this.#frame,
    this.#heading,
  );
  readonly #slots = {
    status: makeSlot("status"),
    actions: makeSlot("actions"),
  };
  #generation = 0;
  #clock?: HeadingClockContent;
  #appearance?: HTMLLinkElement;
  #activity?: ActivityDrawerLauncher;
  #explicitSpacing = false;
  #releaseSpacing?: () => void;
  #hass?: HomeAssistant;
  #configuredTitle?: string;
  readonly #detailsDrawer: ConfiguredDrawer;
  readonly #drawerTrigger = document.createElement("div");

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: "open" });
    this.#frame.className = "harborline-page-heading";
    this.#frame.dataset.harborlinePageHeading = "";
    this.#text.className = "page-heading-text";
    this.#eyebrowReserve.className = "eyebrow page-heading-eyebrow-reserve";
    this.#eyebrowReserve.setAttribute("aria-hidden", "true");
    this.#subtitle.className = "page-heading-subtitle";
    this.#subtitle.hidden = true;
    this.#drawerTrigger.className = "page-heading-drawer-trigger";
    this.#drawerTrigger.hidden = true;
    this.#restoreTextLayout();
    shadow.append(sharedStylesheet(), this.#frame);
    this.#detailsDrawer = new ConfiguredDrawer(this);
  }

  setConfig(config: HeadingConfig): void {
    this.#clearActivity();
    this.#explicitSpacing = config.sections_style === "even-gutters";
    this.#syncSpacing();
    this.#configuredTitle = config.title;
    const title = this.resolveHeadingTitle(config.title);
    const subtitle =
      typeof config.subtitle === "string" ? config.subtitle.trim() : "";
    this.#subtitle.textContent = subtitle;
    this.#subtitle.hidden = !subtitle;
    this.#configureClock(config.clock, title);
    this.#status.configure(config.status_items);
    this.#frame.toggleAttribute(
      "data-heading-status-baseline",
      config.status_alignment === "baseline",
    );
    this.#detailsDrawer.setConfig(config.drawer, this.#drawerTrigger);
    this.#drawerTrigger.hidden = !this.#drawerTrigger.childElementCount;
    for (const name of names) {
      const slot = this.#slots[name];
      slot.config = ownConfig(config.slots?.[name]);
      // A non-cloneable configured value is invalid, not equivalent to no slot.
      if (slot.config == null && config.slots?.[name] != null)
        slot.config = false;
      const fallback = config.fallbacks?.[name];
      const card = ownConfig(fallback?.card);
      const nativeType = slotTypes[name][0];
      slot.fallback =
        card &&
        typeof card === "object" &&
        "type" in card &&
        card.type === nativeType
          ? card
          : undefined;
      slot.label =
        (typeof fallback?.label === "string" && fallback.label.trim()) || "";
    }
    this.#syncAppearance();
    this.#syncStatusAlignment();
    if (this.isConnected) this.#mountSlots();
  }

  protected resolveHeadingTitle(title?: string): string {
    return typeof title === "string" && title.trim()
      ? title
      : translate(resolveLocale(this.#hass), "heading.dashboard");
  }

  set hass(hass: HomeAssistant) {
    const languageChanged = resolveLocale(this.#hass) !== resolveLocale(hass);
    this.#hass = hass;
    if (languageChanged) {
      const title = this.resolveHeadingTitle(this.#configuredTitle);
      if (this.#clock) this.#clock.setTitle(title);
      else this.#heading.textContent = title;
      for (const name of names) {
        const entry = this.#slots[name];
        if (!entry.message.hidden)
          entry.message.textContent =
            entry.label ||
            translate(resolveLocale(hass), unavailableLabels[name]);
      }
    }
    const darkMode = hass?.themes?.darkMode;
    if (typeof darkMode === "boolean")
      this.dataset.headingColorMode = darkMode ? "dark" : "light";
    else delete this.dataset.headingColorMode;
    this.#detailsDrawer.hass = hass;
    this.#status.hass = hass;
    if (this.#clock) this.#clock.hass = hass;
    if (this.#activity) this.#activity.hass = hass;
    for (const name of names) this.#slots[name].host.hass = hass;
  }

  connectedCallback(): void {
    this.#detailsDrawer.connect();
    this.#clock?.connect();
    this.#syncSpacing();
    this.#syncStatusAlignment();
    this.#mountSlots();
  }

  disconnectedCallback(): void {
    this.#statusAlignment.disconnect();
    this.#peerAlignment.disconnect();
    this.#detailsDrawer.disconnect();
    this.#clock?.disconnect();
    this.#generation++;
    this.#clearActivity();
    this.#syncSpacing();
    this.#syncAppearance();
    for (const name of names) {
      const { slot, host } = this.#slots[name];
      host.clear();
      slot.hidden = true;
    }
  }

  #restoreTextLayout(): void {
    this.#text.replaceChildren(
      this.#eyebrowReserve,
      this.#heading,
      this.#subtitle,
    );
    this.#frame.replaceChildren(
      this.#text,
      this.#status.element,
      this.#slots.status.slot,
      this.#slots.actions.slot,
      this.#drawerTrigger,
    );
  }

  #configureClock(config: HeadingConfig["clock"], title: string): void {
    if (
      !config ||
      typeof config !== "object" ||
      Array.isArray(config) ||
      config.enabled === false
    ) {
      if (this.#clock) {
        this.#clock.destroy();
        this.#clock = undefined;
        delete this.#frame.dataset.headingClock;
        delete this.dataset.harborlineSystem;
        this.#restoreTextLayout();
      }
      this.#heading.textContent = title;
      return;
    }

    const added = !this.#clock;
    if (!this.#clock) {
      this.#frame.dataset.headingClock = "";
      this.dataset.harborlineSystem = "standard";
      this.#clock = new HeadingClockContent(
        this.shadowRoot,
        this.#frame,
        this.#heading,
      );
      // Keep the original direct-child selectors for installed Live Heading YAML.
      this.#frame.replaceChildren(
        this.#clock.eyebrow,
        this.#heading,
        this.#subtitle,
        this.#clock.quote,
        this.#clock.clock,
        this.#status.element,
        this.#slots.status.slot,
        this.#slots.actions.slot,
        this.#drawerTrigger,
      );
    }
    this.#clock.configure(config, title, this.#hass);
    if (added && this.isConnected) this.#clock.connect();
  }

  #clearActivity(): void {
    if (!this.#activity) return;
    this.#activity.disconnect();
    this.#activity.dialog.remove();
    this.#slots.actions.target.replaceChildren();
    this.#activity = undefined;
    this.#syncSpacing();
  }

  #syncStatusAlignment(): void {
    const baseline =
      this.isConnected &&
      !this.#clock &&
      this.#frame.hasAttribute("data-heading-status-baseline") &&
      this.#status.element.childElementCount > 0;
    const hasPeers =
      !this.#status.element.hidden ||
      names.some((name) => !this.#slots[name].slot.hidden);
    this.#statusAlignment.configure(baseline);
    this.#peerAlignment.configure(
      this.isConnected && !this.#clock && !baseline && hasPeers,
    );
  }

  #syncSpacing(): void {
    if (this.isConnected && (this.#explicitSpacing || this.#activity)) {
      this.#releaseSpacing ??= attachSectionsSpacing(this);
    } else {
      this.#releaseSpacing?.();
      this.#releaseSpacing = undefined;
    }
  }

  #syncAppearance(): void {
    this.#frame.toggleAttribute("data-heading-activity", !!this.#activity);
    if (this.#clock || this.#activity) {
      this.#appearance ??= styles(this.shadowRoot);
      this.#heading.dataset.harborlineTitle = "page";
    } else {
      this.#appearance?.remove();
      this.#appearance = undefined;
      delete this.#heading.dataset.harborlineTitle;
    }
  }

  #mountSlots(): void {
    const generation = ++this.#generation;
    for (const name of names) {
      void this.#mountSlot(this.#slots[name], generation);
    }
  }

  async #mountSlot(entry: Slot, generation: number): Promise<void> {
    const { slot, target, message, host, config, fallback, label } = entry;
    slot.hidden = true;
    target.hidden = false;
    message.hidden = true;
    const current = () => generation === this.#generation && this.isConnected;
    let result: ChildSlotResult;
    if (entry === this.#slots.actions && isActivityConfig(config)) {
      host.clear();
      if (await activityTimelineReady(current)) {
        if (!current()) return;
        const activity = (this.#activity = new ActivityDrawerLauncher(
          this,
          config,
        ));
        if (this.#hass) activity.hass = this.#hass;
        target.replaceChildren(activity.trigger, activity.status);
        this.shadowRoot.append(activity.dialog);
        this.#syncSpacing();
        this.#syncAppearance();
        slot.hidden = false;
        this.#syncStatusAlignment();
        return;
      }
      result = "unavailable";
    } else {
      result = await host.setConfig(config);
    }
    if (!current() || result === "empty" || result === "superseded") return;
    if (result === "unavailable" && fallback) {
      result = await host.setConfig(fallback);
      if (!current() || result === "superseded") return;
    }
    if (result !== "mounted") {
      target.hidden = true;
      message.textContent =
        label ||
        translate(
          resolveLocale(this.#hass),
          unavailableLabels[
            entry === this.#slots.actions ? "actions" : "status"
          ],
        );
      message.hidden = false;
    }
    slot.hidden = false;
    this.#syncStatusAlignment();
  }

  getCardSize(): number {
    return 1;
  }

  getGridOptions() {
    return { columns: this.#clock ? "full" : 12, rows: "auto" };
  }
}

class HarborlinePageHeading extends PageHeadingSurface {
  static getConfigForm(
    config: {
      slots?: { status?: { type?: unknown }; actions?: { type?: unknown } };
      clock?: { enabled?: boolean; quote_entity?: unknown };
    } = {},
  ) {
    const statusType = config.slots?.status?.type;
    const actionType = config.slots?.actions?.type;
    const identityFields = (
      fields: ReturnType<typeof statusCardFields>,
      selected: unknown,
    ) => (selected ? fields : fields.filter((field) => field.name === "type"));
    return form(
      [
        text("title"),
        text("subtitle"),
        section("clock", "Optional clock and greeting", [
          flag(
            "enabled",
            Boolean(config.clock && config.clock.enabled !== false),
          ),
          ...(config.clock && config.clock.enabled !== false
            ? headingClockFields().filter(
                (field) =>
                  config.clock?.quote_entity ||
                  !["quote_attribute", "author_attribute"].includes(field.name),
              )
            : []),
        ]),
        section(
          "inline_status",
          "Optional inline status readings",
          [
            records(
              "status_items",
              {
                entity: asObjectField(entity("entity", [], true), "Entity"),
                presentation: asObjectField(
                  choice("presentation", [
                    { value: "value", label: "Value" },
                    { value: "binary", label: "Binary status" },
                  ]),
                  "Presentation",
                ),
                label: asObjectField(text("label"), "Label"),
                icon: asObjectField(field("icon", { icon: {} }), "Icon"),
                on_label: asObjectField(text("on_label"), "Binary: on label"),
                off_label: asObjectField(
                  text("off_label"),
                  "Binary: off label",
                ),
                precision: asObjectField(
                  number("precision", 0, 6),
                  "Value decimal places (optional)",
                ),
                suffix: asObjectField(
                  text("suffix"),
                  "Value: suffix or descriptor",
                ),
                show_when: asObjectField(
                  choice("show_when", [
                    { value: "always", label: "Always show" },
                    { value: "on", label: "Only when on" },
                    { value: "off", label: "Only when off" },
                    { value: "unavailable", label: "Only when unavailable" },
                  ]),
                  "Binary: show when",
                ),
                color_state: asObjectField(
                  flag("color_state"),
                  "Color binary status text",
                ),
              },
              "entity",
            ),
          ],
          true,
        ),
        section("slots", "Optional nested cards", [
          section(
            "status",
            "Status card",
            identityFields(statusCardFields(), statusType),
          ),
          section(
            "actions",
            "Actions card",
            identityFields(actionCardFields(), actionType).filter(
              (item) =>
                actionType !== "button" ||
                !["sources", "page_size", "range_hours"].includes(item.name),
            ),
          ),
        ]),
        ...(statusType || actionType
          ? [
              section("fallbacks", "Dependency fallbacks", [
                ...(statusType
                  ? [
                      section("status", "Status fallback", [
                        text("label"),
                        section(
                          "card",
                          "Native fallback",
                          statusCardFields()
                            .filter((item) => item.name !== "type")
                            .concat([
                              choice("type", [
                                { value: "tile", label: "Native Tile" },
                              ]),
                            ]),
                        ),
                      ]),
                    ]
                  : []),
                ...(actionType
                  ? [
                      section("actions", "Actions fallback", [
                        text("label"),
                        section(
                          "card",
                          "Native fallback",
                          actionCardFields()
                            .filter(
                              (item) =>
                                ![
                                  "type",
                                  "sources",
                                  "page_size",
                                  "range_hours",
                                ].includes(item.name),
                            )
                            .concat([
                              choice("type", [
                                { value: "button", label: "Native button" },
                              ]),
                            ]),
                        ),
                      ]),
                    ]
                  : []),
              ]),
            ]
          : []),
        drawerFields(),
        section(
          "layout",
          "Advanced layout",
          [
            choice("sections_style", [
              { value: "even-gutters", label: "Even Sections gutters" },
            ]),
            choice("status_alignment", [
              { value: "center", label: "Center status vertically" },
              { value: "baseline", label: "Align status with title baseline" },
            ]),
          ],
          true,
        ),
      ],
      { enabled: "Show clock" },
      {
        title:
          "Optional for a clock-only header; no entity is needed to display a clock.",
        status_items:
          "Select an entity and presentation for each reading. Binary labels and color apply only to binary status; precision and suffix apply only to values.",
      },
    );
  }
  static getEditorAdapters() {
    return [timelineRangeAdapter(["slots", "actions", "range_hours"])];
  }
  static getDeviceEditorOptions() {
    return {
      describe: (config: Record<string, unknown>, hass?: HomeAssistant) =>
        describeActivitySlot(
          (config.slots as Record<string, unknown> | undefined)?.actions,
          hass,
        ),
    };
  }
  static getConfigElement() {
    return normalizedEditor(
      (config) => this.getConfigForm(config),
      this.getEditorAdapters(),
      this.getDeviceEditorOptions(),
    );
  }
  static getStubConfig() {
    return {};
  }
}

if (!customElements.get("harborline-header")) {
  customElements.define("harborline-header", HarborlinePageHeading);
}

window.customCards ??= [];
if (!window.customCards.some(({ type }) => type === "harborline-header")) {
  window.customCards.push({
    type: "harborline-header",
    name: "Harborline Header",
    description: "A reusable heading with optional YAML-configured controls.",
    preview: true,
  });
}
