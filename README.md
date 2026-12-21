# Harborline

A light/dark Lovelace theme and a set of reusable dashboard controls for Home Assistant. The example covers Home, Security, Weather, and Appliances without requiring any household-specific settings. It is a dashboard project, **not** a custom integration.

## Start here

- Suggested GitHub repository: **`lovelace-harborline`**. HACS uses the **Dashboard** category (called plugin in its backend), and the matching entry is **`dist/harborline.js`**.
- **Private repo:** HACS cannot install private GitHub repositories. Keep the repo private if preferred and use the manual installation in [Install and roll back](docs/install.md). Do not work around this with a token or public live configuration.
- **Public repo:** Use only the sanitized repository files. Build and commit the generated `dist/` tree and add the repo manually as a HACS custom Dashboard repository after creating it. HACS downloads the frontend, not your theme YAML, dashboard, automations, or private entity bindings. See [HACS dashboard publishing rules](https://www.hacs.xyz/docs/publish/plugin/).
- Reference fixture: Home Assistant Core 2026.12.3 and frontend 20261125.7. Your installed versions and Companion app still merit a local verification.

## Build

Requires Python 3.11+ and Node 20+ (for syntax checks and tests). No npm dependencies are installed by this project.

```sh
npm run build
npm test
```

`dist/` is generated from `src/`. Load its one entry point, not each module individually; the entry needs the folders beside it. `release/` contains the example dashboard, theme and file checksum manifest. The example dashboard is JSON syntax (valid YAML). Its entity IDs are intentionally fictitious, and the appliance command bindings are illustrative.

## Source ownership

| Location | Contents |
|---|---|
| `src/ui/` | Shared chrome, card headers, drawer behavior, theme/style loading. |
| `src/features/` | Home clock and calendar, Security and Activity, Weather and Hockey, and appliance behavior. |
| `src/styles/`, `src/assets/` | Editable scoped CSS, theme roles and associated static assets. |
| `themes/` | Home Assistant Harborline theme YAML. |
| `dashboards/` | Synthetic, reusable layout/binding definitions. The fictional example demonstrates shared responsive bindings. |
| `examples/` | Fictitious opt-in appliance control bindings. |
| `scripts/`, `tests/`, `docs/` | Build, fictional demo generator, tests and maintainer guidance. |

See [AGENTS.md](AGENTS.md), [component and dependency map](docs/components.md), [validation checklist](docs/validation.md), and [public repository boundary](docs/privacy.md). Keep your real configuration export and appliance bindings in `.local/` and existing credentials in Home Assistant. This project is standalone. The demo is authored from scratch, not adapted from an installation. There is no instance export, backup, migration helper, or household history in the source or its release history. If publishing publicly, choose the project license intentionally before distribution.

**Sources:** [Home Assistant custom cards](https://contributors.home-assistant.io/frontend/custom-ui/card/) · [Theme and design tokens](https://contributors.home-assistant.io/frontend/architecture/theming/) · [Sections](https://www.home-assistant.io/dashboards/sections/) · [Mushroom source](https://github.com/piitaya/lovelace-mushroom).
