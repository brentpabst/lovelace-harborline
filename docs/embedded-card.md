# Harborline Card

`custom:harborline-card` supports standard, accent and pill variants for one optional
Lovelace card. Use native Sections with a normal tile or graph when no outer
title or explanatory text is needed. Choose `variant: standard` (default), `accent`, or `pill`. The optional shell action runs from the header or configured noninteractive outer surface, never inside child content. Set `whole_card_action: true` when the configured drawer should open from the outer surface. The child owns its gestures, controls, confirmations, and data.

```yaml
type: custom:harborline-card
title: Refrigerator temperatures
details: Last 24 hours
icon: mdi:thermometer
details_entity: sensor.example_refrigerator_temperature
content_inset: full-bleed
unavailable_text: Trend chart unavailable
card:
  type: custom:mini-graph-card
  entities:
    - sensor.example_refrigerator_temperature
    - sensor.example_freezer_temperature
  hours_to_show: 24
  height: 50
  font_size: 95
  line_width: 2
  points_per_hour: 6
  decimals: 1
  group: false
  align_state: left
  show:
    name: false
    icon: false
    state: true
    legend: false
    points: false
    fill: fade
    labels: false
    labels_secondary: false
grid_options:
  columns: 12
```

Install [Mini Graph Card](https://github.com/kalkih/mini-graph-card) separately
if you use that example. Nothing is installed automatically. A missing or
invalid configured card shows the fallback message without losing the header.
The optional `details_entity` adds a corner button that opens that entity's
native Home Assistant details; it does not execute services. To configure an action explicitly, use `tap_action: { action: more-info, entity: sensor.example_temperature }` or `tap_action: { action: navigate, navigation_path: /dashboard/view#details }`. Native Assist is supported via `tap_action: {action: assist, pipeline_id: preferred, start_listening: false}`. External URLs, service calls, and toggles are not shell actions. Set `show_chevron: false` to keep the keyboard-operable action on the title instead of the corner arrow. The header keeps
its padding when `content_inset: full-bleed` extends the child to the shell
edges without an extra gap. The default `padded` retains consistent padding all around. Mini Graph Card’s own `group: false` keeps the reading inset while the chart reaches the shell edges; the wrapper suppresses the inner border, background and shadow through native theme variables.

Omit `card` for a heading/details-only shell. For native history, use
`type: history-graph` and retain your `entities` list. Supported native child
types are Tile, Button, Markdown, Entities, Entity, History Graph, Statistic,
Sensor, Gauge, Picture Entity, Vertical Stack, Horizontal Stack, Grid and Conditional. Other already registered custom cards can be nested, except
Harborline cards to avoid recursion. Not every third-party card honors Home
Assistant's surface variables; the wrapper will not restyle them. Native controls have an explicit, scoped opt-in described below.

In the native editor, choose **Harborline Card**. Edit title/details normally
and choose **Card action** to reveal only the necessary inputs for that action.
A static card needs no entity. Open **Optional embedded content** for the child's
configuration object (not the child's own visual editor), or **Optional wide
presentation** for a wide child of a pill. Use **Advanced interaction options**
for disclosure behavior and the legacy details entity. Explicit actions override
whole-card drawer activation. Set critical-action confirmations in the
child's configuration as you would if it were a standalone dashboard card.

For calendar composition use an accent shell containing installed `custom:calendar-card-pro` in the preview `card` and agenda `drawer.card`. The shell and drawer preserve a local unavailable fallback if missing; no Harborline card requires the external resource.

Use the full Marketplace package or the versioned `harborline-card.zip`
standalone archive. For the standalone archive, register only its stable
`ui/embedded-card.mjs` entry and keep the extracted folders together.

## Native control appearance

Set `native_controls: true` on a standard shell to use theme-owned native tile,
selector and divider styles within its nested card. The setting is off by
default. It applies to native controls within supported native containers and
layout-card wrappers, not arbitrary installed cards. Home Assistant still
owns the native controls, actions, confirmation and conditional logic.

For particular native tiles, optional `harborline_presentation` supports:

- `read-only`: visibly de-emphasized, for a display-only tile without features.
- `features-only`: compact select-options feature, with redundant tile identity hidden.
- `inline`: inline target-temperature feature without the inner tile surface.

These presentations require explicit `tap_action: { action: none }` and
`icon_tap_action: { action: none }` with no additional active gesture actions.
If the configuration does not meet the corresponding requirements, the native
tile retains its full, tinted presentation. No service-call or action is added
or changed. Use native conditional cards to switch between an actionable tile
and a display-only one.

```yaml
type: custom:harborline-card
title: Controls
native_controls: true
card:
  type: tile
  entity: input_select.example_mode
  tap_action: { action: none }
  icon_tap_action: { action: none }
  harborline_presentation: features-only
  features:
    - type: select-options
      style: buttons
```

For a static informational or alert card, set `tone: info`, `success`,
`warning` or `danger` on a standard or pill shell. The default is `neutral`.
Tone affects presentation only; it does not imply alert routing or change
actions.

## Generic template-driven responsive pills

A pill can read an ordinary Home Assistant template sensor or helper using
`pill_entity`. Its state becomes the supporting text. Optional attributes
`title`, `icon`, `compact_subtitle`, `tone` (neutral, success, warning, danger), `badge`, and
`logos` (up to two objects with HTTPS/local `url` and an `alt` string)
provide generic presentation. Supply a short optional `compact_subtitle` from the native template when the full state will not fit; the full state remains in the accessible label and tooltip. Two logos follow title order for paired labels separated by a spaced `vs`, `@`, `·`, `/`, `–`, or `—`; optional `label` on each logo declares its corresponding exact label, supports arbitrary separators and determines order irrespective of input logo order. Conflicting explicit labels are not rendered as detached logos. Matching pairs retain the standard leading-icon spacing and a visible gap between each image and its label. On very narrow cards, intact logo/label pairs can wrap rather than clip. Use a compact subtitle for the paired title; full state remains accessible. Failed images leave the matching text visible. When the entity is missing or unavailable the
pill shows Unavailable. Templates run in Home Assistant, never in the browser.
Use a configured title and icon as the static fallback.

```yaml
type: custom:harborline-card
variant: pill
title: Security
icon: mdi:shield-home
pill_entity: sensor.example_security_summary
tap_action:
  action: navigate
  navigation_path: /dashboard/security
wide_card:
  type: custom:harborline-security-summary
  alarm: alarm_control_panel.example_panel
  compact: false
  responsive: false
grid_options:
  columns: 6
  rows: auto
```

`wide_card` is optional and mounts a full child only above the allocated
compact width (default 280 px), without an extra shell or duplicate placement.
Native leaf cards and installed custom children are supported, including separately registered Harborline leaf cards. Explicitly configure the wide child in its full presentation (for example Security and Weather use compact: false; Team Scoreboard uses presentation: card). Nested generic wrappers and headers remain rejected to avoid recursive composition. An unavailable wide child falls
back to the generic pill. During cold navigation, a neutral loading placeholder
replaces the compact presentation while the wide child registers. If a child
or platform helper is unavailable, the fallback remains bounded. The accent
surface likewise waits for its shared styles to avoid flashing unstyled
content; a stylesheet failure uses readable neutral chrome instead. No extra
card resource is installed by the wrapper.
Use one logical placement per dataset, with native template/helper entities
providing computed status. Existing feature-specific compact and auto configs
remain supported for backwards compatibility; migrate explicitly to the
generic contract rather than removing those configurations without review.

Use the existing generic drawer with a native Markdown card for a one-tap game detail view, including templated score, shots on goal and schedule. Set whole_card_action: true, omit tap_action, and configure drawer.id, drawer.title and drawer.card. The native Markdown card can render Home Assistant templates on the server.

## Optional water conditions

A standard or accent shell can add a read-only temperature hero above its existing
optional child. Select **Optional water conditions** in the visual editor and choose
a temperature sensor, no new card or device-specific code is required.

```yaml
type: custom:harborline-card
title: Water Conditions
water_conditions:
  temperature_entity: sensor.harborline_example_water_temperature
```

The entity's state is the current water temperature, with its actual
`unit_of_measurement` attribute. The hero formats one decimal using the user's
language and retains the provided unit. Its artwork uses a cool, moderate or warm
tint at physical boundaries of 60°F and 90°F (equivalent Celsius or Kelvin
thresholds); unknown units use a neutral tint. A template sensor can additionally
expose these attributes:

- `circulating`: boolean or on/off. Explicit off displays stationary water and
  hides the potentially stale temperature. When configured but unknown, the
  hero reports unavailable and hides the reading and artwork. If omitted from
  an ordinary temperature sensor, a valid reading displays without heat wisps.
- `heating`: boolean or on/off. Heat wisps appear only while both circulation
  and heating are confirmed active.
- `status`: optional human-readable status; `estimate`: optional human-readable
  heating estimate shown only when confirmed heating and circulation are active.
  Supplied strings are displayed as authored by Home Assistant; the card does not
  infer equipment modes or calculate an estimate.

The advanced editor fields `circulating_entity`, `heating_entity`,
`status_entity`, and `estimate_entity` optionally override the corresponding
attributes. Heater entities may supply on/off or a climate entity's live
`hvac_action: heating` (not its selected mode). Unavailable/missing override
sources never fall back to stale attributes. Reduced-motion preferences stop
the artwork animations. Equipment controls, if needed, remain native child
cards and own their actions and safeguards.

## Responsive media without card-mod

Keep a single native camera or optional installed Weather Radar Card inside the
existing full-bleed shell. Configure its usual desktop dimensions, then use
`compact_media` for a native dimension override at the mobile viewport boundary
(default 700 pixels, optionally 320–1600). This is independent of allocated card
width and does not recreate the child during regular Home Assistant updates.
The editor exposes only the applicable media option. The override is limited to
the main `card` slot's native `picture-entity.aspect_ratio` or
`custom:weather-radar-card.height`, not arbitrary CSS, other card properties,
or drawer and wide-card slots.

```yaml
type: custom:harborline-card
title: Station Camera
content_inset: full-bleed
card:
  type: picture-entity
  entity: camera.example_station
  camera_view: live
  show_name: false
  show_state: false
  aspect_ratio: "1.1:1"
  fit_mode: cover
compact_media:
  aspect_ratio: "4:3"
```

For an installed Weather Radar Card, use the same full-bleed shell without a
title, the optional external child's native `height: 224px`, and
`compact_media: {height: 264px}`. Keep the child's own map configuration.
Weather Radar Card v4 does not accept dynamic CSS functions as height;
the wrapper switches the supported configuration only at the breakpoint.

For native entity lists, put the title on the Harborline shell and retain the
native entities card without a title:

```yaml
type: custom:harborline-card
title: Refrigeration
content_inset: full-bleed
card:
  type: entities
  show_header_toggle: false
  entities:
    - entity: sensor.example_refrigerator_temperature
      name: Refrigerator Temperature
```

This keeps native labels, values, actions and keyboard/touch controls without
importing the legacy appliances polish stylesheet. Do not set a global Masonry
margin token solely for third-party grid layouts. Layout-card's grid layout
accepts margin, padding and grid-gap but does not currently implement the
column layout's `card_margin` option; its child margin consumes the shared
`--masonry-view-card-margin` token. If exact grid gutters require zero nested
margins, an existing scoped layout-card host override of that token can remain
until upstream supplies a grid-local native option. It is not required for
native layouts or other cards.
