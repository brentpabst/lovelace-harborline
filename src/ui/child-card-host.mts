import type { HomeAssistant, LovelaceCard } from "../types.js";

type ChildConfig = Record<string, unknown> & { type: string };
type CardHelpers = {
  createCardElement?: (config: ChildConfig) => LovelaceCard<ChildConfig>;
};

export type ChildCardPlatform = {
  loadCardHelpers?: () => Promise<CardHelpers>;
  customElements?: Pick<CustomElementRegistry, "get">;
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
] as const;
const nativeTypes = new Set<string>(nativeLeafCardTypes);
const customCardType = /^custom:[a-z][a-z0-9-]*-[a-z0-9-]+$/;

function allowedType(
  type: unknown,
  types: ReadonlySet<string>,
  allowInstalledCustom: boolean,
): type is string {
  return (
    typeof type === "string" &&
    (nativeTypes.has(type)
      ? types.has(type) &&
        (allowInstalledCustom || type === "tile" || type === "button")
      : customCardType.test(type) &&
        !type.startsWith("custom:harborline-") &&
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
        )
      )
        return "unavailable";
      if (
        config.type.startsWith("custom:") &&
        !this.#platform.customElements?.get(config.type.slice("custom:".length))
      )
        return "unavailable";

      const helpers = await this.#platform.loadCardHelpers?.();
      if (generation !== this.#generation) return "superseded";
      const child = helpers?.createCardElement?.(config);
      // HA may return an error card or a not-yet-defined element. This initial
      // host intentionally supports only loaded children, not lazy-card internals.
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
