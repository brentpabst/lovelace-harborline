# Standalone Harborline cards

The all-cards Marketplace item remains supported. Each of the 19 independent ZIPs is a separately built **manual resource**. No other Harborline card, suite wrapper or optional theme is needed to register it. A deliberately configured custom child must be installed separately when using a standalone parent. Native children use Home Assistant itself.

## Install an individual card

1. Download the complete archive from the published release (or build it with `npm run package`).
2. Extract its contents into a distinct versioned directory under your Home Assistant `www/` folder, retaining all relative paths; for example, `www/harborline-weather/pilot-1/`.
3. Add the individual stable entry URL as a JavaScript module in dashboard resources, e.g. `/local/harborline-weather/pilot-1/card-entries/station-weather.mjs`. Do not register every helper module.
4. Configure the exact public card type below with your verified data sources. For example, `type: custom:harborline-weather` with a weather entity and optional station bindings.
5. Verify the result in a separate dashboard. Retired types need explicit migration before the new resource is installed.

| Archive basename                   | Stable module entry                 | Public type                           | Required inputs / runtime boundary                                          |
| ---------------------------------- | ----------------------------------- | ------------------------------------- | --------------------------------------------------------------------------- |
| `harborline-card.zip`              | `ui/embedded-card.mjs`              | `custom:harborline-card`              | Independent shell; configured optional child must be available to Lovelace. |
| `harborline-header.zip`            | `ui/page-heading.mjs`               | `custom:harborline-header`            | Generic heading; optional nested child must be independently available.     |
| `harborline-weather.zip`           | `card-entries/station-weather.mjs`  | `custom:harborline-weather`           | HA weather; optional station, alerts, forecast and outlook bindings.        |
| `harborline-weather-rain.zip`      | `card-entries/station-rain.mjs`     | `custom:harborline-weather-rain`      | Rain and optional lightning data; Recorder for historical data.             |
| `harborline-moon.zip`              | `features/moon.mjs`                 | `custom:harborline-moon`              | Local lunar calculation, no entity.                                         |
| `harborline-weather-forecast.zip`  | `card-entries/station-forecast.mjs` | `custom:harborline-weather-forecast`  | HA weather provider with supported hourly/daily forecast.                   |
| `harborline-weather-history.zip`   | `card-entries/station-history.mjs`  | `custom:harborline-weather-history`   | Station entities and Recorder.                                              |
| `harborline-air-quality.zip`       | `card-entries/air-quality.mjs`      | `custom:harborline-air-quality`       | Explicit outdoor US AQI and optional pollutant sensors.                     |
| `harborline-weather-details.zip`   | `card-entries/weather-trend.mjs`    | `custom:harborline-weather-details`   | Station readings for selected wind or sky presentation.                     |
| `harborline-weather-alerts.zip`    | `card-entries/weather-alerts.mjs`   | `custom:harborline-weather-alerts`    | Configured alert entity; no mandatory NWS provider.                         |
| `harborline-security-cameras.zip`  | `features/security-cameras.mjs`     | `custom:harborline-security-cameras`  | Explicit camera; optional motion/detection/doorbell entities.               |
| `harborline-security-timeline.zip` | `features/activity.mjs`             | `custom:harborline-security-timeline` | Explicit entity sources and Recorder.                                       |
| `harborline-security-alarm.zip`    | `card-entries/security-alarm.mjs`   | `custom:harborline-security-alarm`    | HA alarm panel; native PIN and supported guarded actions.                   |
| `harborline-security-entry.zip`    | `card-entries/security-entry.mjs`   | `custom:harborline-security-entry`    | Lock/contact/cover data and explicit garage safety configuration.           |
| `harborline-security-summary.zip`  | `card-entries/security-summary.mjs` | `custom:harborline-security-summary`  | Configured alarm and entry sensors or devices; existing guards.             |
| `harborline-climate.zip`           | `features/climate.mjs`              | `custom:harborline-climate`           | Configured HA climate entities and supported climate features.              |
| `harborline-tv.zip`                | `features/tv.mjs`                   | `custom:harborline-tv`                | Configured HA media_player entities and supported television features.      |
| `harborline-team-scoreboard.zip`   | `features/hockey.mjs`               | `custom:harborline-team-scoreboard`   | Configured team-game entity and optional feed artwork.                      |
| `harborline-appliances.zip`        | `features/appliances.mjs`           | `custom:harborline-appliances`        | Appliance stage data, Recorder, explicit supported control mappings.        |

## Optional external and native children

The generic Card can use an installed custom child, such as Calendar Card Pro or Mini Graph Card. Calendar Card Pro is not a Harborline card and is needed only for that composition; native Assist and picture-entity use HA itself. Missing configured external children show a local unavailable state. See [Harborline Card](embedded-card.md). A standalone Header may host a timeline only when its resource is separately installed.

## Mixing standalone resources with the suite

The suite is the single supported Marketplace item. A manual ZIP is not an
individual HACS or Marketplace listing. Add only the resources you use, in
separate folders, and prefer choosing either the suite or the individual
resources for everyday use. Same-build coexistence is tested in Chromium in
both load orders, as is selecting either installation on a fresh page.
Mixing versions of the same custom element is unsupported; a running page
uses the first definition. Remove the redundant resource URL before updating
and reload the dashboard.
