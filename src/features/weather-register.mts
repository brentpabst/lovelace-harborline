import { isEntityId as entityId } from "../entity-id.mjs";
import { escapeHtml as html } from "../ui/markup.mjs";
import {
  HarborlineCard,
  localDate,
  syncSectionStyles,
  clearSectionStyles,
} from "../ui/lovelace-card.mjs";
import { registerCurrentWeather } from "./weather-factory.mjs";
import { registerStationCards } from "./station-weather.mjs";
import { registerWeatherAlert } from "./weather-alerts.mjs";

let registered = false;

// Preserve the suite's weather registrations for existing dashboards.
export function registerWeatherFamily() {
  if (registered) return;
  const Weather = registerCurrentWeather();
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
