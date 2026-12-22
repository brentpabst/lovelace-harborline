# Reusable page heading

Use a native Home Assistant Heading or view header for plain labels when it fits the dashboard. For the Harborline typography and optional controls, use the existing `custom:harborline-page-heading` directly. It has no view-name, route, or navigation dependencies. It needs no clock or entity data unless you configure it.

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
- Set these optional fields in Lovelace YAML; there is no new visual nested editor. Keep critical confirmations and entity-capability checks in the chosen child's configuration. The heading does not intercept clicks, run commands, or replace native action handling.

## Optional clock, greeting and quote

```yaml
type: custom:harborline-page-heading
title: Home
clock:
  greeting: true
  sun_entity: sun.sun
  quote_entity: sensor.daily_quote
```

A configured clock uses Home Assistant’s time zone, a 12-hour time with seconds, and the same date and sunrise/sunset labels as the legacy Live Heading. It is hidden at widths of 700 px or less; the title and available quote remain visible. `greeting: true` uses the signed-in user’s first name when available, otherwise the configured title. `eyebrow` is an optional desktop label. Quote and author attributes default to `q` and `a`; override them with `quote_attribute` and `author_attribute`. Missing quotes or unavailable/past solar events are omitted.

Existing `custom:harborline-ui-live-heading` and `custom:harborline-page` with `presentation: home` keep accepting their old top-level settings. There is no automatic update of saved views. The fictional Home view uses this clock configuration. The fictional Weather and Appliances view titles use the same card with only a title. Security retains its existing Activity launcher.

## Fixture checks

Run `npm run build`, then `node tests/page-heading-browser.ts` with Playwright Chromium installed. This checks modeled native and custom children. For clock and legacy-tag parity, run `node scripts/package-card.ts` and `node tests/page-heading-clock-browser.ts`. The disposable Home Assistant job additionally follows the native dashboard tabs in desktop and phone layouts and stores fictional screenshots.
