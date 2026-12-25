import assert from "node:assert/strict";
import type { Locator, Page } from "playwright";

export async function verifyApplianceEditor(page: Page, dashboardUrl: string) {
  const cardType = "harborline-appliances";
  const title = "Appliance editor fixture";
  const changedTitle = "Edited appliance fixture";
  const statusEntity = "sensor.harborline_example_washer";
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(dashboardUrl + "?edit=1");
  const section = page.locator("hui-grid-section");
  await section.getByRole("button", { name: "Add card", exact: true }).click();
  const byCard = page.getByText("By card", { exact: true });
  await byCard.click();
  const picker = page.locator("hui-card-picker");
  const cardName = "Harborline Appliances";
  await picker
    .locator("ha-input-search input, ha-textfield input, input")
    .first()
    .fill(cardName);
  await picker.getByRole("button", { name: cardName, exact: true }).click();

  const editor = page.locator("hui-dialog-edit-card");
  const dialog = editor.locator("wa-dialog dialog[open]");
  const titleInput = editor
    .locator("ha-form ha-selector-text input")
    .filter({ visible: true })
    .first();
  await dialog.waitFor({ state: "visible" });
  await editor.getByText("Washer", { exact: true }).click();
  await editor.getByText("Display overrides", { exact: true }).click();
  await titleInput.fill(title);
  const status = editor
    .locator("ha-selector-entity")
    .filter({ visible: true })
    .first();
  await status.locator("ha-entity-picker").click();
  const search = page
    .locator("ha-generic-picker input")
    .filter({ visible: true })
    .last();
  await search.fill(statusEntity);
  await page
    .getByText("Demo washer", { exact: true })
    .filter({ visible: true })
    .last()
    .click();
  await search.waitFor({ state: "hidden" });
  assert.equal(
    await status.evaluate(
      (selector) => (selector as HTMLElement & { value: string }).value,
    ),
    statusEntity,
  );

  await editor.getByText("Optional cycle overrides", { exact: true }).click();
  const phase = editor
    .locator("ha-selector-entity")
    .filter({ visible: true })
    .nth(1);
  await phase.locator("ha-entity-picker").click();
  await search.fill("sensor.harborline_example_washer_phase");
  await page
    .getByText("Demo washer phase", { exact: true })
    .filter({ visible: true })
    .last()
    .click();
  await search.waitFor({ state: "hidden" });
  assert.equal(
    await phase.evaluate(
      (selector) => (selector as HTMLElement & { value: string }).value,
    ),
    "sensor.harborline_example_washer_phase",
  );

  const save = async () => {
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
  };
  const viewCard = (name: string): Locator =>
    page.locator(`#view ${cardType}`).getByRole("heading", { name });
  await save();
  await viewCard(title).waitFor({ state: "visible" });
  await section
    .getByRole("button", { name: "Edit card", exact: true })
    .last()
    .press("Space");
  await dialog.waitFor({ state: "visible" });
  if (!(await titleInput.isVisible()))
    await editor.getByText("Display overrides", { exact: true }).click();
  assert.equal(await titleInput.inputValue(), title);
  await titleInput.fill(changedTitle);
  await save();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.reload();
  await viewCard(changedTitle).waitFor({ state: "visible" });
  await page.setViewportSize({ width: 390, height: 844 });
  const box = await page.locator(`#view ${cardType}`).boundingBox();
  assert(
    box && box.x >= 0 && box.x + box.width <= 390,
    "Appliance card fits the phone viewport",
  );
  console.log(
    "Native HA appliance add, edit, save and reopen passed on a disposable Sections dashboard",
  );
}
