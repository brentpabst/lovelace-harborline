# Standalone demonstration verification

The release was tested in a fresh loopback-only Home Assistant Core 2026.12.3 instance with the fictional demo dashboard and synthetic entities. Browser requests to other origins were blocked; no personal settings, migrations, home APIs, real streams, or live appliances were used. The generated frontend bytes match the files that were loaded by the test instance.

- 16/16 view, width, and color-scheme combinations passed: Home, Security, Weather, Appliances; 390 and 1366 CSS pixels; light and dark.
- 20 browser drawer openings and dismissals passed using synthetic entities. The unit suite also covers lock confirmation and read-only behavior, and a dishwasher fixture missing optional run-history fields.
- No page JavaScript errors in the smoke assertions. Live hardware, external playback, Companion apps and publishing/installing a remote repository via HACS were not tested.
