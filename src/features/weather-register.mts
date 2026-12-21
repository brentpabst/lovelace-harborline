import { isEntityId as entityId } from "../entity-id.mjs";
import { escapeHtml as html } from "../ui/markup.mjs";
import {
  HarborlineCard,
  localDate,
  syncSectionStyles,
  clearSectionStyles,
} from "../ui/lovelace-card.mjs";
import { createCurrentWeather } from "./current-weather.mjs";
import { registerStationCards } from "./station-weather.mjs";
import { registerWeatherAlert } from "./weather-alerts.mjs";

let registered = false;

// This compatibility registrar preserves the combined bundle's existing card tags.
// Per-card entry points can use the private constructor factory without public sibling tags.
export function makeWeatherCard() {
  return createCurrentWeather(HarborlineCard, { html, localDate, entityId });
}

export function registerWeatherFamily() {
  if (registered) return;
  const tag = "harborline-ui-home-weather";
  const Weather =
    (customElements.get(tag) as unknown as
      ReturnType<typeof makeWeatherCard> | undefined) ?? makeWeatherCard();
  if (!customElements.get(tag)) {
    if (!Weather.getStubConfig) Weather.getStubConfig = () => ({});
    customElements.define(tag, Weather as unknown as CustomElementConstructor);
  }
  window.customCards ??= [];
  if (!window.customCards.some((card) => card.type === tag)) {
    window.customCards.push({
      type: tag,
      name: "Navy Home · Weather",
      description: "Conditions and optional local station readings.",
      preview: true,
    });
  }
  registerStationCards({
    Base: HarborlineCard,
    Weather,
    html,
    localDate,
    entityId,
    syncSectionStyles,
    clearSectionStyles,
  });
  registerWeatherAlert(Weather);
  registered = true;
}
