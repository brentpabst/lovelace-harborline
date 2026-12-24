import assert from "node:assert/strict";
import { test } from "node:test";
import { calendarChild, calendarDrawer } from "../scripts/calendar-child.ts";

test("Calendar Card Pro config preserves bindings, scoped display and read-only actions", () => {
  const config = {
    entities: [
      "calendar.first",
      {
        entity: "calendar.second",
        color: "#ff8844",
        name: "Work",
        show_time: false,
        show_location: true,
      },
    ],
    days_to_show: 9,
    preview_days: 2,
    show_location: false,
  };
  const preview = calendarChild(config);
  const agenda = calendarChild(config, true);
  assert.equal(preview.type, "custom:calendar-card-pro");
  assert.deepEqual(preview.entities, [
    { entity: "calendar.first" },
    config.entities[1],
  ]);
  assert.deepEqual(preview.entities, agenda.entities);
  assert.equal(preview.days_to_show, 2);
  assert.equal(agenda.days_to_show, 9);
  assert.deepEqual(preview.list, {
    date_vertical_alignment: "top",
    compact_events_to_show: 3,
  });
  assert.deepEqual(agenda.list, { date_vertical_alignment: "top" });
  assert.equal(preview.show_location, false);
  assert.equal(preview.title_max_lines, 1);
  assert.equal(preview.day_font_size, "16px");
  assert.equal(preview.weekday_font_size, "13px");
  assert.equal(preview.today_date_font_weight, "bold");
  assert.equal(preview.additional_card_spacing, "-12px");
  assert.equal(preview.event_spacing, "7px");
  assert.equal(preview.day_spacing, "8px");
  // The seven-day agenda remains unchanged; don't impose Home preview sizing on the drawer.
  assert.equal(agenda.day_font_size, "12px");
  assert.equal(agenda.weekday_font_size, "12px");
  assert.equal(agenda.additional_card_spacing, undefined);
  assert.equal(agenda.today_date_font_weight, "bold");
  assert.equal(preview.background_color, "transparent");
  assert.equal(preview.event_color, undefined);
  assert.match(String(agenda.background_color), /harborline-hero-background/);
  assert.match(String(agenda.event_color), /harborline-hero-text/);
  for (const key of [
    "weekday_color",
    "day_color",
    "month_color",
    "time_color",
    "location_color",
  ])
    assert.match(String(agenda[key]), /hero-muted/);
  assert.match(String(agenda.day_separator_color), /hero-line/);
  const drawer = calendarDrawer(
    config,
    "fixture-calendar",
    "Example agenda",
    "Unavailable",
  );
  assert.equal(drawer.subtitle, "Next 9 days");
  assert.equal(drawer.icon, "mdi:calendar-outline");
  assert.deepEqual(drawer.card, agenda);
  assert.equal(
    calendarDrawer(
      { entity: "calendar.fixture", days_to_show: 1 },
      "one-day",
      "Example",
      "Unavailable",
    ).subtitle,
    "Next 1 day",
  );
  assert.equal(agenda.title_max_lines, 0);
  for (const child of [preview, agenda]) {
    assert.deepEqual(child.event_tap_action, { action: "none" });
    assert.deepEqual(child.event_hold_action, { action: "none" });
    assert.equal(child.allow_event_edit, false);
    assert.equal(child.allow_event_delete, false);
  }
  assert.equal(
    calendarChild({ entity: "calendar.fixture" }, true).days_to_show,
    7,
  );
  assert.equal(calendarChild({ entity: "calendar.fixture" }).days_to_show, 7);
  assert.equal(
    calendarChild({ entity: "calendar.fixture", days_to_show: 9 }).days_to_show,
    9,
  );
  assert.deepEqual(calendarChild({ entity: "calendar.fixture" }).list, {
    date_vertical_alignment: "top",
    compact_events_to_show: 3,
  });
  assert.throws(
    () => calendarChild({ entities: ["sensor.other"] }),
    /Invalid calendar entity/,
  );
});
