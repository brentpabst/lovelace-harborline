# Install, update, roll back

This kit separates the portable frontend/theme from the Home Assistant instance configuration. Adding a repo does **not** install or migrate live dashboard data automatically.

## First installation

1. Make a local backup of the existing dashboard configuration, theme YAML and Lovelace Resources list. Keep it outside Git. Build the source. Verify the file hashes in `release/build-manifest.json` after copying the release.
2. **Public HACS route:** name the GitHub repo `lovelace-harborline`, add a short description and `home-assistant`, `lovelace`, `dashboard` topics; commit the complete generated `dist/` tree, not just its entry. In HACS → Custom repositories, add the URL as **Dashboard** and install. Check that HA serves `/hacsfiles/lovelace-harborline/harborline.js` (or the actual directory HACS assigns) and companion files. Verify on a test instance before relying on HACS; this delivery is not a test of GitHub or HACS installation.
3. **Private/manual route:** copy the **contents** of `dist/` to `/config/www/harborline/<build-version>/` on your own instance. Register `/local/harborline/<build-version>/harborline.js` as **JavaScript Module**, not JS, in Settings → Dashboards → Resources. The matching asset root is `/local/harborline/<build-version>/assets`. Use a new version directory for each release; the URL for the entire dependency tree then changes together.
4. Install `themes/harborline.yaml` into your existing themes include directory (e.g. `/config/themes/harborline.yaml`). Merge it into the existing `frontend: themes:` include, commonly `!include_dir_merge_named themes`; do not overwrite other themes or duplicate the frontend key. Use **Reload themes** or restart if your root config changed.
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

If the release fails, restore the previous resource set, theme and dashboard config from your private backup, then reload and verify. For manual upgrades, keeping the old version directory lets you switch the URL back without overwriting any files. Commit source and release artifacts in Git; do not patch deployed copies or commit Home Assistant's private state.

References: [HA dashboards](https://www.home-assistant.io/dashboards/dashboards/) · [HA themes](https://www.home-assistant.io/integrations/frontend/) · [HACS custom repositories](https://www.hacs.xyz/docs/faq/custom_repositories/) · [Private repositories](https://www.hacs.xyz/docs/faq/private_repositories/).
