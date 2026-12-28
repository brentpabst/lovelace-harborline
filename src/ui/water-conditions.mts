/** Read-only, entity-driven water presentation for the existing generic shell.
 * Equipment logic and estimates belong to Home Assistant, never this renderer. */
import { isEntityId } from "../entity-id.mjs";
import {
  formatNumber,
  resolveLocale,
  translate,
} from "../localization/locale.mjs";
import type { HomeAssistant, EntityState } from "../types.js";

export interface WaterConditionsConfig {
  temperature_entity?: string;
  circulating_entity?: string;
  heating_entity?: string;
  status_entity?: string;
  estimate_entity?: string;
}

type Tone = "cool" | "moderate" | "warm" | "neutral";
type Presentation = "flowing" | "still" | "unavailable";
interface WaterConditionsModel {
  temperature: string;
  unit: string;
  tone: Tone;
  presentation: Presentation;
  heating: boolean;
  status: string;
  estimate: string;
}

function finiteReading(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim()))
    return null;
  const reading = Number(value);
  return Number.isFinite(reading) ? reading : null;
}

/** Classify without converting the displayed measurement or assuming a unit.
 * Compare in the sensor's actual scale to avoid rounding at band boundaries. */
export function waterTone(value: number, unit: string): Tone {
  if (!Number.isFinite(value)) return "neutral";
  const thresholds: Record<string, [number, number]> = {
    "°F": [60, 90],
    "°C": [(60 - 32) / 1.8, (90 - 32) / 1.8],
    K: [(60 - 32) / 1.8 + 273.15, (90 - 32) / 1.8 + 273.15],
  };
  const key = typeof unit === "string" ? unit.trim() : "";
  const band = Object.hasOwn(thresholds, key) ? thresholds[key] : undefined;
  if (!band) return "neutral";
  return value < band[0] ? "cool" : value < band[1] ? "moderate" : "warm";
}

const stateText = (value: unknown): string =>
  typeof value === "string" &&
  !["", "unknown", "unavailable"].includes(value.trim().toLowerCase())
    ? value.trim()
    : "";

const trustedAttribute = (entity: EntityState | undefined, name: string) =>
  entity?.state !== "unavailable" ? entity?.attributes?.[name] : undefined;

function booleanValue(value: unknown): boolean | undefined {
  if (value === true || value === "on") return true;
  if (value === false || value === "off") return false;
  return undefined;
}

export function resolveWaterConditions(
  config: WaterConditionsConfig | undefined,
  hass: HomeAssistant | undefined,
): WaterConditionsModel | null {
  if (!isEntityId(config?.temperature_entity)) return null;
  const source = hass?.states[config.temperature_entity];
  const locale = resolveLocale(hass);
  // An explicit override takes precedence even if missing/unknown. Never
  // substitute an apparently valid stale attribute when the override fails.
  const sourceState = (id: string | undefined) =>
    isEntityId(id) ? hass?.states[id] : undefined;
  const configuredCirculation =
    config.circulating_entity !== undefined ||
    Object.hasOwn(source?.attributes ?? {}, "circulating");
  const circulating = booleanValue(
    config.circulating_entity !== undefined
      ? sourceState(config.circulating_entity)?.state
      : trustedAttribute(source, "circulating"),
  );
  const heatSource = sourceState(config.heating_entity);
  const heater =
    config.heating_entity !== undefined
      ? heatSource?.state === "unavailable" || heatSource?.state === "unknown"
        ? undefined
        : isEntityId(config.heating_entity, "climate")
          ? heatSource?.attributes?.hvac_action === "heating"
          : booleanValue(heatSource?.state)
      : booleanValue(trustedAttribute(source, "heating"));
  const suppliedStatus = stateText(
    config.status_entity !== undefined
      ? sourceState(config.status_entity)?.state
      : trustedAttribute(source, "status"),
  );
  const suppliedEstimate = stateText(
    config.estimate_entity !== undefined
      ? sourceState(config.estimate_entity)?.state
      : trustedAttribute(source, "estimate"),
  );
  const reading = finiteReading(source?.state);
  const presentation: Presentation =
    circulating === false
      ? "still"
      : reading === null || (configuredCirculation && circulating !== true)
        ? "unavailable"
        : "flowing";
  const heating =
    presentation === "flowing" && circulating === true && heater === true;
  const unit =
    presentation === "flowing"
      ? stateText(trustedAttribute(source, "unit_of_measurement"))
      : "";
  return {
    presentation,
    temperature:
      presentation === "flowing" && reading !== null
        ? formatNumber(locale, reading, {
            minimumFractionDigits: 1,
            maximumFractionDigits: 1,
          })
        : "",
    unit,
    tone:
      presentation === "flowing" && reading !== null
        ? waterTone(reading, unit)
        : "neutral",
    heating,
    status:
      suppliedStatus ||
      (presentation === "still"
        ? translate(locale, "water.circulationOff")
        : presentation === "unavailable"
          ? translate(locale, "water.unavailable")
          : ""),
    estimate: heating ? suppliedEstimate : "",
  };
}

/** Static decorative SVGs: gradients taper the individual strokes, and CSS
 * gives each its own gentle motion. No private data or SVG from HA is used.
 * User/template strings enter the DOM only through textContent. */
const waves = `<svg class="water-waves" viewBox="0 0 200 84" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="water-taper" gradientUnits="userSpaceOnUse" x1="5" x2="195" y1="0" y2="0">
      <stop stop-color="currentColor" stop-opacity="0"/>
      <stop offset=".14" stop-color="currentColor"/>
      <stop offset=".84" stop-color="currentColor"/>
      <stop offset="1" stop-color="currentColor" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <g class="water-wave-lines" fill="none" stroke="url(#water-taper)" stroke-width="2.8" stroke-linecap="round">
    <path d="M7 13 C26 3 36 4 52 12 S79 21 96 11 S122 4 138 12 S169 22 193 9"/>
    <path d="M6 32 C24 25 40 37 57 32 S80 21 100 29 S125 40 146 31 S175 25 194 33"/>
    <path d="M7 48 C23 57 38 54 55 45 S80 41 100 49 S123 55 140 47 S169 40 193 50"/>
    <path d="M8 68 C27 61 42 67 57 73 S86 78 106 68 S133 62 152 70 S176 76 192 67"/>
  </g>
  <g class="water-flat-lines" fill="none" stroke="url(#water-taper)" stroke-width="2.5" stroke-linecap="round">
    <path d="M25 23H175"/><path d="M8 42H192"/><path d="M32 61H168"/>
  </g>
</svg>`;
const heat = `<svg class="water-heat" viewBox="0 0 200 40" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="water-heat-taper" gradientUnits="userSpaceOnUse" x1="0" y1="2" x2="0" y2="39">
      <stop stop-color="currentColor" stop-opacity="0"/>
      <stop offset=".24" stop-color="currentColor"/>
      <stop offset=".72" stop-color="currentColor"/>
      <stop offset="1" stop-color="currentColor" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <g fill="none" stroke="url(#water-heat-taper)" stroke-width="2.8" stroke-linecap="round">
    <path d="M64 34C70 27 70 22 64 18S58 9 64 5"/>
    <path d="M100 34C106 27 106 22 100 18S94 9 100 5"/>
    <path d="M136 34C142 27 142 22 136 18S130 9 136 5"/>
  </g>
</svg>`;

export class WaterConditions {
  readonly element = document.createElement("section");
  readonly #value = document.createElement("span");
  readonly #unit = document.createElement("small");
  readonly #reading = document.createElement("div");
  readonly #status = document.createElement("p");
  readonly #estimate = document.createElement("p");
  readonly #art = document.createElement("div");
  #config?: WaterConditionsConfig;
  #hass?: HomeAssistant;
  #snapshot = "";

  constructor() {
    this.element.className = "water-conditions";
    this.element.hidden = true;
    this.element.setAttribute("role", "group");
    this.#reading.className = "water-reading";
    this.#reading.append(this.#value, this.#unit);
    this.#status.className = "water-status";
    this.#estimate.className = "water-estimate";
    const stage = document.createElement("div");
    stage.className = "water-stage";
    const copy = document.createElement("div");
    copy.className = "water-copy";
    copy.append(this.#reading, this.#status);
    this.#art.className = "water-art";
    this.#art.setAttribute("aria-hidden", "true");
    this.#art.innerHTML = heat + waves;
    stage.append(copy, this.#art);
    this.element.append(stage, this.#estimate);
  }

  setConfig(config: WaterConditionsConfig | undefined) {
    this.#config = config;
    this.#update();
  }

  set hass(hass: HomeAssistant) {
    this.#hass = hass;
    this.#update();
  }

  #update() {
    const model = resolveWaterConditions(this.#config, this.#hass);
    this.element.hidden = !model;
    if (!model) return;
    const locale = resolveLocale(this.#hass);
    const snapshot = JSON.stringify([model, locale]);
    if (this.#snapshot === snapshot) return;
    this.#snapshot = snapshot;
    this.element.dataset.waterPresentation = model.presentation;
    this.element.dataset.waterTone = model.tone;
    this.element.toggleAttribute("data-water-heating", model.heating);
    this.element.setAttribute(
      "aria-label",
      translate(locale, model.heating ? "water.heating" : "water.conditions"),
    );
    this.#reading.hidden = !model.temperature;
    this.#value.textContent = model.temperature;
    this.#unit.textContent = model.unit;
    this.#unit.hidden = !model.unit;
    this.#status.hidden = !model.status;
    this.#status.textContent = model.status;
    this.#estimate.hidden = !model.estimate;
    this.#estimate.textContent = model.estimate;
    this.#art.hidden = model.presentation === "unavailable";
  }
}
