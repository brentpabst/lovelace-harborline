import {
  choice,
  form,
  normalizedEditor,
  type EditorAdapter,
  type EditorNode,
  type EditorOptions,
} from "./ui/editor-schema.mjs";
import { styles, connect } from "./ui/chrome.mjs";
const mapping = {
  "harborline-page": {
    home: "harborline-ui-live-heading",
    security: "harborline-ui-security-navigation",
    weather: "harborline-ui-station-heading",
    appliances: "harborline-page-heading",
    section: "harborline-ui-home-section-title",
  },
  "harborline-weather-feature": {
    glimpse: "harborline-ui-home-weather",
    local: "harborline-ui-station-local",
  },
  "harborline-hockey-feature": {
    pill: "harborline-ui-home-team-tracker",
    card: "harborline-ui-home-team-scoreboard",
    auto: "harborline-ui-home-team-scoreboard",
  },
};
interface VariantOptions {
  presentation: string;
  title?: string;
  [option: string]: unknown;
}
interface InnerCard extends HTMLElement {
  setConfig(config: VariantOptions): void;
  hass: import("./types.js").HomeAssistant;
  getCardSize?(): number;
  getGridOptions?(): object;
}
class VariantCard extends HTMLElement {
  declare static variants: Record<string, string>;
  declare static getConfigElement?: () => HTMLElement;
  declare static getStubConfig?: () => VariantOptions;
  declare component: string;
  declare inner: InnerCard;
  declare _hass: import("./types.js").HomeAssistant;
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }
  setConfig(config: VariantOptions) {
    if (
      !Object.hasOwn(
        (this.constructor as typeof VariantCard).variants,
        config.presentation,
      )
    )
      throw Error("Choose a supported Harborline presentation.");
    const component = (this.constructor as typeof VariantCard).variants[
      config.presentation
    ];
    if (component !== this.component || !this.inner) {
      this.component = component;
      this.shadowRoot.replaceChildren();
      if (component && !customElements.get(component))
        throw Error("Harborline presentation not loaded: " + component);
      this.inner = document.createElement(component || "h1") as InnerCard;
      if (!component) this.inner.dataset.harborlineTitle = "page";
      this.shadowRoot.append(this.inner);
      if (config.presentation === "appliances" && this.inner.shadowRoot)
        connect(this.inner, this.inner.shadowRoot);
      styles(this.shadowRoot);
    }
    if (component) this.inner.setConfig(config);
    else this.inner.textContent = config.title || "Appliances";
    if (component && this._hass) this.inner.hass = this._hass;
  }
  get hass() {
    return this._hass;
  }
  set hass(value) {
    this._hass = value;
    if (this.component && this.inner) this.inner.hass = value;
  }
  getCardSize() {
    return this.inner?.getCardSize?.() ?? 1;
  }
  getGridOptions() {
    return this.inner?.getGridOptions?.() ?? { columns: 12, rows: "auto" };
  }
}
const pickerCopy = {
  "harborline-page": {
    name: "Harborline Page",
    description:
      "Choose a Home, Security, Weather, Appliances, or section heading.",
  },
  "harborline-weather-feature": {
    name: "Harborline Weather",
    description:
      "Choose the compact weather glimpse or detailed local conditions.",
  },
  "harborline-hockey-feature": {
    name: "Harborline Hockey",
    description:
      "Show one Team Tracker card that adapts to its width, or choose a fixed pill or scoreboard.",
  },
};

export function registerVariants() {
  for (const [tag, variants] of Object.entries(mapping)) {
    if (customElements.get(tag)) continue;
    class Presentation extends VariantCard {
      static variants = variants;
    }
    const entries = Object.entries(variants);
    const defaultPresentation = entries[0][0];
    type EditorCtor = CustomElementConstructor & {
      getConfigForm?: (config?: Record<string, unknown>) => {
        schema: EditorNode[];
        computeLabel?: (field: { name: string }) => string;
        computeHelper?: (field: { name: string }) => string | undefined;
      };
      getEditorAdapters?: () => EditorAdapter[];
      getDeviceEditorOptions?: (
        config: Record<string, unknown>,
      ) => EditorOptions;
      getStubConfig?: () => object;
    };
    const ctor = (presentation: unknown) =>
      customElements.get(
        Object.hasOwn(variants, String(presentation))
          ? (variants as Record<string, string>)[String(presentation)]
          : entries[0][1],
      ) as EditorCtor | undefined;
    Presentation.getConfigElement = () =>
      normalizedEditor(
        (config) => {
          const key = String(config.presentation ?? defaultPresentation);
          const inner = ctor(key)?.getConfigForm?.(config);
          const presentation = choice(
            "presentation",
            entries.map(([value]) => ({
              value,
              label: value[0].toUpperCase() + value.slice(1),
            })),
            true,
          );
          const definition = form([presentation, ...(inner?.schema ?? [])]);
          if (inner?.computeLabel)
            definition.computeLabel = (field) =>
              field.name === "presentation"
                ? "Presentation"
                : inner.computeLabel!(field);
          if (inner?.computeHelper)
            definition.computeHelper = inner.computeHelper;
          return definition;
        },
        (config) => ctor(config.presentation)?.getEditorAdapters?.() ?? [],
        {
          forConfig: (config) =>
            ctor(config.presentation)?.getDeviceEditorOptions?.(config) ?? {},
        },
      );
    Presentation.getStubConfig = () => ({
      ...ctor(defaultPresentation)?.getStubConfig?.(),
      presentation: defaultPresentation,
    });
    customElements.define(tag, Presentation);
    window.customCards ??= [];
    if (!window.customCards.some((entry) => entry.type === tag)) {
      window.customCards.push({
        type: tag,
        ...pickerCopy[tag],
        preview: true,
      });
    }
  }
}

await Promise.all(
  [...new Set(Object.values(mapping).flatMap(Object.values))].map((tag) =>
    customElements.whenDefined(tag),
  ),
);
registerVariants();
