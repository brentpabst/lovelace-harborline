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
Sensor, Gauge and Picture Entity. Other already registered custom cards can be nested, except
Harborline cards to avoid recursion. Not every third-party card honors Home
Assistant's surface variables; the wrapper won't patch a child's shadow DOM.

In the native editor, choose **Harborline Card**. Edit title/details normally
and use **Nested card configuration** for the child's YAML object; this is not
the child's own visual editor. Set critical-action confirmations in the
child's configuration as you would if it were a standalone dashboard card.

For calendar composition use an accent shell containing installed `custom:calendar-card-pro` in the preview `card` and agenda `drawer.card`. The shell and drawer preserve a local unavailable fallback if missing; no Harborline card requires the external resource.

Use the full Marketplace package or the versioned `harborline-card.zip`
standalone archive. For the standalone archive, register only its stable
`ui/embedded-card.mjs` entry and keep the extracted folders together.
