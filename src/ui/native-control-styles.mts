/**
 * Opt-in appearance of native controls within the generic card, never a
 * document-wide theme or replacement control. HA owns every control and
 * interaction, including entity availability, actions and confirmations.
 */
type TilePresentation = "tinted" | "read-only" | "features-only" | "inline";
type Tone = "neutral" | "info" | "success" | "warning" | "danger";
const tones = new Set<Tone>([
  "neutral",
  "info",
  "success",
  "warning",
  "danger",
]);
export const cardTone = (value: unknown): Tone =>
  tones.has(value as Tone) ? (value as Tone) : "neutral";

const actionName = (value: unknown): unknown =>
  value && typeof value === "object"
    ? (value as Record<string, unknown>).action
    : undefined;

export function nativeControlPresentation(config: unknown): TilePresentation {
  if (!config || typeof config !== "object") return "tinted";
  const tile = config as Record<string, unknown>;
  // A compact affordance may hide identity only when no tile or icon action
  // depends on it. Native features themselves remain fully interactive.
  if (
    actionName(tile.tap_action) !== "none" ||
    actionName(tile.icon_tap_action) !== "none" ||
    [
      "hold_action",
      "double_tap_action",
      "icon_hold_action",
      "icon_double_tap_action",
    ].some((key) => {
      const action = actionName(tile[key]);
      return action != null && action !== "none";
    })
  )
    return "tinted";
  const features = Array.isArray(tile.features) ? tile.features : [];
  if (tile.harborline_presentation === "read-only" && features.length === 0)
    return "read-only";
  if (
    tile.harborline_presentation === "features-only" &&
    features.length > 0 &&
    features.every((feature) => feature?.type === "select-options") &&
    tile.features_position !== "inline" &&
    tile.vertical !== true
  )
    return "features-only";
  if (
    tile.harborline_presentation === "inline" &&
    features.length > 0 &&
    features.every((feature) => feature?.type === "target-temperature") &&
    tile.features_position === "inline" &&
    tile.vertical !== true
  )
    return "inline";
  return "tinted";
}

const tileSurface = `
  ha-card {
    background: var(--harborline-ui-tint,
      var(--harborline-tint, var(--secondary-background-color,
      color-mix(in srgb, var(--primary-color, currentColor) 10%, transparent)))) !important;
    border-radius: var(--harborline-radius-control, var(--harborline-ui-radius-control, 14px)) !important;
  }
`;
const flatTile = `
  ha-card {
    background: transparent !important;
    border: 0 !important;
    box-shadow: none !important;
  }
  ha-tile-icon { display: none !important; }
`;
const selectOptions = `
  :host {
    --control-select-color: var(--harborline-accent, var(--primary-color, var(--ds-ink))) !important;
    --control-select-background-opacity: 0 !important;
    --control-select-padding: 5px !important;
    --control-select-button-border-radius: calc(var(--harborline-radius-control, var(--harborline-ui-radius-control, 14px)) / 2) !important;
  }
  .container { padding: 0 !important; }
  .option {
    border: 1px solid var(--harborline-line, var(--divider-color, var(--ds-line)));
    box-sizing: border-box;
    min-height: 36px;
    font: 600 12px/1.3 var(--ds-font-ui, var(--ha-font-family-body, system-ui));
  }
  .option.selected {
    color: var(--harborline-canvas, var(--text-primary-color, white)) !important;
    border-color: var(--harborline-accent, var(--primary-color, var(--ds-ink)));
  }
  .option:not(.selected):not(:focus-visible):not(:active)::before { opacity: 0; }
  .container[disabled] .option { color: var(--disabled-text-color) !important; }
  .option.selected::before { border-radius: inherit; }
`;
const divider = `
  hr {
    border: 0;
    border-top: 1px solid var(--harborline-line, var(--divider-color, var(--ds-line)));
    margin: 0;
  }
`;

// HA has no public shadow styling slot for these specific layouts. Keep that
// compatibility knowledge here, not in arbitrary dashboard YAML. Known
// structural cards may contain native children; other custom cards and
// Harborline cards are intentionally opaque.
const structuralRoots = new Set([
  "hui-card",
  "ha-card",
  "hui-vertical-stack-card",
  "hui-horizontal-stack-card",
  "hui-grid-card",
  "hui-conditional-card",
  "hui-conditional-base",
  "layout-card",
  "vertical-layout",
  "horizontal-layout",
  "grid-layout",
  "masonry-layout",
]);

type Context = {
  tile?: TilePresentation;
  selection?: boolean;
  markdown?: boolean;
};

type NativeTile = HTMLElement & { _config?: unknown };

function appearance(tag: string, context: Context): string {
  if (tag === "hui-tile-card") {
    if (context.tile === "features-only")
      return (
        flatTile +
        `
        ha-card { padding: 0 !important; }
        ha-tile-info { display: none !important; }
        hui-card-features { padding: 0 !important; margin: 0 !important; }
      `
      );
    if (context.tile === "inline") return flatTile;
    return (
      tileSurface +
      (context.tile === "read-only" ? "ha-card { opacity: 0.66; }" : "")
    );
  }
  if (tag === "ha-tile-container" && context.tile === "features-only")
    return ".row { display: none !important; } .container { padding: 0 !important; gap: 0 !important; }";
  if (tag === "ha-tile-container" && context.tile === "inline")
    return ".container { padding: 0 !important; } .row { gap: 8px; } .content { flex: 1; min-width: 0; }";
  if (tag === "hui-card-features" && context.tile === "inline")
    return ":host { flex: 0 1 55%; min-inline-size: min(140px, 50%); }";
  if (tag === "ha-control-select" && context.selection) return selectOptions;
  if (tag === "ha-markdown" && context.markdown) return divider;
  return "";
}

/**
 * Own only the shadow styles attached to this one opted-in child's subtree.
 * Observe known roots so conditionals inserted after state changes receive
 * exactly the same presentation. Disconnect and remove styles when remounted
 * or disabled; no prototype patches, global observers or synthetic actions.
 */
export class NativeControlStyles {
  readonly #scope: HTMLElement;
  readonly #observer: MutationObserver;
  readonly #styles = new Map<ShadowRoot, HTMLStyleElement>();
  #enabled = false;
  #frame?: number;
  #registrations = new WeakSet<Element>();

  constructor(scope: HTMLElement) {
    this.#scope = scope;
    this.#observer = new MutationObserver(() => this.refresh());
  }

  set enabled(enabled: boolean) {
    if (enabled === this.#enabled) return;
    if (!enabled) this.clear();
    else {
      this.#enabled = true;
      this.refresh();
    }
  }

  refresh() {
    if (!this.#enabled || this.#frame != null || !this.#scope.isConnected)
      return;
    this.#frame = requestAnimationFrame(() => {
      this.#frame = undefined;
      if (this.#enabled && this.#scope.isConnected) this.#scan();
    });
  }

  clear() {
    this.#enabled = false;
    if (this.#frame != null) cancelAnimationFrame(this.#frame);
    this.#frame = undefined;
    this.#observer.disconnect();
    for (const style of this.#styles.values()) style.remove();
    this.#styles.clear();
    this.#registrations = new WeakSet();
  }

  #scan() {
    this.#observer.disconnect();
    const visited = new Set<ShadowRoot>();
    const observe = (root: HTMLElement | ShadowRoot) =>
      this.#observer.observe(root, { childList: true, subtree: true });

    const walk = (element: Element, inherited: Context) => {
      const tag = element.localName;
      let context = inherited;
      let known = structuralRoots.has(tag);
      if (tag === "hui-tile-card") {
        // Home Assistant's native tile migrates its public configuration to
        // _config. If that compatibility shape changes, fall back to the
        // ordinary tinted tile rather than hiding any affordance.
        context = {
          tile: nativeControlPresentation((element as NativeTile)._config),
        };
        known = true;
      } else if (tag === "hui-markdown-card") {
        context = { markdown: true };
        known = true;
      } else if (context.tile && tag === "hui-select-options-card-feature") {
        context = { ...context, selection: true };
        known = true;
      } else if (
        context.tile &&
        [
          "ha-card",
          "ha-tile-container",
          "hui-card-features",
          "hui-card-feature",
          "ha-control-select",
        ].includes(tag)
      )
        known = true;
      else if (context.markdown && ["ha-card", "ha-markdown"].includes(tag))
        known = true;

      // Plain wrappers can contain native children. Do not cross arbitrary
      // other custom elements (their own appearance contract stays intact).
      if (!known && tag.includes("-")) return;
      if (known && element.shadowRoot) {
        const root = element.shadowRoot;
        visited.add(root);
        const css = appearance(tag, context);
        const previous = this.#styles.get(root);
        if (css) {
          const style = previous ?? document.createElement("style");
          style.dataset.harborlineNativeControls = "";
          if (style.textContent !== css) style.textContent = css;
          if (!style.isConnected) root.append(style);
          this.#styles.set(root, style);
        } else if (previous) {
          previous.remove();
          this.#styles.delete(root);
        }
        for (const child of Array.from(root.children)) walk(child, context);
        observe(root);
      } else if (
        known &&
        tag.includes("-") &&
        !customElements.get(tag) &&
        !this.#registrations.has(element)
      ) {
        // Handle a lazy HA placeholder that will attach its shadow only
        // after registration; an observer cannot see a newly created root.
        this.#registrations.add(element);
        void customElements.whenDefined(tag).then(() => this.refresh());
      }
      for (const child of Array.from(element.children)) walk(child, context);
    };

    for (const child of Array.from(this.#scope.children)) walk(child, {});
    for (const [root, style] of this.#styles) {
      if (visited.has(root)) continue;
      style.remove();
      this.#styles.delete(root);
    }
    observe(this.#scope);
  }
}
