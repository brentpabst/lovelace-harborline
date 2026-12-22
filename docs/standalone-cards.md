# Standalone card resources

Harborline's all-cards Marketplace item remains supported. Each standalone ZIP below is a separately built **manual resource**. Current
Weather is the first example. It does not register Station
Weather, Climate, Calendar, the suite's variant wrapper, or a theme. A card and
its own editor are both packaged with the resource. Installing a Harborline
theme is optional.

1. From this source checkout, run `npm ci` and
   `node scripts/package-card.ts`. Do not commit the generated ZIP.
2. Extract the contents of `release/harborline-current-weather.zip` into a single
   versioned folder inside Home Assistant's `www/` directory, retaining relative
   paths. For example, choose `www/harborline-weather/pilot-1/`.
3. Add `/local/harborline-weather/pilot-1/card-entries/current-weather.mjs` as a
   **JavaScript Module** resource in Home Assistant. Use a new version directory
   when updating so relative module URLs change together.
4. Add a card with `type: custom:harborline-ui-home-weather` and a weather entity
   from your own installation. The existing card picker/editor is supported.
   Do not use the suite-only `custom:harborline-weather-feature` wrapper without
   the suite.

This is not a separate Marketplace listing or release yet. Do not register
the same card from two different versions. To roll back, remove just this
resource, restore the prior resource URL, and reload the dashboard. No other
card's resources need to change. Use a fresh dashboard load after changing resources; browsers cannot
replace a registered custom element in the same page. Keep the previous
versioned folder until the rollback window has passed.

The Station Conditions resource is a separate pilot ZIP:
`release/harborline-station-weather.zip`. Place it under a distinct versioned
`www/` folder and register its `card-entries/station-weather.mjs` module. Add
`type: custom:harborline-ui-station-local` with your weather entity and optional
station bindings. It does not define Current Weather or its editor. Both Weather archives passed separate native HA installs with fictional data.
The shared Header, Climate, read-only Alarm and Appliance Cycle also passed
separate native HA checks at phone and desktop widths. Other archives have
isolated Chromium smoke tests unless explicitly listed as native-verified.

Two additional manual Security resources use the same procedure:

| Archive                            | JavaScript module (relative to extracted folder) | Card type                             |
| ---------------------------------- | ------------------------------------------------ | ------------------------------------- |
| `harborline-security-cameras.zip`  | `features/security-cameras.mjs`                  | `custom:harborline-security-cameras`  |
| `harborline-security-activity.zip` | `features/activity.mjs`                          | `custom:harborline-security-timeline` |

Cameras requires configured camera entities; unavailable cameras show the
normal unavailable state without starting playback. Activity requires explicit
source configuration and Home Assistant Recorder availability for past events.
Neither needs a Harborline page wrapper, unrelated cards, or the optional
theme. The Security archive smoke uses simulated input and does not verify
real video playback, live services, or a native HA install for these two cards.

The other Station Weather controls can be installed the same way, one resource
at a time. For each row, the ZIP is `harborline-<resource>.zip` and its HA
resource is `card-entries/<resource>.mjs` inside the extracted folder.

| Resource           | Card type                               | Intentional prerequisites                                                                     |
| ------------------ | --------------------------------------- | --------------------------------------------------------------------------------------------- |
| `station-rain`     | `custom:harborline-ui-station-rain`     | Configured station rain/lightning readings                                                    |
| `station-forecast` | `custom:harborline-ui-station-forecast` | A Home Assistant weather entity with hourly or daily forecast support                         |
| `station-history`  | `custom:harborline-ui-station-history`  | Configured station entities and Home Assistant Recorder                                       |
| `station-camera`   | `custom:harborline-ui-station-camera`   | Configured camera entity and native HA picture-entity helper; unavailable previews stay local |
| `weather-trend`    | `custom:harborline-weather-trend`       | Set `presentation: wind` or `presentation: sky` and bind matching station readings            |

The older Station view heading is a compatibility presentation, not another
standalone header. Compose pages and headings in Home Assistant. The current
CI gate tests these five cards from their individual archives in Chromium;
native HA install was verified separately for the two initial weather cards.

Additional manual resources package standalone device cards:

| Resource         | Module inside its own versioned folder | Card type                                    | Intentional prerequisites                                                                   |
| ---------------- | -------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `climate`        | `features/climate.mjs`                 | `custom:harborline-ui-home-desktop-climate`  | Configured climate entities and the selected native HVAC features                           |
| `security-alarm` | `card-entries/security-alarm.mjs`      | `custom:harborline-ui-security-alarm-panel`  | A configured alarm entity and HA's native code-required keypad                              |
| `security-entry` | `card-entries/security-entry.mjs`      | `custom:harborline-ui-security-entry-points` | Configured exterior contacts/locks/covers and explicit obstruction sensors where applicable |

Keep those cards separate from one another. The archive tests use unavailable
fictional equipment and do not exercise real services, keypad input or device controls.

Team Tracker has two independently installable presentations. Both read a
configured Team Tracker sensor; each includes the same game-details drawer.
No second Harborline card needs to be installed. Team images and watch links
are optional.

| Archive                            | JavaScript module               | Card type                                   |
| ---------------------------------- | ------------------------------- | ------------------------------------------- |
| `harborline-hockey-scoreboard.zip` | `features/hockey.mjs`           | `custom:harborline-ui-home-team-scoreboard` |
| `harborline-team-tracker.zip`      | `card-entries/team-tracker.mjs` | `custom:harborline-ui-home-team-tracker`    |

The Appliance Cycle ZIP (`harborline-appliance-cycle.zip`) installs
`features/appliances.mjs` as a JavaScript Module. Use the existing
`custom:harborline-appliance-cycle-card` type, with a kind and status sensor.
History and remote controls require the relevant Home Assistant entities
and features. This resource registers no header or page wrapper.

The following Home surfaces are also standalone. They do not require the
Home tab or any other Harborline resource.

| Archive                           | JavaScript module                   | Card type                                        | Intentional prerequisites                                                 |
| --------------------------------- | ----------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------- |
| `harborline-calendar.zip`         | `features/calendar.mjs`             | `custom:harborline-ui-home-calendar`             | At least one configured HA calendar to display events                     |
| `harborline-assist.zip`           | `features/assist.mjs`               | `custom:harborline-ui-home-assist`               | HA frontend and an available Assist pipeline                              |
| `harborline-security-summary.zip` | `card-entries/security-summary.mjs` | `custom:harborline-ui-home-security`             | Admin-configured alarm and entry sensors or devices, with existing guards |
| `harborline-weather-alerts.zip`   | `card-entries/weather-alerts.mjs`   | `custom:harborline-ui-home-weather-alert-banner` | A configured supported alert or lightning sensor; otherwise hidden        |

Install the single reusable page heading from `harborline-page-heading.zip`.
Register only `ui/page-heading.mjs` inside its extracted, versioned folder.
The `custom:harborline-page-heading` card works on any route without the
suite, theme, or optional child cards. See the [heading guide](page-heading.md)
for status/action configuration and fallbacks. Existing full-suite wrapper
configuration is unaffected.

## Harborline Card

Install `harborline-card.zip` and register `ui/embedded-card.mjs` inside its extracted folder. See the [Harborline Card guide](embedded-card.md) for native and Mini Graph examples.

## Mixing standalone resources with the suite

The suite is the single supported Marketplace item. A manual ZIP is not an
individual HACS or Marketplace listing. Add only the resources you use, in
separate folders, and prefer choosing either the suite or the individual
resources for everyday use. Same-build coexistence is tested in Chromium in
both load orders, as is selecting either installation on a fresh page.
Mixing versions of the same custom element is unsupported; a running page
uses the first definition. Remove the redundant resource URL before updating
and reload the dashboard.
