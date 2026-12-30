# Components and reference libraries

This is the source map, not a recommendation to install every listed library. Native-first; reuse before adding anything.

| Area       | Portable code and existing building blocks                                                                                                                                                                                                                                                          |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| All tabs   | `harborline-header` provides heading, clock/greeting, status and action slots. `harborline-card` provides standard, accent and pill presentations. `src/ui/chrome.mts` owns [shared CardShell](card-shell-contract.md); `drawers.mts` owns drawer behavior and header.                              |
| Home       | Native layout, generic card wrapping optional external Calendar Card Pro preview/agenda, `harborline-climate`, `harborline-tv`, `harborline-weather`, `harborline-security-summary`, and `harborline-team-scoreboard`. Assist is a generic pill with native action.                                  |
| Security   | `harborline-security-alarm`, `harborline-security-entry`, `harborline-security-cameras`, and `harborline-security-timeline`. Timeline can be nested in header action drawer. Existing device safeguards remain.                                                                                     |
| Weather    | `harborline-weather`, `harborline-weather-details` (wind or sky), `harborline-weather-forecast`, `harborline-weather-rain`, `harborline-weather-history`, `harborline-weather-alerts`, `harborline-air-quality`, and `harborline-moon`. Generic card wraps native picture-entity for single camera. |
| Appliances | `harborline-appliances` per washer, dryer, dishwasher or vacuum; explicit appliance controls for laundry and optional native cleaning controls and guarded station buttons for vacuum. Native heading and entities remain appropriate for refrigeration settings.                                   |

The public inventory is 19 canonical types; presentations are configurations, not additional public types. Calendar Card Pro is external, optional and not a requirement.

## Runtime dependencies

- HA native: `tile`, Climate Tile features, `heading`, `entities`, `conditional`, Sections, Assist, History/Recorder, calendar/forecast APIs, and native camera playback. Use [documented custom UI APIs](https://contributors.home-assistant.io/frontend/custom-ui/) and isolate compatibility usage.
- The included demo and Harborline cards need no third-party dashboard resources. [Optional integrations](install.md#optional-dashboard-add-ons) for a dashboard you assemble yourself are declared in [`dependencies.json`](../dependencies.json).
- [Harborline Theme](https://github.com/brentpabst/lovelace-harborline-theme) owns the optional palette and offline fonts. Cards use theme variables or local/system fallbacks and never fetch web fonts.
- Hardware integrations (e.g. weather provider/station, camera, team data, appliances) are instance dependencies. This project reads their bound HA entities; it does not install or configure them.

## Architecture references and optional installs

- [Mushroom](https://github.com/piitaya/lovelace-mushroom): shared presentation and theme tokens, feature-local configuration and editor, one build entry. Borrow the separation, not its aesthetics. Only the specifically configured Mushroom Entity Card slot is an optional runtime integration; the package is not a requirement.
- HA [Tile features](https://www.home-assistant.io/dashboards/features/) and [native actions](https://www.home-assistant.io/dashboards/actions/) are the first choice for controls. [Button Card](https://github.com/custom-cards/button-card) templates and [Bubble Card](https://github.com/Clooos/Bubble-Card) are comparisons, not dependencies and not reasons to replace existing drawers.

## Page headings in the example

All views use the same `harborline-header`. Home explicitly enables clock and greeting; Weather may nest station status; Security may expose Activity in its action slot; Appliances may have title only. Native layout remains independent.

Each standalone card has an independent module closure and needs neither the full suite nor Harborline theme. Optional configured custom children require their own installed resources when using standalone archives. Use local unavailable fallbacks. Retired aliases are removed; export and migrate dashboards before upgrade. See [migration](../README.md#breaking-card-name-migration) and [standalone dependencies](standalone-dependency-map.md).
