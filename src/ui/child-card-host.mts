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

const nativeTypes = new Set(["tile", "button"]);
const customCardType = /^custom:[a-z][a-z0-9-]*-[a-z0-9-]+$/;

function allowedType(
  type: unknown,
  types: ReadonlySet<string>,
): type is string {
  return (
    typeof type === "string" &&
    types.has(type) &&
    (nativeTypes.has(type) ||
      (customCardType.test(type) && !type.startsWith("custom:harborline-")))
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
  #child?: LovelaceCard<ChildConfig>;
  #hass?: HomeAssistant;
  #generation = 0;

  constructor(
    container: Pick<HTMLElement, "replaceChildren">,
    allowedTypes: Iterable<string>,
    platform: ChildCardPlatform = globalThis,
  ) {
    this.#container = container;
    this.#allowedTypes = new Set(allowedTypes);
    this.#platform = platform;
  }

  set hass(hass: HomeAssistant) {
    this.#hass = hass;
    if (!this.#child) return;
    try {
      this.#child.hass = hass;
    } catch {
      // A faulty optional child must not break subsequent parent HA updates.
      this.clear();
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
      if (!allowedType(config.type, this.#allowedTypes)) return "unavailable";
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
