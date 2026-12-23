# Install, update, roll back

This kit separates the portable frontend/theme from the Home Assistant instance configuration. Adding a repo does **not** install or migrate live dashboard data automatically.

## First installation

1. Make a local backup of the existing dashboard configuration, theme YAML and Lovelace Resources list. Keep it outside Git. A Marketplace install does not require Node or a local build. For a manual install from source, run `npm ci` and `npm run build`; the local `release/build-manifest.json` lists the compiled file hashes.
2. **Marketplace route (recommended for cards):** Open **Settings → Marketplace**, add `https://github.com/brentpabst/lovelace-harborline` by link, choose **Dashboard**, and install a published version. Do not select the default branch or an unbuilt commit: generated files are available only in a published release. If it was added as **Theme**, use the Dashboard category instead and install the palette separately in step 4. In storage resource mode, verify Marketplace registered `/local/community/lovelace-harborline/harborline.js` as a JavaScript module (a version query is normal). Do not register a second copy. Marketplace installs the bundle, not the theme or example dashboard. New releases attach `harborline.zip`. Native Marketplace expands it and keeps the JavaScript, styles, and asset directories together.
3. **Private/manual route:** extract the [release’s `harborline.zip`](https://github.com/brentpabst/lovelace-harborline/releases), or copy the **contents** of a locally generated `dist/`, to `/config/www/harborline/<build-version>/` on your own instance. Keep all sibling directories next to `harborline.js`; do not install the standalone loader without them. Register `/local/harborline/<build-version>/harborline.js` as **JavaScript Module**, not JS, in Settings → Dashboards → Resources. The matching asset root is `/local/harborline/<build-version>/assets`. Use a new version directory for each release; the URL for the entire dependency tree then changes together.
4. **Optional theme:** Follow [Harborline Theme’s install instructions](https://github.com/brentpabst/lovelace-harborline-theme#install-from-home-assistant-marketplace). Existing card installs need no change. If you previously copied the theme YAML from this repository, keep that copy as a backup when replacing it, and don’t load both definitions. The cards work under any HA theme; the separate [local font loader](https://github.com/brentpabst/lovelace-harborline-theme#optional-offline-fonts) supplies the optional fonts without an internet connection.
   The separate [standalone HACS dashboard loader](https://www.hacs.xyz/docs/publish/plugin/) does not support this multi-file ZIP-only distribution. Use native **Settings → Marketplace** or the manual installation.

5. Add a native Sections dashboard with route `/lovelace-harborline`. For a YAML-mode dashboard, use a hyphenated dashboard key:

```yaml
lovelace:
  dashboards:
    lovelace-harborline:
      mode: yaml
      filename: dashboards/harborline.yaml
      title: Harborline
      show_in_sidebar: true
```

Merge into the existing `lovelace:` block. Dashboard YAML mode is independent of resource mode. Do not switch the global resource mode just for this project: choose the storage UI or your existing YAML resource list. In YAML resource mode you must add the module URL yourself. If using the raw UI editor instead, use a private copy of the sample configuration or author your own. Do not edit `.storage/` directly.

## Optional dashboard add-ons

Neither the Cards bundle nor the included demo needs additional HACS dashboard resources. If you add any of the following to a dashboard you assemble yourself, install only those resources separately through Marketplace or HACS, where available. The [dependency catalog](../dependencies.json) also records their configuration identifiers and fallbacks.

- [weather-radar-card](https://github.com/Makin-Things/weather-radar-card): `custom:weather-radar-card`. Optional standalone Weather radar. It is not an accepted header slot card. Omit the radar card if unavailable; the forecast is independent.
- [mini-graph-card](https://github.com/kalkih/mini-graph-card): `custom:mini-graph-card`. Optional trend graphs, including inside [Harborline Card](embedded-card.md). Use native History Graph or omit the graphs.
- [stack-in-card](https://github.com/custom-cards/stack-in-card): `custom:stack-in-card`. Optional compact climate layout. Use native Sections and Tile cards.
- [card-mod](https://github.com/thomasloven/lovelace-card-mod): `card_mod`. Optional dashboard styling overrides. Remove the overrides; native and Harborline cards retain their own styles.
- [Calendar Card Pro](https://github.com/alexpfau/calendar-card-pro): optional external preview and agenda content in the generic accent card; install only for that composition. The shell and drawer show their unavailable fallback if absent.
- [Mushroom](https://github.com/piitaya/lovelace-mushroom): `custom:mushroom-entity-card` is optional only if selected in the compatible Harborline header `status` slot. The [header’s explicit allowlist](https://github.com/brentpabst/lovelace-harborline/blob/60c555ca3c74bdcbd444db02e7d84ea1ba3e57c53d9b8fbe1e4b18f603f45934/src/ui/page-heading.mts) does not accept other Mushroom cards or the Weather Radar Card. If the allowed Mushroom card isn't installed, the header can display a configured native Tile fallback or an unavailable label. [Disposable HA validation](https://github.com/brentpabst/lovelace-harborline/actions/runs/50908036741) exercised the missing-Mushroom fallback and independently rendered a native forecast. The fixture's scoped “Radar unavailable” label verifies rejection of an unsupported header child, not Radar compatibility.

The [supported `hacs.json` fields](https://contributors.home-assistant.io/marketplace/reference/hacs-json/) do not include automatic dashboard dependency installation. The catalog is informational; it is not an installer. An optional custom card you select for a slot must already be installed in your own Home Assistant instance.

## Configure a dashboard

Use the example as a schema reference, or create a dashboard and add only the cards you want. Its harborline_example_* IDs are fictional; it does not create devices, sensors, or accounts. Missing entities may display as unavailable. Keep a private copy when binding a real instance, verify the entity domains/capabilities and fill in appliance controls only if you intend to enable them. The repo does not read or convert any instance export.

The default dashboard route is /lovelace-harborline. If you explicitly choose a different slug, use ?dashboard=YOUR-SLUG on the module resource (or &dashboard=... if a query is present) and update navigation links in your own dashboard copy. Do not commit those instance bindings.

## Cut over and rollback

Use a test instance first. At approved cutover, back up the exact existing registrations. Use only one release of Harborline at a time. Remove superseded Harborline resource entries; retain unrelated resources. Keep third-party resources and other dashboards. Reload frontend resources and refresh browsers/Companion caches. Validate all four tabs and nested interactions.

If the release fails, restore the previous resource set, theme and dashboard config from your private backup, then reload and verify. For manual upgrades, keeping the old version directory lets you switch the URL back without overwriting any files. Commit source only. Retain the previous versioned release or its private manual copy; do not check in generated files or Home Assistant’s private state.

References: [HA dashboards](https://www.home-assistant.io/dashboards/dashboards/) · [HA themes](https://www.home-assistant.io/integrations/frontend/) · [Home Assistant Marketplace](https://www.home-assistant.io/integrations/marketplace/) · [Private repositories](https://www.hacs.xyz/docs/faq/private_repositories/).
