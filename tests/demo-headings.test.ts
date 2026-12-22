import assert from "node:assert/strict";
import { test } from "node:test";
import { makeDemo } from "../scripts/make-demo.ts";
import { isObject } from "../scripts/release-model.ts";

test("the example uses one shared heading on all four native Sections views", () => {
  const views = makeDemo().dashboard.views;
  assert(Array.isArray(views));
  for (const view of views) {
    assert(isObject(view) && Array.isArray(view.sections));
    assert.equal(view.type, "sections", "Keep native Sections");
    const section = view.sections[0];
    assert(isObject(section) && Array.isArray(section.cards));
    const first = section.cards[0];
    assert(isObject(first));
    switch (view.path) {
      case "weather":
      case "appliances":
        assert.deepEqual(first, {
          type: "custom:harborline-page-heading",
          title: view.title,
          ...(view.path === "weather"
            ? {
                sections_style: "even-gutters",
                slots: {
                  status: {
                    type: "tile",
                    name: "Station battery",
                    entity: "sensor.harborline_example_station_battery",
                    tap_action: { action: "more-info" },
                    icon_tap_action: { action: "more-info" },
                  },
                },
              }
            : {}),
          grid_options: { columns: "full", rows: "auto" },
        });
        assert.equal(
          section.cards.filter(
            (card) =>
              isObject(card) && card.type === "custom:harborline-page-heading",
          ).length,
          1,
        );
        assert(
          !section.cards.some(
            (card) => isObject(card) && card.type === "custom:harborline-page",
          ),
        );
        break;
      case "home":
        assert.deepEqual(first, {
          type: "custom:harborline-page-heading",
          title: "Home",
          clock: {
            greeting: true,
            sun_entity: "sun.harborline_example_daylight",
          },
          grid_options: { columns: "full", rows: "auto" },
        });
        assert.equal(
          section.cards.filter(
            (card) =>
              isObject(card) && card.type === "custom:harborline-page-heading",
          ).length,
          1,
        );
        assert(
          !section.cards.some(
            (card) => isObject(card) && card.type === "custom:harborline-page",
          ),
        );
        break;
      case "security":
        assert.equal(view.type, "sections");
        assert.deepEqual(first, {
          type: "custom:harborline-page-heading",
          title: "Security",
          slots: {
            actions: {
              type: "custom:harborline-security-timeline",
              sources: [
                {
                  entity: "binary_sensor.harborline_example_sample_contact",
                  role: "door",
                  label: "Demo contact",
                },
              ],
            },
          },
          grid_options: { columns: "full", rows: "auto" },
        });
        assert.deepEqual(
          section.cards.map((card) => isObject(card) && card.type),
          [
            "custom:harborline-page-heading",
            "custom:harborline-ui-security-alarm-panel",
            "custom:harborline-ui-security-entry-points",
            "custom:harborline-security-cameras",
          ],
        );
        assert(
          section.cards
            .slice(1, 3)
            .every((card) => isObject(card) && card.read_only === true),
          "Keep the fictional alarm and entry views read-only",
        );
        break;
      default:
        assert.fail(`Review the heading when adding view ${view.path}`);
    }
  }
});
