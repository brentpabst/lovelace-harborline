import {
  formatNumber,
  resolveLocale,
  translate,
} from "../localization/locale.mjs";
import { isEntityId } from "../entity-id.mjs";
import type { HomeAssistant } from "../types.js";

export type HeadingStatusItem = {
  entity: string;
  label?: string;
  presentation?: "binary" | "value";
  icon?: string;
  on_label?: string;
  off_label?: string;
  precision?: number;
  suffix?: string;
  color_state?: boolean;
  show_when?: "always" | "on" | "off" | "unavailable";
};

const text = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";
const precision = (value: unknown) =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= 0 &&
  value <= 6
    ? value
    : undefined;
const numericState = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

/** This read-only presentation has no inferred entity bindings or commands. */
export function statusItems(input: unknown): HeadingStatusItem[] {
  if (!Array.isArray(input)) return [];
  return input.flatMap((raw) => {
    if (!raw || typeof raw !== "object" || !isEntityId(raw.entity)) return [];
    return [
      {
        entity: raw.entity,
        label: text(raw.label),
        presentation:
          raw.presentation === "binary"
            ? ("binary" as const)
            : ("value" as const),
        icon: text(raw.icon),
        on_label: text(raw.on_label),
        off_label: text(raw.off_label),
        precision: precision(raw.precision),
        suffix: text(raw.suffix),
        color_state: raw.color_state === true,
        show_when:
          raw.presentation === "binary" &&
          ["on", "off", "unavailable"].includes(raw.show_when)
            ? raw.show_when
            : "always",
      },
    ];
  });
}

export function headingStatus(item: HeadingStatusItem, hass?: HomeAssistant) {
  const locale = resolveLocale(hass);
  const state = hass?.states[item.entity];
  const label = text(item.label);
  const value = text(state?.state);
  const unavailable = !value || value === "unavailable" || value === "unknown";
  const binary = item.presentation === "binary";
  const prefix = label ? label + " " : "";
  const descriptor = binary ? "" : text(item.suffix);
  if (unavailable || (binary && value !== "on" && value !== "off")) {
    const unavailableLabel = label || descriptor;
    return {
      text:
        (unavailableLabel ? unavailableLabel + " " : "") +
        translate(locale, "heading.unavailable"),
      tone: "unknown",
      binary,
    };
  }
  if (binary)
    return {
      text:
        prefix +
        (value === "on"
          ? text(item.on_label) || translate(locale, "heading.on")
          : text(item.off_label) || translate(locale, "heading.off")),
      tone: value === "on" ? "on" : "off",
      binary,
    };
  const unit = text(state?.attributes?.unit_of_measurement);
  const places = precision(item.precision);
  let display = value;
  if (places !== undefined) {
    const raw =
      unit && value.endsWith(unit)
        ? value.slice(0, -unit.length).trim()
        : value;
    const numeric = Number(raw);
    if (numericState.test(raw) && Number.isFinite(numeric))
      display = formatNumber(locale, numeric, {
        minimumFractionDigits: places,
        maximumFractionDigits: places,
        useGrouping: false,
      });
  }
  if (
    places === undefined &&
    numericState.test(value) &&
    Number.isFinite(Number(value))
  ) {
    const decimals = value.match(/\.(\d+)(?:$)/)?.[1]?.length;
    if (decimals !== undefined && decimals <= 20)
      display = formatNumber(locale, Number(value), {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
        useGrouping: false,
      });
  }
  const unitSuffix =
    unit && !display.endsWith(unit) ? (unit === "%" ? "" : " ") + unit : "";
  return {
    text: prefix + display + unitSuffix + (descriptor ? " " + descriptor : ""),
    tone: "value",
    binary,
  };
}

export function headingStatusVisible(
  item: HeadingStatusItem,
  tone: string,
): boolean {
  const condition = item.show_when;
  return (
    item.presentation !== "binary" ||
    !condition ||
    condition === "always" ||
    tone === (condition === "unavailable" ? "unknown" : condition)
  );
}

export class HeadingStatusContent {
  readonly element = document.createElement("div");
  #items: HeadingStatusItem[] = [];
  #hass?: HomeAssistant;
  readonly #rows: { row: HTMLElement; caption: HTMLElement }[] = [];
  constructor() {
    this.element.className = "page-heading-status-items";
    this.element.hidden = true;
    this.element.setAttribute("role", "group");
    this.element.setAttribute("aria-label", "Status");
  }
  configure(config: unknown): void {
    this.#items = statusItems(config);
    this.#rows.length = 0;
    this.element.replaceChildren();
    for (const item of this.#items) {
      const row = document.createElement("span");
      row.className = "page-heading-status-item";
      row.toggleAttribute(
        "data-color-state",
        item.presentation === "binary" && item.color_state === true,
      );
      if (item.presentation === "binary") {
        const dot = document.createElement("span");
        dot.className = "page-heading-status-dot";
        dot.setAttribute("aria-hidden", "true");
        row.append(dot);
      }
      if (item.icon) {
        const icon = document.createElement("ha-icon");
        icon.setAttribute("icon", item.icon);
        icon.setAttribute("aria-hidden", "true");
        row.append(icon);
      }
      const caption = document.createElement("span");
      row.append(caption);
      this.element.append(row);
      this.#rows.push({ row, caption });
    }
    this.element.hidden = !this.#items.length;
    this.#render();
  }
  set hass(hass: HomeAssistant) {
    this.#hass = hass;
    this.element.setAttribute(
      "aria-label",
      translate(resolveLocale(hass), "heading.status"),
    );
    this.#render();
  }
  #render(): void {
    this.#items.forEach((item, index) => {
      const { text, tone } = headingStatus(item, this.#hass);
      const { row, caption } = this.#rows[index];
      row.dataset.tone = tone;
      row.hidden = !headingStatusVisible(item, tone);
      if (caption.textContent !== text) caption.textContent = text;
    });
    this.element.hidden = !this.#rows.some(({ row }) => !row.hidden);
  }
}

/** Keep native flex geometry while aligning only a status group's rendered text.
 * Native cards can be much taller than the title, so making both items flex
 * baseline participants would move the title to the top of that row. */
export class PlainHeadingStatusAlignment {
  #observer?: ResizeObserver;
  #active = false;
  #raf?: number;
  #offset = 0;
  readonly #media =
    typeof matchMedia === "function"
      ? matchMedia("(min-width:701px)")
      : undefined;

  readonly #frame: HTMLElement;
  readonly #title: HTMLElement;
  readonly #status: HTMLElement;
  constructor(frame: HTMLElement, title: HTMLElement, status: HTMLElement) {
    this.#frame = frame;
    this.#title = title;
    this.#status = status;
  }

  configure(enabled: boolean): void {
    this.disconnect();
    if (!enabled || !this.#frame.isConnected) return;
    this.#active = true;
    if (typeof ResizeObserver === "function") {
      this.#observer = new ResizeObserver(this.#schedule);
      for (const element of new Set([
        this.#frame,
        this.#title,
        this.#status,
        ...Array.from(this.#frame.children),
      ]))
        this.#observer.observe(element);
    }
    window.addEventListener("resize", this.#schedule);
    this.#media?.addEventListener("change", this.#schedule);
    document.fonts?.addEventListener("loadingdone", this.#schedule);
    void document.fonts?.ready.then(this.#schedule);
    this.#schedule();
  }

  disconnect(): void {
    this.#active = false;
    this.#observer?.disconnect();
    this.#observer = undefined;
    if (this.#raf !== undefined) cancelAnimationFrame(this.#raf);
    this.#raf = undefined;
    window.removeEventListener("resize", this.#schedule);
    this.#media?.removeEventListener("change", this.#schedule);
    document.fonts?.removeEventListener("loadingdone", this.#schedule);
    this.#apply(0);
  }

  #schedule = (): void => {
    if (!this.#active || this.#raf !== undefined) return;
    this.#raf = requestAnimationFrame(() => {
      this.#raf = undefined;
      this.#measure();
    });
  };

  #apply(offset: number): void {
    if (Math.abs(offset) < 0.1) offset = 0;
    if (Math.abs(offset - this.#offset) < 0.1) return;
    this.#offset = offset;
    if (offset)
      this.#status.style.setProperty(
        "--heading-status-baseline-shift",
        offset + "px",
      );
    else this.#status.style.removeProperty("--heading-status-baseline-shift");
  }

  #measure(): void {
    const caption = this.#status.querySelector(
      ".page-heading-status-item:not([hidden]) > span:last-child",
    );
    if (
      !this.#active ||
      !this.#media?.matches ||
      this.#frame.hasAttribute("data-heading-clock") ||
      this.#status.hidden ||
      !caption
    )
      return this.#apply(0);
    const title = this.#title.parentElement?.getBoundingClientRect();
    const shifted = this.#status.getBoundingClientRect();
    const naturalTop = shifted.top - this.#offset;
    const naturalBottom = shifted.bottom - this.#offset;
    if (
      !title?.height ||
      !shifted.height ||
      naturalTop >= title.bottom - 1 ||
      naturalBottom <= title.top + 1
    )
      return this.#apply(0); // A wrapped status row must stay in its own line.

    // Zero-size inline probes share the real browser font baseline. Prepending
    // gets the first line of wrapped text; never compute an offset from font size.
    const probe = (parent: Element) => {
      const el = document.createElement("span");
      el.setAttribute("aria-hidden", "true");
      el.style.cssText =
        "display:inline-block;inline-size:0;block-size:0;vertical-align:baseline;visibility:hidden";
      parent.prepend(el);
      return el;
    };
    const headingProbe = probe(this.#title);
    const statusProbe = probe(caption);
    let offset =
      this.#offset +
      headingProbe.getBoundingClientRect().top -
      statusProbe.getBoundingClientRect().top;
    headingProbe.remove();
    statusProbe.remove();
    // Do not translate content into another flex line when a status group is
    // unusually tall or wraps. Preserve the original layout envelope.
    if (
      naturalTop + offset < Math.min(naturalTop, title.top) - 1 ||
      naturalBottom + offset > Math.max(naturalBottom, title.bottom) + 1
    )
      offset = 0;
    this.#apply(offset);
  }
}

/** Center short same-row controls on the title cap height; top-align tall slots. */
export class PlainHeadingPeerRowAlignment {
  #observer?: ResizeObserver;
  #active = false;
  #raf?: number;
  readonly #offsets = new WeakMap<HTMLElement, number>();
  readonly #media =
    typeof matchMedia === "function"
      ? matchMedia("(min-width:701px)")
      : undefined;
  readonly #frame: HTMLElement;
  readonly #title: HTMLElement;

  constructor(frame: HTMLElement, title: HTMLElement) {
    this.#frame = frame;
    this.#title = title;
  }

  configure(enabled: boolean): void {
    this.disconnect();
    if (!enabled || !this.#frame.isConnected) return;
    this.#active = true;
    if (typeof ResizeObserver === "function") {
      this.#observer = new ResizeObserver(this.#schedule);
      for (const element of new Set([
        this.#frame,
        this.#title,
        ...this.#peers(),
        ...Array.from(this.#frame.children),
      ]))
        this.#observer.observe(element);
    }
    window.addEventListener("resize", this.#schedule);
    this.#media?.addEventListener("change", this.#schedule);
    document.fonts?.addEventListener("loadingdone", this.#schedule);
    void document.fonts?.ready.then(this.#schedule);
    this.#schedule();
  }

  disconnect(): void {
    this.#active = false;
    this.#observer?.disconnect();
    this.#observer = undefined;
    if (this.#raf !== undefined) cancelAnimationFrame(this.#raf);
    this.#raf = undefined;
    window.removeEventListener("resize", this.#schedule);
    this.#media?.removeEventListener("change", this.#schedule);
    document.fonts?.removeEventListener("loadingdone", this.#schedule);
    for (const peer of this.#peers()) this.#apply(peer, 0);
  }

  #peers(): HTMLElement[] {
    return [
      ...this.#frame.querySelectorAll<HTMLElement>(
        ":scope > .page-heading-status-items:not([hidden]), :scope > .page-heading-slot:not([hidden])",
      ),
    ];
  }

  #schedule = (): void => {
    if (!this.#active || this.#raf !== undefined) return;
    this.#raf = requestAnimationFrame(() => {
      this.#raf = undefined;
      this.#measure();
    });
  };

  #apply(peer: HTMLElement, offset: number): void {
    if (Math.abs(offset) < 0.1) offset = 0;
    const previous = this.#offsets.get(peer) ?? 0;
    if (Math.abs(offset - previous) < 0.1) return;
    this.#offsets.set(peer, offset);
    if (offset)
      peer.style.setProperty("--heading-peer-row-shift", offset + "px");
    else peer.style.removeProperty("--heading-peer-row-shift");
  }

  #measure(): void {
    if (
      !this.#active ||
      !this.#media?.matches ||
      this.#frame.hasAttribute("data-heading-clock") ||
      this.#frame.hasAttribute("data-heading-status-baseline")
    ) {
      for (const peer of this.#peers()) this.#apply(peer, 0);
      return;
    }
    const titleRect = this.#title.getBoundingClientRect();
    if (titleRect.height <= 0) return;
    const titleMid = (titleRect.top + titleRect.bottom) / 2;
    const titleTop = titleRect.top;
    for (const peer of this.#peers()) {
      const previous = this.#offsets.get(peer) ?? 0;
      const peerRect = peer.getBoundingClientRect();
      const naturalTop = peerRect.top - previous;
      const naturalBottom = peerRect.bottom - previous;
      const peerHeight = naturalBottom - naturalTop;
      if (peerHeight <= 0) {
        this.#apply(peer, 0);
        continue;
      }
      if (naturalBottom <= titleTop + 1 || naturalTop >= titleRect.bottom - 1) {
        this.#apply(peer, 0);
        continue;
      }
      const tall = peerHeight > titleRect.height * 1.25;
      let shift = tall
        ? titleTop - naturalTop
        : titleMid - (naturalTop + peerHeight / 2);
      if (
        !tall &&
        (naturalTop + shift < titleTop - 1 ||
          naturalBottom + shift > titleRect.bottom + 1)
      )
        shift = 0;
      this.#apply(peer, shift);
    }
  }
}
