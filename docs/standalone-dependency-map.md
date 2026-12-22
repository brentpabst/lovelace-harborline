# Standalone artifact dependency audit

This inventory follows [standaloneArtifacts](../scripts/package-card.ts) and the suite entry [harborline.ts](../src/harborline.ts). Each row is one manual ZIP resource, not a Marketplace listing. Prefix archives with `harborline-` and suffix with `.zip`; prefix card types with `custom:`. Paths are relative to the extracted archive. Requirements describe features, not packages to install automatically.

| Archive stem | JS module | Lovelace type | Data / native capability |
| --- | --- | --- | --- |
| current-weather | `card-entries/current-weather.mjs` | `harborline-ui-home-weather` | HA weather; optional station readings, alerts, forecast and outlook bindings. Own editor; optional values do not require sibling cards. |
| station-weather | `card-entries/station-weather.mjs` | `harborline-ui-station-local` | HA weather; optional local station metrics. |
| station-rain | `card-entries/station-rain.mjs` | `harborline-ui-station-rain` | Configured rain and optional lightning data; Recorder for historical series. |
| station-forecast | `card-entries/station-forecast.mjs` | `harborline-ui-station-forecast` | HA weather provider with the hourly/daily forecast types shown. |
| station-history | `card-entries/station-history.mjs` | `harborline-ui-station-history` | Station entities and Recorder history. |
| station-camera | `card-entries/station-camera.mjs` | `harborline-ui-station-camera` | User-configured camera source; playback depends on HA/provider and browser. |
| weather-trend | `card-entries/weather-trend.mjs` | `harborline-weather-trend` | Selected station metrics and Recorder history for trends. |
| security-cameras | `features/security-cameras.mjs` | `harborline-security-cameras` | Native HA camera presentation; optional motion/detection/doorbell entities for selection. |
| security-activity | `features/activity.mjs` | `harborline-security-timeline` | Explicit entity sources and Recorder for historical events. |
| climate | `features/climate.mjs` | `harborline-ui-home-desktop-climate` | Configured HA climate entities; mode/setpoint operations depend on supported features. |
| security-alarm | `card-entries/security-alarm.mjs` | `harborline-ui-security-alarm-panel` | HA alarm panel; native PIN UI and actions only when supported/allowed. |
| security-entry | `card-entries/security-entry.mjs` | `harborline-ui-security-entry-points` | Configured locks/contact/cover data; supported actions and garage safety configuration where used. |
| hockey-scoreboard | `features/hockey.mjs` | `harborline-ui-home-team-scoreboard` | Configured team-game entity; optional feed-provided artwork. No bundled team integration. |
| team-tracker | `card-entries/team-tracker.mjs` | `harborline-ui-home-team-tracker` | Same team data, compact presentation. |
| appliance-cycle | `features/appliances.mjs` | `harborline-appliance-cycle-card` | Appliance state/phase data; Recorder where history is surfaced; explicit service mappings only for supported controls. |
| calendar | `features/calendar.mjs` | `harborline-ui-home-calendar` | Configured HA calendars and HA calendar events API. |
| assist | `features/assist.mjs` | `harborline-ui-home-assist` | Native HA Assist with an available pipeline. |
| security-summary | `card-entries/security-summary.mjs` | `harborline-ui-home-security` | Configured alarm/lock/contacts/covers as applicable; HA security state and supported actions. |
| weather-alerts | `card-entries/weather-alerts.mjs` | `harborline-ui-home-weather-alert-banner` | Configured alert entity; no mandatory NWS provider installation by the card. |
| page-heading | `ui/page-heading.mjs` | `harborline-page-heading` | Generic heading. Any optional nested card selected by an installer must be available in their HA frontend. |

## Suite compatibility registrations

- `harborline-page`: `home` → `harborline-ui-live-heading`; `security` → `harborline-ui-security-navigation`; `weather` → `harborline-ui-station-heading`; `appliances` → `harborline-page-heading`; `section` → `harborline-ui-home-section-title`. The four non-generic presentation tags do not have separate archives. Security navigation expects the suite Activity timeline for its detail drawer.
- `harborline-weather-feature`: `glimpse` → `harborline-ui-home-weather`; `local` → `harborline-ui-station-local`. The wrapper and both implementations belong to the suite; individual ZIP consumers use the concrete type above.
- `harborline-hockey-feature`: `pill` → `harborline-ui-home-team-tracker`; `card` → `harborline-ui-home-team-scoreboard`.
- `harborline-ui-home-weather-editor` is the Weather editor element registered on demand, not a standalone Lovelace card. Do not configure it as a card type.

## Asset and verification boundaries

The packaging allowlist gives each archive its own relative module and style files; it never resolves a sibling ZIP or the suite entry at runtime. Several station ZIPs share the same support modules and ship assets not needed for every presentation; presence in the ZIP is not evidence of an extra registered element. The shared weather reading module is added from the compiled manifest for the weather group when present. Weather loads its ambient module by relative asset URL and loads separate editor CSS on demand; retain the archive layout. Shared shell and drawer CSS is bundled as needed. The optional Harborline theme, its fonts and any site-owned artwork are not requirements; cards retain local/system fallbacks.

Radar (see #37) is **not** one of the 20 archives or a suite registration. A layout using Weather Radar Card must install/configure it separately; native weather forecasts are not radar imagery. Likewise Stack In Card, Mini Graph Card and Card Mod are separate layout/reference choices; they are not prerequisites for loading a standalone module. Data originates from installer-selected HA entities, not a packaged household configuration.

Packaging checks assert exact file membership and checksums. The coexistence test checks loading independent ZIPs and the same-build suite without registration clashes or missing requests under its scenarios. The separate native HA matrix verifies selected cards using fictional inputs; neither check guarantees all optional native features, on-demand assets, real camera playback, writable services, mixed-version resource order, or Marketplace installation. For broader confidence, exercise optional render/editor paths and unavailable/no-permission behavior in disposable HA before expanding verification claims.
