import assert from "node:assert/strict";
import { test } from "node:test";
import { calendarChild } from "../scripts/calendar-child.ts";
import { migrateCards } from "../scripts/migrate-cards.ts";

type Config = Record<string, unknown>;
const old = (tag: string, config: Config = {}) => ({
  type: "custom:harborline-" + tag,
  ...config,
});
test("all 28 mapped card types and wrapper presentations migrate without mutating input", () => {
  const rows: [Config, string][] = [
    [old("card"), "card"],
    [old("page-heading"), "header"],
    [
      old("ui-home-calendar", { entity: "calendar.harborline_example_events" }),
      "card",
    ],
    [old("ui-home-assist", { pipeline_id: "fictional" }), "card"],
    [old("ui-home-desktop-climate"), "climate"],
    [old("ui-home-security"), "security-summary"],
    [old("ui-security-alarm-panel"), "security-alarm"],
    [old("ui-security-entry-points"), "security-entry"],
    [old("security-timeline"), "security-timeline"],
    [old("security-cameras"), "security-cameras"],
    [old("ui-home-weather"), "weather"],
    [old("ui-station-local"), "weather"],
    [old("weather-trend", { presentation: "wind" }), "weather-details"],
    [old("ui-station-forecast"), "weather-forecast"],
    [old("ui-station-rain"), "weather-rain"],
    [old("ui-station-history"), "weather-history"],
    [
      old("ui-station-camera", { entity: "camera.harborline_example_camera" }),
      "card",
    ],
    [old("ui-home-weather-alert-banner"), "weather-alerts"],
    [old("ui-home-team-tracker"), "team-scoreboard"],
    [old("ui-home-team-scoreboard"), "team-scoreboard"],
    [old("appliance-cycle-card", { kind: "washer" }), "appliances"],
    [old("ui-live-heading", { greeting: false }), "header"],
    [
      old("ui-home-section-title", { title: "Section", subtitle: "Subtitle" }),
      "header",
    ],
    [
      old("ui-station-heading", {
        entities: { battery: "sensor.harborline_example_battery" },
      }),
      "header",
    ],
    [
      old("ui-security-navigation", { activity: old("security-timeline") }),
      "header",
    ],
    ...["home", "security", "weather", "appliances", "section"].map(
      (presentation) =>
        [old("page", { presentation, subtitle: "Example" }), "header"] as [
          Config,
          string,
        ],
    ),
    ...["glimpse", "local"].map(
      (presentation) =>
        [old("weather-feature", { presentation }), "weather"] as [
          Config,
          string,
        ],
    ),
    ...["pill", "card", "auto"].map(
      (presentation) =>
        [old("hockey-feature", { presentation }), "team-scoreboard"] as [
          Config,
          string,
        ],
    ),
  ];
  assert.equal(new Set(rows.map(([config]) => config.type)).size, 28);
  const config = {
    data: {
      config: {
        views: [
          {
            cards: rows.map(([card]) => ({
              ...card,
              grid_options: { columns: 6 },
              visibility: [
                { condition: "screen", media_query: "(max-width: 500px)" },
              ],
            })),
          },
        ],
      },
    },
  };
  const snapshot = structuredClone(config);
  const migrated = migrateCards(config) as typeof config;
  assert.deepEqual(config, snapshot);
  assert.deepEqual(
    migrated.data.config.views[0].cards.map((card) => (card as Config).type),
    rows.map(([, tag]) => "custom:harborline-" + tag),
  );
  for (const card of migrated.data.config.views[0].cards) {
    assert.deepEqual(card.grid_options, { columns: 6 });
    assert.equal(card.visibility.length, 1);
  }
  assert.deepEqual(
    migrateCards(migrated),
    migrated,
    "The offline migration is idempotent",
  );
});
test("migrate nested drawer cards, child stack and heading slot without changing unrelated native actions", () => {
  const input = old("card", {
    drawer: {
      id: "fixture",
      card: {
        type: "vertical-stack",
        cards: [
          old("ui-home-team-tracker", {
            entity: "sensor.harborline_example_team",
          }),
          {
            type: "tile",
            entity: "switch.harborline_example_switch",
            tap_action: { action: "toggle" },
          },
        ],
      },
    },
    card: old("ui-live-heading", {
      title: "Home",
      sun_entity: "sun.harborline_example_sun",
      greeting: false,
    }),
  });
  const result = migrateCards(input) as Config;
  assert.deepEqual(
    result.card,
    old("header", {
      title: "Home",
      clock: { greeting: false, sun_entity: "sun.harborline_example_sun" },
    }),
  );
  assert.deepEqual(result.drawer, {
    id: "fixture",
    card: {
      type: "vertical-stack",
      cards: [
        old("team-scoreboard", {
          entity: "sensor.harborline_example_team",
          presentation: "pill",
        }),
        {
          type: "tile",
          entity: "switch.harborline_example_switch",
          tap_action: { action: "toggle" },
        },
      ],
    },
  });
});
test("composition migration preserves voice pipeline, camera role, calendar drawer and independent weather flags", () => {
  const result = migrateCards(
    [
      old("ui-home-assist", {
        title: "Assistant",
        pipeline_id: "example",
        start_listening: true,
      }),
      old("ui-station-camera", { device: "example_camera" }),
      old("ui-station-heading", {
        station_device: "example_station",
        show_voltage: true,
      }),
      old("ui-home-calendar", {
        entity: "calendar.harborline_example_events",
        days_to_show: 7,
        preview_days: 2,
        whole_card_action: true,
        show_time: false,
      }),
      old("weather-feature", {
        presentation: "local",
        show_outlook: false,
        show_attributes: false,
      }),
    ],
    {
      example_camera: { camera: "camera.harborline_example_camera" },
      example_station: {
        battery: "sensor.harborline_example_battery",
        voltage: "sensor.harborline_example_voltage",
        data_available: "binary_sensor.harborline_example_online",
      },
    },
  ) as Config[];
  assert.deepEqual(result[0].tap_action, {
    action: "assist",
    pipeline_id: "example",
    start_listening: true,
  });
  assert.deepEqual(result[1].card, {
    type: "picture-entity",
    entity: "camera.harborline_example_camera",
    camera_view: "live",
    show_name: false,
    show_state: false,
  });
  assert.equal((result[2].status_items as unknown[]).length, 3);
  assert.equal(result[3].whole_card_action, true);
  assert.deepEqual(
    result[3].card,
    calendarChild({
      entity: "calendar.harborline_example_events",
      days_to_show: 7,
      preview_days: 2,
      show_time: false,
    }),
  );
  assert.equal((result[3].drawer as Config).title, "Family calendar");
  assert.equal((result[3].drawer as Config).subtitle, "Next 7 days");
  assert.equal((result[3].drawer as Config).icon, "mdi:calendar-outline");
  assert.deepEqual(
    result[4],
    old("weather", {
      show_outlook: false,
      show_attributes: false,
      show_details: false,
    }),
  );
  assert.deepEqual(
    migrateCards(old("ui-station-local", { show_rain_indicator: true })),
    old("weather", { show_rain_indicator: true, show_details: false }),
  );
  assert.deepEqual(
    migrateCards(
      old("ui-station-local", { details_path: "/fictional/weather" }),
    ),
    old("weather", { details_path: "/fictional/weather" }),
  );
  assert.deepEqual(
    migrateCards(old("ui-station-local", { show_details: true })),
    old("weather", { show_details: true }),
  );
});
test("unknown retired types, unsupported wrapper modes and unresolved native roles fail closed", () => {
  assert.throws(
    () => migrateCards(old("ui-station-camera", { device: "unknown" })),
    /verified native camera entity/,
  );
  assert.throws(
    () =>
      migrateCards(
        old("ui-station-heading", {
          station_entity: "sensor.harborline_example_anchor",
        }),
      ),
    /verified station entity bindings/,
  );
  assert.throws(
    () => migrateCards(old("page", { presentation: "unknown" })),
    /Unknown page presentation/,
  );
  assert.throws(
    () => migrateCards(old("unexpected")),
    /Unknown retired Harborline tag/,
  );
});
