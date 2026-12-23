import assert from "node:assert/strict";
import { resolve } from "node:path";
import type { Page } from "playwright";
import { makeDemo } from "../scripts/make-demo.ts";
import { resolveExample } from "../scripts/release-model.ts";
import { standaloneArtifacts } from "../scripts/package-card.ts";

type Config = Record<string, unknown>;
function collect(input: unknown): Config[] {
  if (Array.isArray(input)) return input.flatMap(collect);
  if (!input || typeof input !== "object") return [];
  const value = input as Config;
  return [
    ...(typeof value.type === "string" &&
    value.type.startsWith("custom:harborline-")
      ? [value]
      : []),
    ...[
      "views",
      "sections",
      "cards",
      "card",
      "drawer",
      "slots",
      "status",
      "actions",
    ].flatMap((key) => collect(value[key])),
  ];
}

/** Full registry verification through HA's actual built-in editor. Fixture only. */
export async function verifyAllEditorForms(page: Page, origin: URL) {
  assert(process.env.HARBORLINE_DISPOSABLE_HA === "1");
  const source = collect(
    resolveExample(makeDemo(), "/local/harborline/assets"),
  );
  const cases = new Map<string, Config>();
  const add = (config: Config) => {
    const clean = { ...config };
    delete clean.visibility;
    delete clean.grid_options;
    const key = [
      clean.type,
      clean.presentation ?? clean.kind ?? clean.period ?? clean.variant ?? "",
      clean.responsive === true ? "responsive" : "",
      (clean.card as Config | undefined)?.type ?? "",
      clean.drawer ? "drawer" : "",
      clean.status_items ? "status_items" : "",
      clean.compact === true ? "compact" : "",
      clean.clock ? "clock" : "",
      clean.slots
        ? JSON.stringify(Object.keys(clean.slots as object).sort())
        : "",
    ].join(":");
    cases.set(key, clean);
  };
  source.forEach(add);
  add({
    type: "custom:harborline-card",
    variant: "standard",
    title: "Synthetic embedded card",
    card: { type: "markdown", content: "Synthetic nested text" },
  });
  const team = source.find(
    (config) => config.type === "custom:harborline-team-scoreboard",
  );
  assert(team, "The demo includes the scoreboard config");
  for (const presentation of ["pill", "card"]) add({ ...team, presentation });
  for (const variant of ["accent", "pill"])
    add({
      type: "custom:harborline-card",
      variant,
      title: "Synthetic " + variant,
      details: "Synthetic description",
      ...(variant === "pill"
        ? {
            icon: "mdi:microphone",
            pill_entity: "sensor.harborline_example_weather_pill",
            wide_card: { type: "markdown", content: "Original wide card" },
            tap_action: {
              action: "assist",
              pipeline_id: "preferred",
              start_listening: false,
            },
          }
        : {}),
    });
  add({
    type: "custom:harborline-header",
    title: "Demo station",
    status_items: [
      {
        entity: "sensor.harborline_example_station_battery",
        presentation: "value",
        label: "Battery",
      },
    ],
  });
  for (const { tag } of standaloneArtifacts) {
    assert(
      [...cases.values()].some((config) => config.type === "custom:" + tag),
      "Missing standalone editor fixture " + tag,
    );
  }

  const route = "harborline-editor-matrix";
  const views = [...cases.values()].map((card, index) => ({
    type: "sections",
    title: "Editor " + index,
    path: "card-" + index,
    sections: [{ type: "grid", cards: [card] }],
  }));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(
    async ({ route, views }) => {
      const app = document.querySelector("home-assistant") as HTMLElement & {
        hass: { callWS: (message: object) => Promise<unknown> };
      };
      await app.hass.callWS({
        type: "lovelace/dashboards/create",
        url_path: route,
        title: "Synthetic editor matrix",
        mode: "storage",
        show_in_sidebar: false,
        require_admin: true,
      });
      await app.hass.callWS({
        type: "lovelace/config/save",
        url_path: route,
        config: { views },
      });
    },
    { route, views },
  );
  for (const [index, card] of [...cases.values()].entries()) {
    const url = new URL("/" + route + "/card-" + index + "?edit=1", origin)
      .href;
    await page.goto(url);
    const controls = page
      .locator("hui-grid-section")
      .getByRole("button", { name: "Edit card", exact: true });
    await controls.first().waitFor({ state: "visible" });
    await controls.first().press("Space");
    const editor = page.locator("hui-dialog-edit-card");
    const dialog = editor.locator("wa-dialog dialog[open]");
    await dialog.waitFor({ state: "visible" });
    // Native ha-form can be HA's generic editor or Harborline's normalized adapter.
    const native = editor.locator("ha-form").first();
    await native.waitFor({ state: "visible" });
    const schema = await native.evaluate(
      (node) =>
        (
          node as HTMLElement & {
            schema?: Array<{
              name: string;
              type?: string;
              schema?: unknown[];
              selector?: object;
            }>;
          }
        ).schema ?? [],
    );
    const count = schema.length;
    assert(count > 0, "Missing editable native form for " + card.type);
    const title = schema.find((field) => field.name === "title");

    const fixtureTitle = "Editor round trip " + index;
    const genericPill =
      card.type === "custom:harborline-card" && card.variant === "pill";
    if (card.type === "custom:harborline-card")
      for (const name of ["pill_entity", "wide_card", "compact_max_width"])
        assert.equal(
          schema.some((field) => field.name === name),
          genericPill,
          "Pill-only editor field " + name,
        );
    const genericWideConfig = {
      type: "markdown",
      content: "Saved wide presentation",
    };
    async function wideObject() {
      assert(
        await native.evaluate((element) => {
          const form = element as HTMLElement & {
            schema?: Array<{ name: string }>;
          };
          if (!form.schema?.some((field) => field.name === "wide_card"))
            return false;
          const controls = [
            ...(form.shadowRoot?.querySelector(".root")?.children ?? []),
          ];
          const control = controls.find((child) => {
            const field = child as HTMLElement & {
              schema?: { name: string };
              name?: string;
            };
            return (
              field.schema?.name === "wide_card" || field.name === "wide_card"
            );
          });
          if (!control) return false;
          control.setAttribute("data-fixture-wide-card-field", "");
          return true;
        }),
        "Native wide_card editor missing",
      );
      return native.locator(
        "[data-fixture-wide-card-field] ha-selector-object",
      );
    }
    const stationMetrics = card.type === "custom:harborline-weather";
    if (stationMetrics)
      assert(
        schema.some((field) => field.name === "show_metric_icons"),
        "Station metric icon toggle must be available in the native editor",
      );
    const metricSwitch = native
      .locator("ha-selector-boolean")
      .filter({ hasText: "Show metric icons" })
      .locator("ha-switch");
    const nativeSelectors = editor
      .locator(
        "ha-selector-entity, ha-selector-object, ha-selector-text, ha-selector-select, ha-selector-boolean, ha-form-expandable",
      )
      .filter({ visible: true });
    await nativeSelectors.first().waitFor({ state: "visible" });
    await page.screenshot({
      path: resolve(".local/render-proof/editor-" + index + ".png"),
      animations: "disabled",
    });
    // Write via the real native controls and reopen each saved configuration.
    // The alert banner has no title; its NWS binding already has a dedicated
    // native picker round-trip in verifyReadOnlyEditors.
    if (title) {
      const textInput = native
        .locator("ha-selector-text input")
        .filter({ visible: true })
        .first();
      await textInput.fill(fixtureTitle);
      if (stationMetrics) {
        await metricSwitch.waitFor({ state: "visible" });
        assert.equal(
          await metricSwitch.evaluate(
            (node) => (node as HTMLElement & { checked: boolean }).checked,
          ),
          false,
        );
        await metricSwitch.getByRole("switch").press("Space");
      }
      if (genericPill)
        await (
          await wideObject()
        ).evaluate((selector, config) => {
          selector.dispatchEvent(
            new CustomEvent("value-changed", {
              detail: { value: config },
              bubbles: true,
              composed: true,
            }),
          );
        }, genericWideConfig);
      await editor.getByRole("button", { name: "Save", exact: true }).click();
      await dialog.waitFor({ state: "hidden" });
      const expected = structuredClone(card);
      expected.title = fixtureTitle;
      if (genericPill) expected.wide_card = genericWideConfig;
      if (stationMetrics) expected.show_metric_icons = true;
      const saved = await page.evaluate(
        async ({ route, index }) => {
          const app = document.querySelector(
            "home-assistant",
          ) as HTMLElement & {
            hass: {
              callWS: (message: object) => Promise<{
                views: Array<{ sections: Array<{ cards: Config[] }> }>;
              }>;
            };
          };
          const result = await app.hass.callWS({
            type: "lovelace/config",
            url_path: route,
            force: true,
          });
          return result.views[index].sections[0].cards[0];
        },
        { route, index },
      );
      for (const [key, value] of Object.entries(expected)) {
        assert.deepEqual(
          saved[key],
          value,
          "Unrelated property changed: " + card.type + "/" + key,
        );
      }
      await controls.first().press("Space");
      await dialog.waitFor({ state: "visible" });
      assert.equal(
        await textInput.inputValue(),
        fixtureTitle,
        "Saved text did not reopen: " + card.type,
      );
      if (genericPill)
        assert.deepEqual(
          await (
            await wideObject()
          ).evaluate((el) => (el as HTMLElement & { value: unknown }).value),
          genericWideConfig,
          "Wide configuration must reopen",
        );
      if (stationMetrics)
        assert.equal(
          await metricSwitch.evaluate(
            (node) => (node as HTMLElement & { checked: boolean }).checked,
          ),
          true,
        );
      console.log(
        "PASS native save and reopen",
        card.type,
        card.presentation ??
          card.kind ??
          card.period ??
          card.variant ??
          "default",
      );
    } else {
      assert.equal(
        card.type,
        "custom:harborline-weather-alerts",
        "Missing editable fixture for " + card.type,
      );
    }
    await editor.getByRole("button", { name: "Cancel", exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
    console.log(
      "PASS native visual editor",
      card.type,
      card.presentation ??
        card.kind ??
        card.period ??
        card.variant ??
        "default",
      count,
      "schema nodes",
    );
  }
  console.log("PASS all native editor variants", cases.size);
}
