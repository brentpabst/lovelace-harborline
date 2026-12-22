# Harborline

A set of reusable Lovelace dashboard controls for Home Assistant. The example covers Home, Security, Weather, and Appliances without requiring any household-specific settings. It is a dashboard project, **not** a custom integration.

## Install

1. **Cards:** In Home Assistant 2026.12.3 or later, go to **Settings → Marketplace**, add this repository by link, choose **Dashboard** (not Theme), and install a published version. On a storage-mode resources setup, Marketplace registers the module for you. The cards run with the active Home Assistant theme.
2. **Theme (optional):** Install [Harborline Theme](https://github.com/brentpabst/lovelace-harborline-theme) separately under **Theme** in Marketplace. The theme repository owns the palette and optional offline fonts. Keep the Cards entry under **Dashboard**.
3. **Dashboard:** Add the cards to a test dashboard first. Marketplace does not create a dashboard or bind entities. For the full example, custom dashboard routes, manual installation, and rollback, see [Install and roll back](docs/install.md).

[Home Assistant Marketplace packages one item type per repository](https://contributors.home-assistant.io/marketplace/reference/repository-structure/). This repository is the **Dashboard** package; the theme has its own repository.

## Card documentation

Read the [card guide](docs/wiki/Home.md) for configuration, appearance and fictional YAML examples for every public card. The [wiki maintenance guide](docs/wiki-maintenance.md) explains regenerating and publishing the same reviewed documentation to GitHub Wiki.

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

`npm run package` compiles the cards and makes `release/harborline.zip`, with `harborline.js`, every nested runtime dependency, and the root license notice when present. To publish an approved version, open **Actions → Publish Harborline Marketplace release → Run workflow**, select `main`, and enter the stable version (for example, `v0.1.0`). GitHub Actions tests the ZIP before creating the tag and publishing that exact ZIP. An explicitly pushed stable tag on `main` history works too. Neither `dist/` nor `release/` is committed. Installed ZIPs keep the documented resource entry path, but that entry loads an immutable, content-addressed runtime directory. Keep the complete archive together; replacing only the entry file is not an upgrade. Existing external `card-mod` imports of `assets/appliances-polish.css` retain their stable path. To exercise the ZIP before publishing, run `npm run setup:chromium` and `npm run test:package`.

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

See [AGENTS.md](AGENTS.md), [component and dependency map](docs/components.md), [validation checklist](docs/validation.md), and [public repository boundary](docs/privacy.md). Keep your real configuration export and appliance bindings in `.local/` and existing credentials in Home Assistant. This project is standalone. The demo is authored from scratch, not adapted from an installation. There is no instance export, backup, migration helper, or household history in the source or its release history.

**Sources:** [Home Assistant custom cards](https://contributors.home-assistant.io/frontend/custom-ui/card/) · [Theme and design tokens](https://contributors.home-assistant.io/frontend/architecture/theming/) · [Sections](https://www.home-assistant.io/dashboards/sections/) · [Mushroom source](https://github.com/piitaya/lovelace-mushroom).

## License

Harborline’s original code and documentation are [MIT licensed](LICENSE). Third-party dependencies and assets retain their own license terms.
