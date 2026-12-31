# Standalone dependency map

This inventory follows [standaloneArtifacts](../scripts/package-card.ts) and the suite entry [harborline.ts](../src/harborline.ts). Each row is one manual ZIP resource, not a Marketplace listing. No retired aliases are registered.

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

Calendar Card Pro is optional external content for a generic card and its agenda drawer, not a Harborline archive. Native Assist and native picture-entity are generic card configurations, not additional archives. For older configurations, follow the [explicit migration guide](../README.md#breaking-card-name-migration).

## Asset and verification boundaries

The packaging allowlist gives each archive its own relative module and style files; it never resolves a sibling ZIP or the suite entry at runtime. Several station ZIPs share the same support modules and ship assets not needed for every presentation; presence in the ZIP is not evidence of an extra registered element. The shared weather reading module is added from the compiled manifest for the weather group when present. Weather loads its ambient module by relative asset URL and loads separate editor CSS on demand; retain the archive layout. Shared shell and drawer CSS is bundled as needed. The optional Harborline theme, its fonts and any site-owned artwork are not requirements; cards retain local/system fallbacks.

Radar (see #37) is **not** one of the 19 archives or a suite registration. A layout using Weather Radar Card must install/configure it separately; native weather forecasts are not radar imagery. Likewise Stack In Card, Mini Graph Card and Card Mod are separate layout/reference choices; they are not prerequisites for loading a standalone module. Data originates from installer-selected HA entities, not a packaged household configuration.

Packaging checks assert exact file membership and checksums. The coexistence test checks loading independent ZIPs and the same-build suite without registration clashes or missing requests under its scenarios. The separate native HA matrix verifies selected cards using fictional inputs; neither check guarantees all optional native features, on-demand assets, real camera playback, writable services, mixed-version resource order, or Marketplace installation. For broader confidence, exercise optional render/editor paths and unavailable/no-permission behavior in disposable HA before expanding verification claims.
