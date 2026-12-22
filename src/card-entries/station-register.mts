// Manual Station Conditions resource. Other cards and editors remain unregistered.
import { isEntityId as entityId } from "../entity-id.mjs";
import { escapeHtml as html } from "../ui/markup.mjs";
import {
  HarborlineCard,
  clearSectionStyles,
  localDate,
  syncSectionStyles,
} from "../ui/lovelace-card.mjs";
import {
  registerStationCards,
  type StationCardTag,
} from "../features/station-weather.mjs";
import { makeWeatherCard } from "../features/weather-factory.mjs";

export function registerStandaloneStation(tag: StationCardTag) {
  registerStationCards(
    {
      Base: HarborlineCard,
      Weather: makeWeatherCard(),
      html,
      localDate,
      entityId,
      syncSectionStyles,
      clearSectionStyles,
    },
    tag,
  );
}
