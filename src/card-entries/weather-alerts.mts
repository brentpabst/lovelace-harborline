import { registerWeatherAlert } from "../features/weather-alerts.mjs";
import { makeWeatherCard } from "../features/weather-factory.mjs";

registerWeatherAlert(makeWeatherCard());
