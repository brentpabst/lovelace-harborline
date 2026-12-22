import assert from "node:assert/strict";
import { test } from "node:test";
import { makeDemo } from "../scripts/make-demo.ts";
import { isObject } from "../scripts/release-model.ts";

test("the example uses native plain headings and the shared Home clock without moving Security", () => {
  const views = makeDemo().dashboard.views;
  assert(Array.isArray(views));
  for (const view of views) {
    assert(isObject(view) && Array.isArray(view.sections));
    const section = view.sections[0];
    assert(isObject(section) && Array.isArray(section.cards));
    const first = section.cards[0];
    assert(isObject(first));
    switch (view.path) {
      case "weather":
      case "appliances":
        assert.deepEqual(first, {
          type: "heading",
          heading: view.title,
          heading_style: "title",
          grid_options: { columns: "full", rows: "auto" },
        });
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
        assert.equal(first.type, "custom:harborline-page");
        assert.equal(first.presentation, "security");
        assert(isObject(first.activity));
        assert.equal(
          first.activity.type,
          "custom:harborline-security-timeline",
        );
        break;
      default:
        assert.fail(`Review the heading when adding view ${view.path}`);
    }
  }
});
