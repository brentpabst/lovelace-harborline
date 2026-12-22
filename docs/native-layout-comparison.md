# Optional native Climate and refrigeration comparison

[The native Sections view](../examples/native-layout-comparison.yaml) is a
separate fictional example, not a dashboard migration. It uses only Home
Assistant built-ins: no stack wrapper, custom card, or Card Mod. It puts two
sections side-by-side where the viewport permits and uses full-width cards
within each section so labels and controls can reflow.

| Area          | Replace with native where equivalent                                                                                                                                                                                                                                                                                                          | Keep the deliberate exception                                                                                                                                                                                                                                      |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Climate       | Use a Heading and one [Tile](https://www.home-assistant.io/dashboards/tile/) per zone. Put mode and current temperature in the state line; put target temperature and supported HVAC mode [controls](https://www.home-assistant.io/dashboards/features/) below. Leave a deliberately read-only or unconfigured zone without control features. | Keep the compact desktop Climate card if the side-by-side zone summary, dense per-zone controls, or distinct unavailable treatment is required. That presentation is not identical to full native tiles.                                                           |
| Refrigeration | Use an Entities card for current readings and a [History Graph](https://www.home-assistant.io/dashboards/history-graph/) for the same time window. Use recorded numeric temperature sensors with a common unit.                                                                                                                               | Keep existing trend cards where thresholds, per-chamber scale, or presentation-specific sparklines are required. Split the native graph by chamber if the combined axis hides small changes. A fresh installation lacks a 12-hour history until Recorder has data. |

To exercise the comparison on disposable Home Assistant, run:

```sh
HARBORLINE_NATIVE_LAYOUT=1 npm run test:ha:disposable
```

This appends the native view to the fictional test dashboard only, seeds demo
states, and checks both phone and desktop widths in light and dark. Climate
commands are captured and answered in the test browser, never forwarded to the
server. Screenshots are written to `.local/render-proof`. The normal dashboard
example, desktop Climate card, and existing rolling-temperature graph are
unchanged. Do not paste the fictional IDs into a production dashboard.
