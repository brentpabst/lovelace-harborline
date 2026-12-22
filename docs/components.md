# Components and reference libraries

This is the source map, not a recommendation to install every listed library. Native-first; reuse before adding anything.

| Area       | Portable code and existing building blocks                                                                                                                                                                                                                                                                                                                            |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| All tabs   | `harborline-page-heading` is the shared heading; `harborline-page` remains a compatibility adapter. `src/ui/chrome.mts` owns page/card/pill presentation; `card-shell.mts` owns the DOM-based card header adapter. `drawers.mts` owns drawer styling, readiness and shared header, imported directly by consumers. Existing variants/adapters are not new card types. |
| Home       | Native Sections and mobile Climate Tiles; existing Coming Up hero/calendar, Sky/Weather and alert variants, Security pill/desktop status, Assist routes to native Assist, hockey pill and scoreboard variants; custom desktop Climate control. Keep the phone-vs-desktop affordances.                                                                                 |
| Security   | Existing alarm and entry point renderers use read-only status, native PIN where available, existing lock/garage command safeguards; cameras use supported HA playback; Activity is a nested timeline and details drawer, not a fifth tab.                                                                                                                             |
| Weather    | Existing station/trend/forecast patterns plus rate/lightning and history. Cardinal compass is nested inside a trend, not a separate card. The Glimpse editor is exposed from the public wrapper; local station layout stays in YAML rather than misusing that editor.                                                                                                 |
| Appliances | One cycle card + drawer reused for three kinds. Explicit private control mappings; hardware-specific actions stay in the feature. Native Heading and Entities for refrigeration settings and existing graphs for recorded temperatures.                                                                                                                               |

## Runtime dependencies

- HA native: `tile`, Climate Tile features, `heading`, `entities`, `conditional`, Sections, Assist, History/Recorder, calendar/forecast APIs, and native camera playback. Use [documented custom UI APIs](https://contributors.home-assistant.io/frontend/custom-ui/) and isolate compatibility usage.
- Current layout example uses [Stack In Card](https://github.com/custom-cards/stack-in-card) on compact Climate, [Weather Radar Card](https://github.com/Makin-Things/weather-radar-card) for radar, and [Mini Graph Card](https://github.com/kalkih/mini-graph-card) for refrigeration. [Card Mod](https://github.com/thomasloven/lovelace-card-mod) supports the existing scoped style adaptations. Install these separately if using those views; no third-party plugin code is vendored.
- [Harborline Theme](https://github.com/brentpabst/lovelace-harborline-theme) owns the optional palette and offline fonts. Cards use theme variables or local/system fallbacks and never fetch web fonts.
- Hardware integrations (e.g. weather provider/station, camera, team data, appliances) are instance dependencies. This project reads their bound HA entities; it does not install or configure them.

## Architecture references, not required installs

- [Mushroom](https://github.com/piitaya/lovelace-mushroom): shared presentation and theme tokens, feature-local configuration and editor, one build entry. Borrow the separation, not its aesthetics or tag names.
- HA [Tile features](https://www.home-assistant.io/dashboards/features/) and [native actions](https://www.home-assistant.io/dashboards/actions/) are the first choice for controls. [Button Card](https://github.com/custom-cards/button-card) templates and [Bubble Card](https://github.com/Clooos/Bubble-Card) are comparisons, not dependencies and not reasons to replace existing drawers.

## Page headings in the example

The fictional Weather and Appliances views use a native Home Assistant Heading at title size. Their former demo headings showed only a title: the weather-station status/battery and location/eyebrow options were not configured in this sample. The native heading intentionally uses HA's own type and spacing, not the larger custom heading. Existing private dashboards that use those station fields or the older Harborline wrappers keep their current behavior; this is not an automatic migration.

Home uses the one existing [reusable Harborline heading](page-heading.md) with its clock and greeting explicitly enabled. The old Home and Live Heading tags remain compatible adapters; the example no longer needs either. The fictional Security view uses the same heading with the existing timeline in its optional action slot. The Activity drawer, Security cards and native Sections are retained; old Security configuration still works.
