# Reusable page heading

Use a native Home Assistant Heading or view header for plain labels when it fits the dashboard. For the Harborline typography and optional controls, use the existing `custom:harborline-page-heading` directly. It has no view-name, route, clock, zone, or navigation dependencies.

```yaml
type: custom:harborline-page-heading
title: Studio
subtitle: Equipment and conditions
slots:
  status:
    type: tile
    entity: sensor.studio_temperature
    tap_action:
      action: more-info
  actions:
    type: button
    entity: sensor.studio_temperature
    name: Readings
    tap_action:
      action: more-info
fallbacks:
  status:
    label: Studio readings unavailable
    card:
      type: tile
      entity: sensor.studio_temperature
      tap_action:
        action: more-info
```

- Only `title` is needed. Without a nonblank title it shows **Dashboard**. Controls wrap below the title on narrow screens. The native Home Assistant dashboard navigation is not changed.
- Both slots are optional and take one card config. `status` supports native `tile` or the already registered [Mushroom Entity Card](https://github.com/piitaya/lovelace-mushroom/blob/main/docs/cards/entity.md) (`custom:mushroom-entity-card`); `actions` supports native `button`. Mushroom is never required or installed automatically. An unconfigured slot is omitted. If a configured card is invalid or unavailable, that slot uses its explicitly configured native fallback (the same native type allowed by the slot), or displays a quiet text message. The fallback label is plain text and optional; all other header content stays in place.
- Add the Harborline Page Heading through **Add card → By card** (search for **Harborline Page Heading**) or with the YAML above. Edit its Title in the standard visual editor. Use Lovelace YAML for the subtitle, nested cards and fallbacks; this form does not edit the children. Keep critical confirmations and entity-capability checks in the chosen child's configuration. The heading does not intercept clicks, run commands, or replace native action handling.
- The existing `custom:harborline-page` variant mapping is retained as a compatibility path. This change does not migrate existing views. Use the dedicated clock/greeting and Security Activity controls for those features until their old wrappers have been migrated and validated in the disposable dashboard.

## Fixture checks

Run `npm run build`, then `node tests/page-heading-browser.ts` with the Playwright Chromium browser installed. This tests the standalone component with modeled native and custom children, not a live Home Assistant instance.

For real native Home Assistant validation, use `HARBORLINE_DISPOSABLE_PROFILE=header npm run test:ha:disposable` or the **Standalone heading in Home Assistant** GitHub workflow. The runner requires a local Docker engine, creates a fresh synthetic HA, and registers only the standalone heading resource. It exercises native controls and fallback text over two differently named views with no optional resources loaded. The fixture uses an unsupported radar type only to verify a scoped “Radar unavailable” label beside an independent native forecast; it does not add or claim header support for the Radar Card.
