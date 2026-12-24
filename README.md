# Harborline

A set of reusable Lovelace dashboard controls for Home Assistant. The example covers Home, Security, Weather, and Appliances without requiring any household-specific settings. It is a dashboard project, **not** a custom integration.

## Install

1. **Cards:** In Home Assistant 2026.12.3 or later, go to **Settings → Marketplace**, add this repository by link, choose **Dashboard** (not Theme), and install a published version. On a storage-mode resources setup, Marketplace registers the module for you. The cards run with the active Home Assistant theme.
2. **Theme (optional):** Install [Harborline Theme](https://github.com/brentpabst/lovelace-harborline-theme) separately under **Theme** in Marketplace. The theme repository owns the palette and optional offline fonts. Keep the Cards entry under **Dashboard**.
3. **Dashboard:** Add the cards to a test dashboard first. Marketplace does not create a dashboard or bind entities. For the full example, custom dashboard routes, manual installation, and rollback, see [Install and roll back](docs/install.md).

[Home Assistant Marketplace packages one item type per repository](https://contributors.home-assistant.io/marketplace/reference/repository-structure/). This repository is the **Dashboard** package; the theme has its own repository.

## Card documentation

Read the [card guide](docs/wiki/Home.md) for configuration, appearance and fictional YAML examples for every public card. The [wiki maintenance guide](docs/wiki-maintenance.md) explains regenerating and publishing the same reviewed documentation to GitHub Wiki.

## Breaking card name migration

The consolidated public catalog has 17 canonical `custom:harborline-…` types. The `custom:` prefix remains required. Older element names are not runtime aliases and must be migrated before installing the new bundle.

| Previous type (without `custom:`)         | Canonical replacement (without `custom:`)                                                                         |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `harborline-page-heading`                 | `harborline-header`                                                                                               |
| `harborline-page`                         | `harborline-header`                                                                                               |
| `harborline-ui-live-heading`              | `harborline-header`                                                                                               |
| `harborline-ui-home-section-title`        | `harborline-header`                                                                                               |
| `harborline-ui-station-heading`           | `harborline-header`                                                                                               |
| `harborline-ui-security-navigation`       | `harborline-header`                                                                                               |
| `harborline-ui-home-calendar`             | `harborline-card` with accent variant and separately installed `custom:calendar-card-pro` child and agenda drawer |
| `harborline-ui-home-assist`               | `harborline-card` with pill variant and native Assist action                                                      |
| `harborline-ui-station-camera`            | `harborline-card` with native picture-entity and optional full-bleed inset                                        |
| `harborline-ui-home-desktop-climate`      | `harborline-climate`                                                                                              |
| `harborline-ui-home-security`             | `harborline-security-summary`                                                                                     |
| `harborline-ui-security-alarm-panel`      | `harborline-security-alarm`                                                                                       |
| `harborline-ui-security-entry-points`     | `harborline-security-entry`                                                                                       |
| `harborline-ui-home-weather`              | `harborline-weather`                                                                                              |
| `harborline-ui-station-local`             | `harborline-weather`                                                                                              |
| `harborline-weather-feature`              | `harborline-weather`                                                                                              |
| `harborline-weather-trend`                | `harborline-weather-details` with presentation wind or sky                                                        |
| `harborline-ui-station-forecast`          | `harborline-weather-forecast`                                                                                     |
| `harborline-ui-station-rain`              | `harborline-weather-rain`                                                                                         |
| `harborline-ui-station-history`           | `harborline-weather-history`                                                                                      |
| `harborline-ui-home-weather-alert-banner` | `harborline-weather-alerts`                                                                                       |
| `harborline-ui-home-team-scoreboard`      | `harborline-team-scoreboard`                                                                                      |
| `harborline-ui-home-team-tracker`         | `harborline-team-scoreboard`                                                                                      |
| `harborline-hockey-feature`               | `harborline-team-scoreboard` with presentation card, pill or auto                                                 |
| `harborline-appliance-cycle-card`         | `harborline-appliances`                                                                                           |

Other canonical card types retain their names. This migration is not a blind search-and-replace. For the generic card choose `variant: standard`, `accent`, or `pill`; for Assist use `tap_action: {action: assist, pipeline_id: preferred, start_listening: false}` or your explicit pipeline. Weather `show_outlook` and `show_attributes` default on; `show_rain_indicator` defaults off. Set `show_details: false` on a dedicated Weather view to avoid a redundant details action. For devices, preserve verified bindings and all safety guards.

Export original dashboards and resource settings and preserve the exact installed ZIP privately. Migrate every placement, including nested children and drawers, to a staging dashboard. Verify all four tabs at desktop and phone breakpoints with light and dark themes; never operate physical hardware to test. Apply migrated configuration and upgraded resource together only after staging passes. Do not register two overlapping bundle versions.

For offline migration of exported JSON or YAML, run from the source checkout with locked development dependencies installed:

```sh
node scripts/migrate-cards.ts ORIGINAL.yaml MIGRATED.yaml VERIFIED-BINDINGS.json
```

Output must be a new file. The optional third argument supplies verified entity roles keyed by the exact former station_device, station_entity or camera device. Supported role keys are data_available (binary sensor), battery and voltage (sensors), and camera (camera entity). The tool must reject unresolved required roles or unknown retired tags instead of inventing IDs. Keep these private mappings and output out of Git.

To roll back, restore the complete prior ZIP and original resources together with the corresponding original dashboards. Refresh the frontend and verify the previous configuration. Reverting only card tags or replacing only the entry module is insufficient.

Calendar Card Pro is optional external content required only for that composition. No Harborline card requires it. If unavailable the shell and agenda drawer retain the configured unavailable messages. A pinned v7.1.0 synthetic Chromium comparison found visual differences in date labels, wrapping, grouping hierarchy and row density; exact native parity and production installation are not claimed.

## Build

Requires Node 24 and npm. Use the version in `.node-version`. TypeScript builds the browser modules and runs the project scripts and tests; Python is not needed. The locked dependencies are development-only and do not ship with the cards.

```sh
npm ci
npm run build
npm run check
```

`npm run check` lints, type-checks, builds and tests the project. To regenerate the fictional dashboard source, run `npm run demo`.

`dist/` is generated from `src/` and is not checked into source branches. Load its one entry point, not each module individually; the entry needs the folders beside it. `release/` contains the example dashboard and file checksum manifest. The example dashboard is JSON syntax (valid YAML). Its entity IDs are intentionally fictitious, and the appliance command bindings are illustrative.

## Source formatting

Use the pinned Prettier defaults for new or edited files. Run `npm run format` for working-tree changes, or `npm run format -- path/to/file.ts` for specific files. `npm run format:check` checks the same scope without writing. Pass `--base <ref>` to include changes already committed on your branch. CI checks only the new or edited files in each push or pull request, using `eslint-plugin-prettier` for JavaScript and TypeScript. Leave unrelated files alone.

The build formats emitted browser JavaScript before recording its hashes or creating the Marketplace ZIP. Prettier never rewrites copied CSS, license notices, vendor assets, or binaries.

## Versioned card releases

`npm run package` compiles the cards and makes `release/harborline.zip`, with `harborline.js`, every nested runtime dependency, and the root license notice when present. To publish an approved version, open **Actions → Publish Harborline Marketplace release → Run workflow**, select `main`, and enter the stable version (for example, `v0.1.0`). GitHub Actions tests the ZIP before creating the tag and publishing that exact ZIP. An explicitly pushed stable tag on `main` history works too. If manual dispatch is unavailable, see the [reviewed release-request marker workflow](docs/release-requests.md). Neither `dist/` nor `release/` is committed. Installed ZIPs keep the documented resource entry path, but that entry loads an immutable, content-addressed runtime directory. Keep the complete archive together; replacing only the entry file is not an upgrade. Existing external `card-mod` imports of `assets/appliances-polish.css` retain their stable path. To exercise the ZIP before publishing, run `npm run setup:chromium` and `npm run test:package`.

This ZIP targets [native Home Assistant Marketplace 2026.12 or later](https://contributors.home-assistant.io/marketplace/guides/dashboard/#ship-it-as-a-zip-file). The standalone HACS dashboard loader does not support this ZIP-only multi-file format; use native Marketplace or the [manual install](docs/install.md).

Use the [generic Harborline Card](docs/embedded-card.md) when an existing native or custom card needs shared outer chrome without custom feature code.

See the [optional dashboard add-ons](docs/install.md#optional-dashboard-add-ons) before adding third-party controls such as weather radar. The Cards bundle and public demo do not require them.

## Source ownership

| Location                      | Contents                                                                                                       |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `src/ui/`                     | Shared chrome, card headers, drawer behavior, theme/style loading.                                             |
| `src/features/`               | Home clock and calendar, Security and Activity, Weather and Hockey, and appliance behavior.                    |
| `src/styles/`, `src/assets/`  | Editable scoped CSS, theme roles and associated static assets.                                                 |
| `dashboards/`                 | Synthetic, reusable layout/binding definitions. The fictional example demonstrates shared responsive bindings. |
| `examples/`                   | Fictitious opt-in appliance control bindings.                                                                  |
| `scripts/`, `tests/`, `docs/` | Build, fictional demo generator, tests and maintainer guidance.                                                |

See [AGENTS.md](AGENTS.md), [component and dependency map](docs/components.md), [validation checklist](docs/validation.md), and [public repository boundary](docs/privacy.md). Keep your real configuration export and appliance bindings in `.local/` and existing credentials in Home Assistant. This project is standalone. The demo is authored from scratch, not adapted from an installation. There is no instance export, backup, or household history in the source or its release history.

**Sources:** [Home Assistant custom cards](https://contributors.home-assistant.io/frontend/custom-ui/card/) · [Theme and design tokens](https://contributors.home-assistant.io/frontend/architecture/theming/) · [Sections](https://www.home-assistant.io/dashboards/sections/) · [Mushroom source](https://github.com/piitaya/lovelace-mushroom).

## License

Harborline’s original code and documentation are [MIT licensed](LICENSE). Third-party dependencies and assets retain their own license terms.
