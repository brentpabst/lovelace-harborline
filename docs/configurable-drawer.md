# Configurable drawer

Harborline Card and Header accept an optional `drawer`. No separate
Lovelace card, integration, or custom resource is required. Existing feature
drawers share the same modal controller and keep their existing controls.

```yaml
type: custom:harborline-header
title: Example
slots:
  actions:
    type: button
    name: Read details
    tap_action:
      action: navigate
      navigation_path: "#example-details"
drawer:
  id: example-details
  title: Example details
  subtitle: Optional secondary text
  card:
    type: markdown
    content: This is fictional content.
```

A link to this view ending in `#example-details` opens the same drawer. Set
`trigger_label` for a visible button if you aren't using a native action.
Set `subtitle` for optional plain-text context below the drawer title. The shared drawer uses it as the accessible description; omitting it leaves the original layout unchanged.
The visible trigger uses the shared theme control styling and, when set, the same optional MDI `icon` as the drawer heading. Set `trigger_style: inline` to opt into a transparent icon/label/chevron launcher; the original filled pill remains the default. Both have a minimum 44px hit target. Omitting the label creates no separate visible card or extra heading item. Closing before nested content finishes loading cancels that request and clears the matching URL fragment. A
Harborline Card can also set `tap_action: { action: navigate, navigation_path:
"#example-details" }` to make its normal header trigger open the drawer. Set `whole_card_action: true` to activate the configured drawer from noninteractive outer surface; nested controls keep their own interactions. An external child such as Calendar Card Pro needs its separately installed resource.

IDs must start with a lowercase letter and contain at most 64 lowercase
letters, digits, underscores, or hyphens. Give each visible drawer a distinct
ID. Keep an existing ID unchanged when editing its contents so links and notifications continue to work. If two visible owners share an ID, the first registered active owner wins.
The native dialog supports Escape, an accessible close control, contained
scrolling, and focus restoration on the same view. The shared drawer uses inset content and mobile viewport safe areas, so the header, focus ring, scroll region and last body row stay clear of device cutouts and system controls. Closing clears the
matching URL fragment. Changing views or disconnecting cleans up the modal.

Use the ordinary child card schema in `drawer.card`. Supported native leaf
types are Tile, Button, Markdown, Entities, Entity, History Graph, Statistic,
Sensor, Gauge and Picture Entity. Already installed custom cards and independently registered Harborline leaf
cards may be used. The generic Harborline Card and Header wrappers are still
rejected as children, to avoid recursive composition. Configure feature
children in their full presentation (for example, a generic Security pill can
show Harborline Security Summary with `compact: false`, using the same bindings
and safeguards as the full card). For a generic sports pill, use the existing
scoreboard's **embedded game details** presentation instead of a nested
scoreboard card with its own disclosure:

```yaml
drawer:
  id: game-details
  title: Game details
  subtitle: Hockey
  icon: mdi:hockey-sticks
  trigger_label: Open game details
  card:
    type: custom:harborline-team-scoreboard
    entity: sensor.harborline_example_scoreboard
    presentation: details
```

The first drawer shows the full matchup, any live/final score and shots, and
available schedule, venue and safe watch/game links. No second tap is required.
If a configured card cannot load,
the drawer stays available and shows `unavailable_text` or its default notice.
Actions inside the child retain their own native behavior and confirmation
rules. The optional fields appear in the native editor; its nested-card
field edits the YAML object, not the child's own visual form.

## Shared runtime and regression coverage

- Calendar, Weather, Hockey and the Security summary use the common Lovelace
  card drawer. Security alarm dialogs and confirmations retain their existing
  dialog presentation and guards; they are not URL-addressable. Current Weather can optionally open its existing alert drawer from a URL fragment using `alerts_drawer_id` (for example `weather-alerts`). The fragment opens only when a real active alert is available.
- Appliance details, the Activity launcher, and Activity event details call
  the same controller with their existing focus, rendering, and backdrop
  rules. Native Home Assistant more-info windows remain native.
- The packaged heading exercise verifies direct entry, actions, Escape, focus,
  duplicate ownership, and an unavailable child. The native isolated profiles
  exercise both public hosts with stock and Harborline themes; the full
  Marketplace gallery continues to exercise all pre-existing feature drawers.
