import assert from "node:assert/strict";
import type { Page } from "playwright";

const cases = [
  {
    name: "Navy Home · Team Tracker scoreboard",
    tag: "harborline-ui-home-team-scoreboard",
    key: "entity",
    id: "sensor.harborline_example_team",
    label: "Demo hockey team",
  },
  {
    name: "Navy Home · Weather alert banner",
    tag: "harborline-ui-home-weather-alert-banner",
    key: "nws",
    id: "sensor.harborline_example_editor_alerts",
    label: "Demo NWS alerts",
  },
] as const;

export async function verifyReadOnlyEditors(
  page: Page,
  dashboardUrl: string,
  route: string,
) {
  await page.setViewportSize({ width: 1280, height: 900 });
  for (const item of cases) {
    await page.goto(dashboardUrl + "?edit=1");
    const section = page.locator("hui-grid-section");
    await section
      .getByRole("button", { name: "Add card", exact: true })
      .click();
    await page.getByText("By card", { exact: true }).click();
    const picker = page.locator("hui-card-picker");
    await picker
      .locator("ha-input-search input, ha-textfield input, input")
      .first()
      .fill(item.name);
    await picker.getByRole("button", { name: item.name, exact: true }).click();
    const editor = page.locator("hui-dialog-edit-card");
    const dialog = editor.locator("wa-dialog dialog[open]");
    await dialog.waitFor({ state: "visible" });
    const field = editor.locator("ha-selector-entity").first();
    await field.locator("ha-entity-picker").click();
    const search = page
      .locator("ha-generic-picker input")
      .filter({ visible: true })
      .last();
    await search.fill(item.id);
    await page
      .getByText(item.label, { exact: true })
      .filter({ visible: true })
      .last()
      .click();
    await search.waitFor({ state: "hidden" });
    const read = () =>
      field.evaluate((el) => (el as HTMLElement & { value: string }).value);
    assert.equal(await read(), item.id);
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    await dialog.waitFor({ state: "hidden" });

    // Read saved config as well as values shown by the reopened editor.
    const saved = await page.evaluate(
      async ({ route, tag }) => {
        const app = document.querySelector("home-assistant") as HTMLElement & {
          hass: {
            callWS: (
              message: object,
            ) => Promise<{
              views: Array<{
                sections: Array<{ cards: Array<Record<string, unknown>> }>;
              }>;
            }>;
          };
        };
        const config = await app.hass.callWS({
          type: "lovelace/config",
          url_path: route,
          force: true,
        });
        return config.views
          .flatMap((view) => view.sections.flatMap((section) => section.cards))
          .find((card) => card.type === "custom:" + tag);
      },
      { route, tag: item.tag },
    );
    assert.equal(saved?.[item.key], item.id);
    await section
      .getByRole("button", { name: "Edit card", exact: true })
      .last()
      .press("Space");
    await dialog.waitFor({ state: "visible" });
    assert.equal(await read(), item.id);
    await editor.getByRole("button", { name: "Cancel", exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
    await page.getByRole("button", { name: "Done", exact: true }).click();
    console.log("Native HA editor verified: " + item.name);
  }
}
