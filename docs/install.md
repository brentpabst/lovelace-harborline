# Install, update, roll back

This kit separates the portable frontend/theme from the Home Assistant instance configuration. Adding a repo does **not** install or migrate live dashboard data automatically.

## First installation

1. Make a local backup of the existing dashboard configuration, theme YAML and Lovelace Resources list. Keep it outside Git. A Marketplace install does not require Node or a local build. For a manual install from source, run `npm ci` and `npm run build`; the local `release/build-manifest.json` lists the compiled file hashes.
2. **Marketplace route (recommended for cards):** Open **Settings → Marketplace**, add `https://github.com/brentpabst/lovelace-harborline` by link, choose **Dashboard**, and install a published version. Do not select the default branch or an unbuilt commit: generated files are available only in a published release. If it was added as **Theme**, use the Dashboard category instead and install the palette separately in step 4. In storage resource mode, verify Marketplace registered `/local/community/lovelace-harborline/harborline.js` as a JavaScript module (a version query is normal). Do not register a second copy. Marketplace installs the bundle, not the theme or example dashboard. New releases attach `harborline.zip`. Native Marketplace expands it and keeps the JavaScript, styles, and asset directories together.
3. **Private/manual route:** extract the [release’s `harborline.zip`](https://github.com/brentpabst/lovelace-harborline/releases), or copy the **contents** of a locally generated `dist/`, to `/config/www/harborline/<build-version>/` on your own instance. Keep all sibling directories next to `harborline.js`; do not install the standalone loader without them. Register `/local/harborline/<build-version>/harborline.js` as **JavaScript Module**, not JS, in Settings → Dashboards → Resources. The matching asset root is `/local/harborline/<build-version>/assets`. Use a new version directory for each release; the URL for the entire dependency tree then changes together.
4. **Optional theme, for the full Harborline look:** [Download the theme YAML](https://raw.githubusercontent.com/brentpabst/lovelace-harborline/main/themes/harborline.yaml) and save it as `harborline.yaml` in your existing themes include directory (commonly `/config/themes/`). If you already have `frontend: themes:` configured, keep it. Otherwise add `themes: !include_dir_merge_named themes` under the existing `frontend:` key; do not create a duplicate frontend key. Use **Tools → Actions → Reload themes** (`frontend.reload_themes`). If you changed the root configuration to add theme support, validate it and restart first so the include is loaded. Select **Harborline** for a view or in your profile. Cards still work without it. When upgrading the cards, update the optional YAML separately if it changed.
The separate [standalone HACS dashboard loader](https://www.hacs.xyz/docs/publish/plugin/) does not support this multi-file ZIP-only distribution. Use native **Settings → Marketplace** or the manual installation.

5. Install the outside dependencies only where used; see [component map](components.md). Add a native Sections dashboard with route `/lovelace-harborline`. For a YAML-mode dashboard, use a hyphenated dashboard key:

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

## Configure a dashboard

Use the example as a schema reference, or create a dashboard and add only the cards you want. Its harborline_example_* IDs are fictional; it does not create devices, sensors, or accounts. Missing entities may display as unavailable. Keep a private copy when binding a real instance, verify the entity domains/capabilities and fill in appliance controls only if you intend to enable them. The repo does not read or convert any instance export.

The default dashboard route is /lovelace-harborline. If you explicitly choose a different slug, use ?dashboard=YOUR-SLUG on the module resource (or &dashboard=... if a query is present) and update navigation links in your own dashboard copy. Do not commit those instance bindings.

## Cut over and rollback

Use a test instance first. At approved cutover, back up the exact existing registrations. Use only one release of Harborline at a time. Remove superseded Harborline resource entries; retain unrelated resources. Keep third-party resources and other dashboards. Reload frontend resources and refresh browsers/Companion caches. Validate all four tabs and nested interactions.

If the release fails, restore the previous resource set, theme and dashboard config from your private backup, then reload and verify. For manual upgrades, keeping the old version directory lets you switch the URL back without overwriting any files. Commit source only. Retain the previous versioned release or its private manual copy; do not check in generated files or Home Assistant’s private state.

References: [HA dashboards](https://www.home-assistant.io/dashboards/dashboards/) · [HA themes](https://www.home-assistant.io/integrations/frontend/) · [Home Assistant Marketplace](https://www.home-assistant.io/integrations/marketplace/) · [Private repositories](https://www.hacs.xyz/docs/faq/private_repositories/).
