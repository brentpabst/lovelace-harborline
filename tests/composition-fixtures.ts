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
          (card.variant ?? card.presentation ?? card.kind ?? card.period) ===
            variant),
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
  const homeHeading = get(home, "harborline-header");
  const calendar = get(home, "harborline-card", "accent");
  const security = get(home, "harborline-security-summary");
  const current = get(home, "harborline-weather");
  const hockey = get(home, "harborline-team-scoreboard", "auto");
  const assist = get(home, "harborline-card", "pill");
  const climate = {
    ...get(home, "harborline-climate"),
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
  const weatherHeading = get(weather, "harborline-header");
  const local = get(weather, "harborline-weather");
  // Unlike the public starter example, the disposable HA fixture includes this
  // specific unavailable camera. Preserve that state to exercise the native
  // picture-entity surface without making requests to a real feed.
  const camera = {
    ...get(weather, "harborline-card"),
    card: {
      type: "picture-entity",
      entity: "camera.harborline_example_station_unavailable",
      camera_view: "live",
      show_name: false,
      show_state: false,
    },
  };
  const hourly = get(weather, "harborline-weather-forecast", "hourly");
  const daily = get(weather, "harborline-weather-forecast", "daily");
  const wind = get(weather, "harborline-weather-details", "wind");
  const rain = get(weather, "harborline-weather-rain");
  const sky = get(weather, "harborline-weather-details", "sky");
  const history = get(weather, "harborline-weather-history");
  const genericPill = (
    wide: JsonObject,
    title: string,
    key: string,
    icon: string,
  ) =>
    place(
      {
        type: "custom:harborline-card",
        variant: "pill",
        title,
        icon,
        pill_entity: "sensor.harborline_example_" + key + "_pill",
        tap_action: {
          action: "more-info",
          entity: "sensor.harborline_example_" + key + "_pill",
        },
        wide_card: place(wide),
      },
      6,
    );
  const generic = [
    genericPill(
      { ...security, compact: false, responsive: false },
      "Security",
      "security",
      "mdi:shield-home",
    ),
    genericPill(
      { ...current, compact: false, responsive: false },
      "Weather",
      "weather",
      "mdi:weather-partly-cloudy",
    ),
    genericPill(
      { ...hockey, presentation: "card" },
      "Hockey",
      "hockey",
      "mdi:hockey-puck",
    ),
  ];
  generic[0]!.tap_action = { action: "none" };
  generic[0]!.whole_card_action = true;
  generic[0]!.drawer = {
    id: "fixture-generic-security",
    title: "Security details",
    subtitle: "Entry points",
    trigger_label: "Open security details",
    icon: "mdi:shield-home-outline",
    card: { ...security, compact: false, responsive: false },
  };
  generic[1]!.tap_action = {
    action: "navigate",
    navigation_path: "/lovelace-harborline/weather",
  };
  generic[2]!.tap_action = { action: "none" };
  generic[2]!.whole_card_action = true;
  const gameDrawer = (key: string, id: string) => ({
    id,
    title: "Game details",
    subtitle: "Hockey",
    trigger_label: "Open game details",
    icon: "mdi:hockey-sticks",
    card: {
      type: "custom:harborline-team-scoreboard",
      entity: "sensor.harborline_example_" + key,
      presentation: "details",
    },
  });
  generic[2]!.drawer = gameDrawer("hockey_game", "fixture-generic-game");
  const noGame = place(
    {
      type: "custom:harborline-card",
      variant: "pill",
      title: "Hockey",
      pill_entity: "sensor.harborline_example_hockey_no_game_pill",
      whole_card_action: true,
      drawer: gameDrawer("hockey_no_game", "fixture-generic-no-game"),
    },
    6,
  );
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
      "fixture-station-history-scroll",
      "Fixture Station History scroll",
      section(
        1,
        place({
          type: "custom:harborline-header",
          title: "Station History scroll proof",
        }),
        place({
          type: "custom:harborline-weather-history",
          entities: {
            temperature: "sensor.harborline_example_station_temperature",
            dew_point: "sensor.harborline_example_station_dew_point",
            humidity: "sensor.harborline_example_station_humidity",
            sea_level_pressure: "sensor.harborline_example_station_pressure",
            wind_speed: "sensor.harborline_example_station_wind_speed",
            wind_gust: "sensor.harborline_example_station_wind_gust",
            precipitation_rate:
              "sensor.harborline_example_station_precipitation_rate",
            precipitation_today:
              "sensor.harborline_example_station_precipitation_today",
            battery: "sensor.harborline_example_station_battery",
            illuminance: "sensor.harborline_example_station_illuminance",
          },
        }),
        place({
          type: "markdown",
          content: Array.from(
            { length: 48 },
            (_, index) => "Fixture scroll spacer line " + (index + 1) + ".",
          ).join("\n\n"),
        }),
      ),
    ),
    view(
      "fixture-home-generic",
      "Fixture generic pills",
      section(1, place(homeHeading), ...generic, place(assist, 6)),
    ),
    view(
      "fixture-home-generic-wide",
      "Fixture generic full children",
      section(1, place(homeHeading), ...generic.map((card) => place(card))),
    ),
    view(
      "fixture-home-generic-no-game",
      "Fixture generic no-game details",
      section(1, place(homeHeading), noGame),
    ),
    view(
      "fixture-appliances-grid",
      "Fixture Appliances",
      section(
        3,
        place(get(appliances, "harborline-header")),
        place(get(appliances, "harborline-appliances", "washer"), 12),
        place(get(appliances, "harborline-appliances", "dryer"), 12),
        place(get(appliances, "harborline-appliances", "dishwasher"), 12),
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
