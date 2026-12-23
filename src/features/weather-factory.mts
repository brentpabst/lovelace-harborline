import { isEntityId as entityId } from "../entity-id.mjs";
import { escapeHtml as html } from "../ui/markup.mjs";
import { HarborlineCard, localDate } from "../ui/lovelace-card.mjs";
import { createCurrentWeather } from "./current-weather.mjs";

export function makeWeatherCard() {
  return createCurrentWeather(HarborlineCard, { html, localDate, entityId });
}
