import assert from "node:assert/strict";
import type { Page } from "playwright";
import { demoCalendar } from "./ha-fixtures.ts";

export async function verifyCalendarEditor(
  page: Page,
  dashboardUrl: string,
  route: string,
) {
  const name = "Navy Home · Calendar";
  const tag = "harborline-ui-home-calendar";
  const label = "Calendar editor fixture";
  const entity = demoCalendar.entity;
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(dashboardUrl + "?edit=1");
  const section = page.locator("hui-grid-section");
  await section.getByRole("button", { name: "Add card", exact: true }).click();
  await page.getByText("By card", { exact: true }).click();
  const picker = page.locator("hui-card-picker");
  await picker
    .locator("ha-input-search input, ha-textfield input, input")
    .first()
    .fill(name);
  await picker.getByRole("button", { name, exact: true }).click();

  const editor = page.locator("hui-dialog-edit-card");
  const dialog = editor.locator("wa-dialog dialog[open]");
  await dialog.waitFor({ state: "visible" });
  const title = editor.locator("ha-form ha-selector-text input").first();
  await title.fill(label);
  // Exercise the native structured binding row instead of the legacy single picker.
  const entities = editor.locator("ha-selector-object").first();
  await entities.getByRole("button", { name: "Add", exact: true }).click();
  const rowEditor = page.locator("dialog-form").last();
  // The native dialog can keep inactive forms mounted while its stack changes.
  const form = rowEditor.locator("ha-form:not([hidden])");
  const field = form.locator("ha-selector-entity").first();
  const pickerField = field.locator("ha-entity-picker");
  const combo = field.locator("ha-picker-combo-box");
  const search = combo
    .locator("ha-input-search input")
    .filter({ visible: true });
  const selected = () =>
    form.evaluate(
      (element) =>
        (element as HTMLElement & { data?: { entity?: string } }).data?.entity,
    );
  await pickerField.click();
  await search.waitFor({ state: "visible" });
  // HA signals the popup as shown after its opening transition. Do not select
  // a row while the list is animating or before its current search is applied.
  const openDeadline = Date.now() + 10000;
  let shown: boolean;
  do {
    shown = await combo.evaluate(
      (element) =>
        (element as HTMLElement & { shown?: boolean }).shown === true,
    );
    if (shown) break;
    await page.waitForTimeout(100);
  } while (Date.now() < openDeadline);
  assert(shown, "Native calendar picker must be fully opened");
  await search.fill(entity);
  const options = combo
    .locator("ha-list-item-option")
    .filter({ visible: true });
  const matching = options.filter({ hasText: demoCalendar.name });
  await matching.waitFor({ state: "visible" });
  // An exact registered entity, not a similarly named result. The native
  // combobox handles Enter on its single result without pointer retargeting.
  assert.equal(await options.count(), 1, "Unique calendar search result");
  assert.equal(
    await matching.evaluate(
      (element) => (element as HTMLElement & { value?: string }).value,
    ),
    entity,
    "Calendar picker result must be the registered fixture entity",
  );
  await search.press("Enter");
  await search.waitFor({ state: "hidden" });
  const selectionDeadline = Date.now() + 10000;
  let actual: string | undefined;
  do {
    actual = await selected();
    if (actual === entity) break;
    await page.waitForTimeout(100);
  } while (Date.now() < selectionDeadline);
  const pickerValue = await field.evaluate(
    (element) => (element as HTMLElement & { value?: string }).value,
  );
  console.log("Native calendar selection", { pickerValue, formValue: actual });
  assert.equal(pickerValue, entity, "Native calendar entity selector value");
  assert.equal(
    actual,
    entity,
    "Native calendar dialog form must contain the selected entity before save",
  );
  const rowAdd = rowEditor.getByRole("button", { name: "Add", exact: true });
  await rowAdd.click();
  await rowAdd.waitFor({ state: "hidden" });
  const bindings = await entities.evaluate(
    (element) =>
      (element as HTMLElement & { value?: Array<{ entity: string }> }).value,
  );
  assert.equal(
    bindings?.[0]?.entity,
    entity,
    "Calendar row must retain selected registered entity",
  );

  const layoutTab = () => editor.getByText("Layout", { exact: true }).click();
  await layoutTab();
  const recommended = editor
    .locator("ha-list-item-switch")
    .filter({ hasText: "Use recommended size" });
  await recommended.getByRole("switch").press("Space");
  const columns = editor.locator("ha-grid-layout-slider#columns");
  await columns.waitFor({ state: "visible" });
  await columns.press("Home");
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await dialog.waitFor({ state: "hidden" });

  await section
    .getByRole("button", { name: "Edit card", exact: true })
    .last()
    .press("Space");
  await dialog.waitFor({ state: "visible" });
  assert.equal(await title.inputValue(), label);
  await title.fill("Updated calendar fixture");
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await dialog.waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.reload();
  await page
    .locator(`#view ${tag}`)
    .getByRole("heading", { name: "Updated calendar fixture" })
    .waitFor({ state: "visible" });

  const saved = await page.evaluate(
    async ({ route, tag }) => {
      const app = document.querySelector("home-assistant") as HTMLElement & {
        hass: { callWS: (message: object) => Promise<unknown> };
      };
      const result = await app.hass.callWS({
        type: "lovelace/config",
        url_path: route,
        force: true,
      });
      const config = result as {
        views: { sections: { cards: Record<string, unknown>[] }[] }[];
      };
      return config.views
        .flatMap((view) => view.sections.flatMap((group) => group.cards))
        .find((card) => card.type === "custom:" + tag);
    },
    { route, tag },
  );
  assert.equal(saved?.title, "Updated calendar fixture");
  const sources = saved?.entities as Array<{ entity: string }>;
  assert.equal(sources.length, 1);
  assert.equal(sources[0].entity, entity);
  assert.equal(
    (saved?.grid_options as { columns?: number } | undefined)?.columns,
    6,
  );
  await page.setViewportSize({ width: 390, height: 844 });
  const box = await page.locator(`#view ${tag}`).boundingBox();
  assert(
    box && box.x >= 0 && box.x + box.width <= 390,
    "Resized calendar fits the phone viewport",
  );
  console.log(
    "Native HA Calendar add, edit, save, reopen, and 12-to-6 Sections resize passed",
  );
}
