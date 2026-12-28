/** Only documented native media dimensions may be overridden. */
export type CompactMedia = {
  max_width?: number;
  aspect_ratio?: string;
  height?: string;
};
export function compactMediaKind(
  card: unknown,
): "aspect_ratio" | "height" | undefined {
  if (typeof card !== "object" || card === null || !("type" in card)) return;
  if (card.type === "picture-entity") return "aspect_ratio";
  if (card.type === "custom:weather-radar-card") return "height";
}
export function compactMediaOptions(card: unknown, input: unknown) {
  const kind = compactMediaKind(card);
  if (!kind || typeof input !== "object" || input === null) return;
  const config = input as CompactMedia;
  const width = config.max_width ?? 700;
  if (!Number.isInteger(width) || width < 320 || width > 1600) return;
  const value = config[kind];
  if (typeof value !== "string") return;
  if (kind === "aspect_ratio") {
    if (
      !/^\d+(?:\.\d+)?:\d+(?:\.\d+)?$/.test(value) ||
      value
        .split(":")
        .some((part) => !(Number(part) > 0 && Number.isFinite(Number(part))))
    )
      return;
  } else if (
    !/^\d+(?:\.\d+)?(?:px|%|em|rem|vh|vw)$/.test(value) ||
    !(parseFloat(value) > 0 && Number.isFinite(parseFloat(value)))
  )
    return;
  return { query: `(max-width: ${width}px)`, override: { [kind]: value } };
}
/** Subscribe only while attached; never rebuild media on unrelated HA updates. */
export class CompactMediaPresentation {
  #options?: ReturnType<typeof compactMediaOptions>;
  #query?: MediaQueryList;
  #connected = false;
  #matches = false;
  readonly #changed: () => void;
  readonly #getQuery: (query: string) => MediaQueryList | undefined;
  constructor(
    changed: () => void,
    getQuery = (query: string) => globalThis.matchMedia?.(query),
  ) {
    this.#changed = changed;
    this.#getQuery = getQuery;
  }
  configure(card: unknown, options: unknown): void {
    this.#detach();
    this.#options = compactMediaOptions(card, options);
    this.#attach();
  }
  connect(): void {
    if (this.#connected) return;
    this.#connected = true;
    this.#attach();
  }
  disconnect(): void {
    this.#connected = false;
    this.#detach();
  }
  apply(card: unknown): unknown {
    return this.#matches && this.#options && card && typeof card === "object"
      ? { ...card, ...this.#options.override }
      : card;
  }
  #attach(): void {
    if (!this.#connected || !this.#options) return;
    this.#query = this.#getQuery(this.#options.query);
    this.#matches = this.#query?.matches ?? false;
    this.#query?.addEventListener("change", this.#onChange);
  }
  #detach(): void {
    this.#query?.removeEventListener("change", this.#onChange);
    this.#query = undefined;
    this.#matches = false;
  }
  #onChange = (): void => {
    const matches = this.#query?.matches ?? false;
    if (matches === this.#matches) return;
    this.#matches = matches;
    this.#changed();
  };
}
