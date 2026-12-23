/** Fictional dashboard views for a clean HA with only the heading resource. */
const sensor = "sensor.harborline_example_station_temperature";
const readOnlyAction = { action: "more-info" } as const;
const status = (name: string) => ({
  type: "tile",
  entity: sensor,
  name,
  tap_action: readOnlyAction,
});
const heading = (missingCustom: boolean) => ({
  type: "custom:harborline-header",
  title: "Fixture Heading",
  slots: {
    status: missingCustom
      ? {
          type: "custom:mushroom-entity-card",
          entity: sensor,
          name: "Mushroom status",
        }
      : status("Native status"),
    actions: {
      type: "button",
      entity: sensor,
      name: "Readings",
      tap_action: readOnlyAction,
    },
  },
  ...(missingCustom
    ? { fallbacks: { status: { card: status("Native fallback") } } }
    : {}),
});
const view = (
  title: string,
  path: string,
  cards: Record<string, unknown>[],
) => ({
  type: "sections",
  path,
  title,
  sections: [{ type: "grid", cards }],
});

export const headerProfile = {
  resource: "/local/harborline/ui/page-heading.mjs",
  verifier: "tests/ha-page-heading.ts",
  dashboard: {
    views: [
      view("North Room", "north-room", [heading(false)]),
      view("South Room", "south-room", [
        heading(true),
        {
          type: "custom:harborline-header",
          title: "Optional radar",
          slots: { status: { type: "custom:weather-radar-card" } },
          fallbacks: { status: { label: "Radar unavailable" } },
        },
        {
          type: "weather-forecast",
          name: "Fixture forecast",
          entity: "weather.harborline_example_forecast",
          forecast_type: "daily",
        },
      ]),
      {
        type: "panel",
        path: "clock-width",
        title: "Clock width",
        cards: [
          {
            type: "custom:harborline-header",
            title: "Clock fixture",
            clock: { greeting: true, eyebrow: "Fictional overview" },
            drawer: {
              id: "fictional-native-briefing",
              title: "Fictional briefing",
              trigger_label: "Daily briefing",
              trigger_style: "inline",
              icon: "mdi:white-balance-sunny",
              card: { type: "markdown", content: "Fictional details" },
            },

            status_items: [
              { entity: sensor, presentation: "value", label: "Temperature" },
            ],
            slots: { status: status("Native clock status") },
          },
        ],
      },
      {
        type: "panel",
        path: "status-alignment",
        title: "Status alignment",
        cards: [
          {
            type: "vertical-stack",
            cards: ["center", "baseline"].map((status_alignment) => ({
              type: "custom:harborline-header",
              title: "Weather",
              status_alignment,
              status_items: [
                {
                  entity: "binary_sensor.harborline_example_sample_contact",
                  presentation: "binary",
                  label: "Contact",
                  color_state: true,
                },
                {
                  entity: sensor,
                  precision: 0,
                  suffix: "temperature",
                  icon: "mdi:thermometer",
                },
              ],
              slots: {
                status: status("Native aligned status"),
                actions: {
                  type: "button",
                  entity: sensor,
                  name: "Inspect",
                  tap_action: readOnlyAction,
                },
              },
            })),
          },
        ],
      },
      view("Native only", "native-only", [
        { type: "heading", heading: "No custom heading" },
      ]),
    ],
  },
} as const;
