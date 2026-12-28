import type { HomeAssistant, LovelaceCard } from "../types.js";

type ChildConfig = Record<string, unknown> & { type: string };
type CardHelpers = {
  createCardElement?: (config: ChildConfig) => LovelaceCard<ChildConfig>;
};

export type ChildCardPlatform = {
  loadCardHelpers?: () => Promise<CardHelpers>;
  document?: Pick<Document, "createElement">;
  customElements?: Pick<CustomElementRegistry, "get"> &
    Partial<Pick<CustomElementRegistry, "whenDefined">>;
};

export type ChildSlotResult =
  "empty" | "mounted" | "unavailable" | "superseded";

export const nativeLeafCardTypes = [
  "tile",
  "button",
  "markdown",
  "entities",
  "entity",
  "history-graph",
  "statistic",
  "sensor",
  "gauge",
  "picture-entity",
] as const;
const nativeTypes = new Set<string>(nativeLeafCardTypes);
export const nativeContainerCardTypes = [
  "vertical-stack",
  "horizontal-stack",
  "grid",
  "conditional",
] as const;
const nativeContainers = new Set<string>(nativeContainerCardTypes);
const customCardType = /^custom:[a-z][a-z0-9-]*-[a-z0-9-]+$/;

function allowedType(
  type: unknown,
  types: ReadonlySet<string>,
  allowInstalledCustom: boolean,
  allowHarborlineLeaf: boolean,
  allowNativeContainers: boolean,
): type is string {
  return (
    typeof type === "string" &&
    (nativeTypes.has(type)
      ? types.has(type) &&
        (allowInstalledCustom || type === "tile" || type === "button")
      : nativeContainers.has(type)
        ? allowNativeContainers && types.has(type)
        : customCardType.test(type) &&
          (!type.startsWith("custom:harborline-") ||
            (allowHarborlineLeaf &&
              type !== "custom:harborline-card" &&
              type !== "custom:harborline-header")) &&
          (types.has(type) || allowInstalledCustom))
  );
}

/**
 * Manage one dedicated container. Call setConfig on configuration changes only,
 * assign each new hass independently, and clear on parent disconnect.
 */
export class ChildCardHost {
  readonly #container: Pick<HTMLElement, "replaceChildren">;
  readonly #allowedTypes: ReadonlySet<string>;
  readonly #platform: ChildCardPlatform;
  readonly #options: {
    allowInstalledCustom?: boolean;
    allowHarborlineLeaf?: boolean;
    allowNativeContainers?: boolean;
    onUnavailable?: () => void;
  };
  #child?: LovelaceCard<ChildConfig>;
  #hass?: HomeAssistant;
  #generation = 0;

  constructor(
    container: Pick<HTMLElement, "replaceChildren">,
    allowedTypes: Iterable<string>,
    platform: ChildCardPlatform = globalThis,
    options: {
      allowInstalledCustom?: boolean;
      allowHarborlineLeaf?: boolean;
      allowNativeContainers?: boolean;
      onUnavailable?: () => void;
    } = {},
  ) {
    this.#container = container;
    this.#allowedTypes = new Set(allowedTypes);
    this.#platform = platform;
    this.#options = options;
  }

  set hass(hass: HomeAssistant) {
    this.#hass = hass;
    if (!this.#child) return;
    try {
      this.#child.hass = hass;
    } catch {
      // A faulty optional child must not break subsequent parent HA updates.
      this.clear();
      this.#options.onUnavailable?.();
    }
  }

  getCardSize(): number {
    const child = this.#child as
      (LovelaceCard<ChildConfig> & { getCardSize?: () => number }) | undefined;
    try {
      const size = child?.getCardSize?.();
      return typeof size === "number" && Number.isFinite(size) && size > 0
        ? size
        : child
          ? 1
          : 0;
    } catch {
      return 1;
    }
  }

  clear(): void {
    this.#generation++;
    if (this.#child) this.#container.replaceChildren();
    this.#child = undefined;
  }

  async setConfig(input: unknown): Promise<ChildSlotResult> {
    this.clear();
    const generation = this.#generation;
    if (input == null) return "empty";

    try {
      if (typeof input !== "object" || Array.isArray(input))
        return "unavailable";
      const config = structuredClone(input) as ChildConfig;
      if (
        !allowedType(
          config.type,
          this.#allowedTypes,
          Boolean(this.#options.allowInstalledCustom),
          Boolean(this.#options.allowHarborlineLeaf),
          Boolean(this.#options.allowNativeContainers),
        )
      )
        return "unavailable";
      if (config.type.startsWith("custom:")) {
        const tag = config.type.slice("custom:".length);
        const registry = this.#platform.customElements;
        if (!registry?.get(tag)) {
          // The Marketplace suite registers the generic wrapper before its
          // asynchronous weather family and scoreboard imports. A wide slot
          // may become visible during that startup window. Await registration
          // only for opted-in Harborline leaf children; no resources are loaded
          // and missing standalone siblings still fall back to the pill.
          if (
            !this.#options.allowHarborlineLeaf ||
            !tag.startsWith("harborline-") ||
            !registry?.whenDefined
          )
            return "unavailable";
          let timer: ReturnType<typeof setTimeout> | undefined;
          try {
            const registered = await Promise.race([
              registry.whenDefined(tag).then(() => true),
              new Promise<boolean>((resolve) => {
                timer = setTimeout(() => resolve(false), 5000);
              }),
            ]);
            if (generation !== this.#generation) return "superseded";
            if (!registered || !registry.get(tag)) return "unavailable";
          } finally {
            clearTimeout(timer);
          }
        }
      }

      const helpers = await this.#platform.loadCardHelpers?.();
      if (generation !== this.#generation) return "superseded";
      let child = helpers?.createCardElement?.(config);
      // An already registered custom element has a public setConfig contract.
      // That contract is enough outside HA's helper context (e.g. a standalone
      // wrapper). Native cards still require HA helpers; do not bypass an
      // available helper's error or attempt to register any missing child.
      if (!helpers?.createCardElement && config.type.startsWith("custom:")) {
        const custom = this.#platform.document?.createElement(
          config.type.slice("custom:".length),
        ) as LovelaceCard<ChildConfig> | undefined;
        if (!custom || typeof custom.setConfig !== "function")
          return "unavailable";
        custom.setConfig(config);
        child = custom;
      }
      const nativeTag = `hui-${config.type}-card`;
      // HA starts lazy imports in createCardElement and may return an unconfigured
      // placeholder. Wait for the platform to register that native tag, then ask
      // the same public helper to create the actual card. Never mount the placeholder.
      const registry = this.#platform.customElements;
      if (
        this.#options.allowInstalledCustom &&
        child?.localName === nativeTag &&
        typeof child.setConfig !== "function" &&
        registry?.whenDefined
      ) {
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          const registered = await Promise.race([
            registry.whenDefined(nativeTag).then(() => true),
            new Promise<boolean>((resolve) => {
              timer = setTimeout(() => resolve(false), 5000);
            }),
          ]);
          if (generation !== this.#generation) return "superseded";
          if (!registered) return "unavailable";
        } finally {
          clearTimeout(timer);
        }
        child = helpers?.createCardElement?.(config);
      }
      // HA may also return an error card instead of a usable child.
      if (
        !child ||
        child.localName === "hui-error-card" ||
        typeof child.setConfig !== "function"
      )
        return "unavailable";
      if (this.#hass) child.hass = this.#hass;
      if (generation !== this.#generation) return "superseded";
      this.#container.replaceChildren(child);
      this.#child = child;
      return "mounted";
    } catch {
      return generation === this.#generation ? "unavailable" : "superseded";
    }
  }
}
