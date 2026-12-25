import assert from "node:assert/strict";
import { resolve } from "node:path";
import type { Page } from "playwright";

import {
  editorFormBatches,
  expectedEditorFormProof,
  type Config,
  type EditorFormBatch,
} from "./editor-form-cases.ts";
import { writeFile } from "node:fs/promises";

/** Setup dashboard creation serially; each later worker edits its own storage route. */
export async function prepareEditorFormBatch(
  page: Page,
  origin: URL,
  batch: EditorFormBatch,
) {
  assert(process.env.HARBORLINE_DISPOSABLE_HA === "1");
  const { route, cases } = batch;
  const views = cases.map(({ card, index }) => ({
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
  const completed: Array<{ index: number; key: string }> = [];
  const expectedCards = new Map<number, Config>();
  async function run() {
    for (const { index, card, key } of cases) {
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
      const titleSection = schema.find(
        (field) =>
          field.name === "display" &&
          (field.schema as { name: string }[] | undefined)?.some(
            (child) => child.name === "title",
          ),
      );
      const title =
        schema.find((field) => field.name === "title") ??
        (titleSection?.schema as { name: string }[] | undefined)?.find(
          (field) => field.name === "title",
        );

      // Check the actual native editor adapter without changing the disposable
      // instance's profile or any serialized card fields.
      if (card.type === "custom:harborline-moon") {
        const adapter = editor.locator("harborline-normalized-editor").first();
        const proof = await adapter.evaluate(async (host) => {
          const node = host as HTMLElement & {
            hass: import("../src/types.js").HomeAssistant;
          };
          // The normalized editor has a setter-only hass property. Read
          // the actual forwarded context from its native ha-form so the
          // temporary locale check restores the exact original context.
          const form = node.shadowRoot?.querySelector("ha-form") as
            | (HTMLElement & {
                hass?: import("../src/types.js").HomeAssistant;
                computeLabel: (field: { name: string }) => string;
              })
            | undefined;
          const original = form?.hass;
          if (!original)
            throw Error("Moon editor is missing forwarded HA context");
          const label = () => form?.computeLabel?.({ name: "title" });
          try {
            node.hass = {
              ...original,
              locale: { ...original.locale, language: "cs-CZ" },
            };
            await new Promise<void>((resolve) =>
              requestAnimationFrame(() => resolve()),
            );
            return label();
          } finally {
            node.hass = original;
          }
        });
        assert.equal(
          proof,
          "Název (volitelné)",
          "Native editor uses HA Czech locale",
        );
      }
      const fixtureTitle = "Editor round trip " + index;
      // Minimum source contracts for the finishing-polish cards. Climate's
      // actual device picker and Scoreboard's empty entity picker are also
      // exercised by the dedicated native editor suites.
      if (card.type === "custom:harborline-climate")
        assert.equal(schema[0].name, "zones");
      if (card.type === "custom:harborline-moon")
        assert.deepEqual(
          schema.map(({ name }) => name),
          ["title"],
        );
      if (card.type === "custom:harborline-team-scoreboard") {
        const presentation = card.presentation ?? "card";
        assert.equal(schema[0].name, "entity");
        const display = schema.find(({ name }) => name === "display_options");
        assert.equal(Boolean(display), presentation !== "details");
        const names = (
          (display?.schema as Array<{ name: string }> | undefined) ?? []
        ).map(({ name }) => name);
        assert.equal(
          names.includes("compact_max_width"),
          presentation === "auto",
        );
        assert.equal(
          names.includes("show_details"),
          presentation !== "details",
        );
        assert(
          schema.some(
            ({ name, type }) => name === "appearance" && type === "expandable",
          ),
        );
      }
      const genericPill =
        card.type === "custom:harborline-card" && card.variant === "pill";
      if (card.type === "custom:harborline-card")
        for (const name of ["pill_entity", "wide_card", "compact_max_width"])
          assert.equal(
            schema.some(
              (field) =>
                field.name === name ||
                (field.schema as Array<{ name: string }> | undefined)?.some(
                  (child) => child.name === name,
                ),
            ),
            genericPill,
            "Pill-only editor field " + name,
          );
      const genericWideConfig = {
        type: "markdown",
        content: "Saved wide presentation",
      };
      async function wideObject() {
        const presentation = native
          .locator("ha-form-expandable")
          .filter({ hasText: "Optional wide presentation" })
          .first();
        if (!(await presentation.locator("ha-form").first().isVisible()))
          await presentation
            .getByText("Optional wide presentation", { exact: true })
            .first()
            .click();
        const advanced = presentation.locator("ha-form").first();
        assert(
          await advanced.evaluate((element) => {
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
        return advanced.locator(
          "[data-fixture-wide-card-field] ha-selector-object",
        );
      }
      const stationMetrics = card.type === "custom:harborline-weather";
      if (stationMetrics)
        assert(
          (
            schema.find((field) => field.name === "display")?.schema as
              { name: string }[] | undefined
          )?.some((field) => field.name === "show_metric_icons"),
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
      // AQI has a fixed, semantically meaningful heading rather than a title
      // field: round-trip its optional native observation entity instead.
      const airQuality = card.type === "custom:harborline-air-quality";
      const observationEntity =
        "sensor.harborline_example_outdoor_aqi_observed";
      const observation = native
        .locator("ha-form-expandable")
        .filter({ hasText: "Advanced observations and pollutants" })
        .locator("ha-selector-entity")
        .first();
      const expandAdvanced = async (
        sectionTitle: string,
        control: import("playwright").Locator,
      ) => {
        if (!(await control.isVisible()))
          await native.getByText(sectionTitle, { exact: true }).first().click();
        await control.waitFor({ state: "visible" });
      };
      const readObservation = () =>
        observation.evaluate(
          (el) => (el as HTMLElement & { value: string }).value,
        );
      // Write via the real native controls and reopen each saved configuration.
      // The alert banner has no title; its NWS binding already has a dedicated
      // native picker round-trip in verifyReadOnlyEditors.
      if (title || airQuality) {
        const displayTitle = native
          .locator("ha-form-expandable")
          .filter({ hasText: "Display overrides" })
          .locator("ha-selector-text input")
          .first();
        const textInput = titleSection
          ? displayTitle
          : native
              .locator("ha-selector-text input")
              .filter({ visible: true })
              .first();
        const expandTitle = async () => {
          if (titleSection)
            await expandAdvanced("Display overrides", displayTitle);
        };
        if (airQuality) {
          assert.equal(title, undefined, "AQI uses a fixed outdoor heading");
          assert.deepEqual(
            schema
              .filter((field) => "entity" in (field.selector ?? {}))
              .map((field) => field.name),
            ["aqi_entity"],
            "Only the AQI source should be visible without Advanced",
          );
          assert.equal(await observation.isVisible(), false);
          await expandAdvanced(
            "Advanced observations and pollutants",
            observation,
          );
          assert.equal(card.aq_observation_entity, undefined);
          await observation.locator("ha-entity-picker").click();
          const search = page
            .locator("ha-generic-picker input")
            .filter({ visible: true })
            .last();
          await search.fill(observationEntity);
          await page
            .getByText("Demo AQI observation time", { exact: true })
            .filter({ visible: true })
            .last()
            .click();
          await search.waitFor({ state: "hidden" });
          await expandAdvanced(
            "Advanced observations and pollutants",
            observation,
          );
          assert.equal(await readObservation(), observationEntity);
        } else {
          await expandTitle();
          await textInput.fill(fixtureTitle);
        }
        if (stationMetrics) {
          await expandAdvanced("Display", metricSwitch);
          assert.equal(
            await metricSwitch.evaluate(
              (node) => (node as HTMLElement & { checked: boolean }).checked,
            ),
            false,
          );
          await metricSwitch.getByRole("switch").press("Space");
        }
        if (
          genericPill &&
          (card.tap_action as Config | undefined)?.action === "assist"
        ) {
          const actionSection = native
            .locator("ha-form-expandable")
            .filter({ hasText: "Card action" })
            .first();
          if (!(await actionSection.locator("ha-form").first().isVisible()))
            await actionSection
              .getByText("Card action", { exact: true })
              .first()
              .click();
          const actionForm = actionSection.locator("ha-form").first();
          const actionNames = () =>
            actionForm.evaluate((form) =>
              (
                form as HTMLElement & { schema: Array<{ name: string }> }
              ).schema.map(({ name }) => name),
            );
          assert.deepEqual(await actionNames(), [
            "action",
            "pipeline_id",
            "start_listening",
          ]);
          const selectAction = async (value: string) => {
            await actionForm
              .locator("ha-selector-select")
              .first()
              .evaluate(
                (selector, value) =>
                  selector.dispatchEvent(
                    new CustomEvent("value-changed", {
                      detail: { value },
                      bubbles: true,
                      composed: true,
                    }),
                  ),
                value,
              );
          };
          await selectAction("navigate");
          await actionForm
            .locator("ha-selector-text")
            .waitFor({ state: "visible" });
          assert.deepEqual(await actionNames(), ["action", "navigation_path"]);
          await selectAction("assist");
          await actionForm
            .locator("ha-selector-boolean")
            .waitFor({ state: "visible" });
          assert.deepEqual(await actionNames(), [
            "action",
            "pipeline_id",
            "start_listening",
          ]);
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
        if (airQuality) expected.aq_observation_entity = observationEntity;
        else expected.title = fixtureTitle;
        if (genericPill) expected.wide_card = genericWideConfig;
        if (stationMetrics) expected.show_metric_icons = true;
        const saved = await page.evaluate(
          async ({ route, index }) => {
            const app = document.querySelector(
              "home-assistant",
            ) as HTMLElement & {
              hass: {
                callWS: (message: object) => Promise<{
                  views: Array<{
                    path: string;
                    sections: Array<{ cards: Config[] }>;
                  }>;
                }>;
              };
            };
            const result = await app.hass.callWS({
              type: "lovelace/config",
              url_path: route,
              force: true,
            });
            const view = result.views.find(
              (item) => item.path === "card-" + index,
            );
            if (!view) throw Error("Missing saved editor view " + index);
            return view.sections[0].cards[0];
          },
          { route, index },
        );
        expectedCards.set(index, expected);
        for (const [key, value] of Object.entries(expected)) {
          assert.deepEqual(
            saved[key],
            value,
            "Unrelated property changed: " + card.type + "/" + key,
          );
        }
        await controls.first().press("Space");
        await dialog.waitFor({ state: "visible" });
        if (airQuality) {
          await expandAdvanced(
            "Advanced observations and pollutants",
            observation,
          );
          assert.equal(
            await readObservation(),
            observationEntity,
            "Saved AQI observation binding did not reopen",
          );
        } else {
          await expandTitle();
          assert.equal(
            await textInput.inputValue(),
            fixtureTitle,
            "Saved text did not reopen: " + card.type,
          );
        }
        if (genericPill)
          assert.deepEqual(
            await (
              await wideObject()
            ).evaluate((el) => (el as HTMLElement & { value: unknown }).value),
            genericWideConfig,
            "Wide configuration must reopen",
          );
        if (stationMetrics) {
          await expandAdvanced("Display", metricSwitch);
          assert.equal(
            await metricSwitch.evaluate(
              (node) => (node as HTMLElement & { checked: boolean }).checked,
            ),
            true,
          );
        }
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
        expectedCards.set(index, card);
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
      completed.push({ index, key });
    }
    assert.deepEqual(
      completed,
      cases.map(({ index, key }) => ({ index, key })),
    );
    console.log("PASS native editor batch", route, completed.length);
    return { route, completed };
  }
  // This final read happens only AFTER every concurrent worker has finished.
  // Detect a misrouted save, replaced dashboard, or lost update across batches.
  async function verifyPersisted() {
    const views = await page.evaluate(async (route) => {
      const app = document.querySelector("home-assistant") as HTMLElement & {
        hass: {
          callWS: (message: object) => Promise<{
            views: Array<{
              path: string;
              sections: Array<{ cards: Config[] }>;
            }>;
          }>;
        };
      };
      const saved = await app.hass.callWS({
        type: "lovelace/config",
        url_path: route,
        force: true,
      });
      return saved.views;
    }, route);
    assert.deepEqual(
      views.map((view) => view.path),
      cases.map(({ index }) => "card-" + index),
      "Unexpected or lost editor dashboard views",
    );
    for (const { index } of cases) {
      const card = views.find((view) => view.path === "card-" + index)!
        .sections[0].cards[0];
      const expected = expectedCards.get(index);
      assert(expected, "Missing completed editor case");
      for (const [key, value] of Object.entries(expected))
        assert.deepEqual(
          card[key],
          value,
          "Final persisted editor property mismatch: " + index + "/" + key,
        );
    }
  }
  return { run, verifyPersisted };
}

export async function verifyAllEditorForms(page: Page, origin: URL) {
  const prepared = await prepareEditorFormBatch(
    page,
    origin,
    editorFormBatches(1)[0],
  );
  const proof = { workers: 1, batches: [await prepared.run()] };
  await prepared.verifyPersisted();
  assert.deepEqual(proof, expectedEditorFormProof(1));
  await writeFile(
    resolve(".local/render-proof/editor-form-results.json"),
    JSON.stringify(proof, null, 2),
  );
  console.log(
    "PASS all native editor variants",
    proof.batches[0].completed.length,
  );
}
