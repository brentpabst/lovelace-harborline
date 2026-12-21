import { isEntityId as entityId } from "../entity-id.mjs";
import { escapeHtml as html } from "../ui/markup.mjs";
import { HarborlineCard, localDate } from "../ui/lovelace-card.mjs";
import { createCurrentWeather } from "./current-weather.mjs";

export function makeWeatherCard() {
  return createCurrentWeather(HarborlineCard, { html, localDate, entityId });
}

// Register only Current Weather; importing this factory defines no cards.
export function registerCurrentWeather() {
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
  return Weather;
}
