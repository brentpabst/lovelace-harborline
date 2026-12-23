import assert from "node:assert/strict";
import {
  isObject,
  type JsonObject,
  type JsonValue,
} from "../scripts/release-model.ts";

/** Native Sections fixtures derived only from the public fictional demo.
 * Static native card columns cannot simultaneously model a full-width rail
 * and phone-only two-up placement. Exercise those two arrangements on separate
 * test views, with each logical card placed exactly once per view. */
export function compositionViews(dashboard: unknown): JsonObject[] {
  assert(isObject(dashboard), "Expected fictional dashboard");
  const cards = (path: string): JsonObject[] => {
    assert(Array.isArray(dashboard.views));
    const view = dashboard.views.find(
      (value) => isObject(value) && value.path === path,
    );
    assert(isObject(view) && Array.isArray(view.sections));
    return view.sections.flatMap((section) => {
      assert(isObject(section) && Array.isArray(section.cards));
      return section.cards.map((card) => {
        assert(isObject(card));
        return card;
      });
    });
  };
  const get = (list: JsonObject[], type: string, variant?: JsonValue) => {
    const card = list.find(
      (card) =>
        card.type === "custom:" + type &&
        (variant === undefined ||
          (card.presentation ?? card.kind ?? card.period) === variant),
    );
    assert(card, "Missing fictional composition card: " + type);
    return structuredClone(card);
  };
  const place = (card: JsonObject, columns: number | "full" = "full") => {
    const next = structuredClone(card);
    delete next.visibility;
    next.grid_options = { columns, rows: "auto" };
    return next;
  };
  const section = (span: number, ...items: JsonObject[]): JsonObject => ({
    type: "grid",
    column_span: span,
    cards: items,
  });
  const view = (
    path: string,
    title: string,
    ...sections: JsonObject[]
  ): JsonObject => ({
    path,
    title,
    type: "sections",
    max_columns: 3,
    sections,
  });
  const home = cards("home"),
    weather = cards("weather"),
    appliances = cards("appliances");
  const homeHeading = get(home, "harborline-page-heading");
  const calendar = get(home, "harborline-ui-home-calendar");
  const security = get(home, "harborline-ui-home-security");
  const current = get(home, "harborline-weather-feature", "glimpse");
  const hockey = get(home, "harborline-hockey-feature", "auto");
  const assist = get(home, "harborline-ui-home-assist");
  const climate = {
    ...get(home, "harborline-ui-home-desktop-climate"),
    zones: [
      { entity: "climate.harborline_example_studio", label: "Demo studio" },
      {
        entity: "climate.harborline_example_loft",
        label: "Demo loft with a long zone name",
      },
      {
        entity: "climate.harborline_example_unavailable",
        label: "Unavailable zone",
      },
    ],
  };
  const weatherHeading = get(weather, "harborline-page-heading");
  const local = get(weather, "harborline-weather-feature", "local");
  // Unlike the public starter example, the disposable HA fixture includes this
  // specific unavailable camera. Preserve that state to exercise the native
  // picture-entity surface without making requests to a real feed.
  const camera = {
    ...get(weather, "harborline-ui-station-camera"),
    entity: "camera.harborline_example_station_unavailable",
  };
  const hourly = get(weather, "harborline-ui-station-forecast", "hourly");
  const daily = get(weather, "harborline-ui-station-forecast", "daily");
  const wind = get(weather, "harborline-weather-trend", "wind");
  const rain = get(weather, "harborline-ui-station-rain");
  const sky = get(weather, "harborline-weather-trend", "sky");
  const history = get(weather, "harborline-ui-station-history");
  return [
    view(
      "fixture-home-rail",
      "Fixture Home rail",
      section(3, place(homeHeading)),
      section(2, place(calendar), place(climate)),
      section(1, place(current), place(security), place(hockey)),
    ),
    view(
      "fixture-home-paired",
      "Fixture Home paired",
      section(
        1,
        place(homeHeading),
        place(security, 6),
        place(current, 6),
        place(hockey, 6),
        place(assist, 6),
        place(calendar),
        place(climate),
      ),
    ),
    view(
      "fixture-weather-grid",
      "Fixture Weather",
      section(
        3,
        place(weatherHeading),
        place(local, 10),
        // This is a geometry placeholder, not an installed radar or a third-party dependency.
        place(
          { type: "markdown", content: "Fixture radar region (no live feed)" },
          13,
        ),
        place(camera, 13),
        place(hourly, 16),
        place(daily, 20),
        place(wind, 12),
        place(rain, 12),
        place(sky, 12),
        place(history),
      ),
    ),
    view(
      "fixture-appliances-grid",
      "Fixture Appliances",
      section(
        3,
        place(get(appliances, "harborline-page-heading")),
        place(get(appliances, "harborline-appliance-cycle-card", "washer"), 12),
        place(get(appliances, "harborline-appliance-cycle-card", "dryer"), 12),
        place(
          get(appliances, "harborline-appliance-cycle-card", "dishwasher"),
          12,
        ),
        place({
          type: "history-graph",
          title: "Fictional refrigeration history",
          entities: ["sensor.harborline_example_cold_storage_temperature"],
          hours_to_show: 12,
        }),
      ),
    ),
  ];
}
