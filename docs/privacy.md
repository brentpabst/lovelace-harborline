# Public repository boundary

Harborline is reusable frontend code, separate from any Home Assistant installation.

- The demo is generated from fictional source in scripts/make_demo.py. It contains no encrypted or renamed copies of real entity mappings; all entities start with harborline_example_. It does not create entities, connect to a live service, or issue device commands by itself.
- Do not commit real dashboard exports, camera URLs, device identifiers, physical addresses, sensor inventories, alarm details, credentials, activity history, notification targets, backups, screenshots of live data, or Git history containing these. Keep real configuration in the user's own instance.
- Builds read the source tree only. Runtime sources have no fixed HA origin; same-origin HA APIs are provided by the current frontend, as with any installed card. The only hardcoded external runtime hosts permitted by the source test are Google Fonts and the optional ESPN watch/logo hosts. These are public provider endpoints, not an installation.
- Public releases use a clean history. Do not add an earlier private or intermediate source export through a merge, tag, orphaned ref, or Git bundle.
