import { isEntityId as entityId } from "../entity-id.mjs";
import { escapeHtml as html } from "../ui/markup.mjs";
import {
  HarborlineCard,
  localDate,
  syncSectionStyles,
  clearSectionStyles,
} from "../ui/lovelace-card.mjs";
import { makeWeatherCard } from "./weather-factory.mjs";
import { registerStationCards } from "./station-weather.mjs";
import { registerAirQualityCard } from "./air-quality-card.mjs";
import { registerWeatherAlert } from "./weather-alerts.mjs";

let registered = false;

// Register the canonical weather family.
export function registerWeatherFamily() {
  if (registered) return;
  const Weather = makeWeatherCard();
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
  registerAirQualityCard();
  registered = true;
}
