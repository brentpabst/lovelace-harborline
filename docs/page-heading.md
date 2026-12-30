# Reusable page heading

Use a native Home Assistant Heading or view header for plain labels when it fits the dashboard. For the Harborline typography and optional controls, use the existing `custom:harborline-header` directly. It has no view-name, route, or navigation dependencies. It needs no clock or entity data unless you configure it.

```yaml
type: custom:harborline-header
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
- Both slots are optional and take one card config. `status` supports native `tile` or the already registered [Mushroom Entity Card](https://github.com/piitaya/lovelace-mushroom/blob/main/docs/cards/entity.md) (`custom:mushroom-entity-card`); `actions` supports native `button` or the optional Activity drawer below. Mushroom is never required or installed automatically. An unconfigured slot is omitted. If a configured card is invalid or unavailable, that slot uses its explicitly configured native fallback (the same native type allowed by the slot), or displays a quiet text message. The fallback label is plain text and optional; all other header content stays in place.
- Add the Harborline Page Heading through **Add card → By card** and edit its Title in the standard visual editor. The optional clock, inline status readings, nested cards, drawer and advanced layout each have their own visual-editor section. Choose a nested card type first to show its relevant fields and fallback. Enable **Show clock** to use Home Assistant time without an entity; turn it off without discarding configured greeting, solar or quote settings. For arbitrary child YAML or additional native options use Lovelace YAML. Keep critical confirmations and entity-capability checks in the chosen child's configuration. The heading does not intercept native child actions or run device commands.

## Optional clock, greeting and quote

```yaml
type: custom:harborline-header
title: Home
clock:
  greeting: true
  sun_entity: sun.sun
  quote_entity: sensor.daily_quote
```

A configured clock uses Home Assistant’s time zone, a 12-hour time with seconds, and date and sunrise/sunset labels. It is hidden at widths of 700 px or less; the title and available quote remain visible. `greeting: true` uses the signed-in user’s first name when available, otherwise the configured title. `eyebrow` is an optional desktop label. Quote and author attributes default to `q` and `a`; override them with `quote_attribute` and `author_attribute`. Missing quotes or unavailable/past solar events are omitted.

Migrate previous headings and settings before upgrading; see the [migration guide](../README.md#breaking-card-name-migration). The fictional Home view uses this clock configuration. Appliances uses a title-only heading; Weather uses the same heading with an optional native status Tile and explicit even Sections gutters. The status slot can target any appropriate station entity without binding the header to Weather.

## Optional Activity drawer

```yaml
type: custom:harborline-header
title: Security
slots:
  actions:
    type: custom:harborline-security-timeline
    sources:
      - entity: binary_sensor.studio_contact
        role: door
        label: Studio door
```

Use the existing Security Timeline card in this slot to show an **Activity** button. The timeline is mounted inside the same read-only drawer only when opened. Native Sections, filters, and event details work as before. An Activity request does not run a device action.

The full Harborline suite already registers the timeline. With the standalone heading, use the separate Security Activity resource only if you want this action. The heading does not load the resource itself. If the timeline is missing, the action slot shows its configured native Button fallback or a quiet unavailable message, without an Activity button.

## Fixture checks

Run `npm run build`, then `node tests/page-heading-browser.ts` with Playwright Chromium installed. This checks modeled native and custom children. For canonical clock and heading behavior, run `node scripts/package-card.ts` and `node tests/page-heading-clock-browser.ts`. The disposable Home Assistant job additionally follows the native dashboard tabs in desktop and phone layouts and stores fictional screenshots.

For real native Home Assistant validation, use `HARBORLINE_DISPOSABLE_PROFILE=header npm run test:ha:disposable` or the **Standalone heading in Home Assistant** GitHub workflow. The runner requires a local Docker engine, creates a fresh synthetic HA, and registers only the standalone heading resource. It exercises native controls and fallback text over two differently named views with no optional resources loaded. The fixture uses an unsupported radar type only to verify a scoped “Radar unavailable” label beside an independent native forecast; it does not add or claim header support for the Radar Card.

Set `sections_style: even-gutters` on the shared heading only when that native Sections view intentionally uses 16px row and column spacing. Unconfigured views retain Home Assistant defaults. The existing Security activity launcher retains its compatible spacing.

### Page heading spacing (theme-owned)

When the Harborline theme is loaded, it publishes the shared gutter, page-heading padding, and eyebrow rhythm tokens (`--harborline-card-gutter`, `--harborline-page-heading-gutter`, `--harborline-page-heading-padding-inline-start` / `-end`, `--harborline-page-heading-padding-block-start` / `-end`, `--harborline-page-heading-eyebrow-font-size`, `--harborline-page-heading-eyebrow-line-height`, `--harborline-page-heading-eyebrow-row-gap`). The standalone header consumes those inherited values with stock fallbacks (`16px` gutter, `20px` / `16px` horizontal inset, `2px` / `6px` block inset, `12px` / `1.4` / `4px` eyebrow rhythm) and does not redefine them on the card host. Desktop-only alignment reserves a blank **eyebrow reserve row** (`.page-heading-eyebrow-reserve`, `aria-hidden="true"`) so plain, slotted, and rich titles share the same title inset. On wide plain headings, short adjacent status readouts and native slots stay vertically centered on the title cap height; unusually tall nested slots top-align with the title without shifting it. Mobile keeps the prior plain (`6px`), clock (`2px 14px 8px`), and Activity (`2px` / `4px` block-start) geometry.

**Isolated preview (synthetic, no live dashboard):** after `npm run build`, register only `/local/harborline/ui/page-heading.mjs`, add a Sections view, and place multiple `custom:harborline-header` cards in one column: a plain title, a title with `sections_style: even-gutters` and optional slots (as on Weather), and a Home-style clock with and without `clock.eyebrow`. Use fictional entities only. At desktop widths the page titles should share the same frame-relative title inset with an empty eyebrow reserve row when no label is shown. Run `node tests/page-heading-browser.ts` (optionally set `HARBORLINE_VISUAL_ARTIFACTS` to capture PNG proof) or `HARBORLINE_DISPOSABLE_PROFILE=header npm run test:ha:disposable` for native Home Assistant validation.

## Optional inline status and value readouts

The heading can have a read-only inline strip without an extra dashboard card. Configure each item through the **Optional inline status readings** visual editor or use YAML. Native Tile/Mushroom status slots can still be present alongside these readouts.

```yaml
type: custom:harborline-header
title: Studio
status_items:
  - entity: binary_sensor.studio_available
    presentation: binary
    label: Station
    on_label: online
    off_label: offline
  - entity: sensor.studio_battery
    presentation: value
    icon: mdi:battery
    label: Battery
```

An unspecified presentation shows the literal HA state and its unit. The binary presentation uses a status dot and the supplied on/off labels (defaults on/off). Missing, unknown and unavailable states are marked unavailable, never presented as online or zero. Both readouts wrap on narrow screens; the heading runs no device actions.

Set `show_when: off` on a binary item to display it only while the HA state is explicitly off. Other options are `on`, `unavailable` (including unknown or absent), and `always` (default). Value items ignore this option. If no status item matches, the inline strip is hidden and reserves no space.
