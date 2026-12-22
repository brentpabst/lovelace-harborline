/** Native editor E2E for the fresh, loopback-only HA container. */
import assert from "node:assert/strict";
import { realpath } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { chromium } from "playwright";
import { verifyApplianceEditor } from "./ha-appliance-editor.ts";
import { verifyReadOnlyEditors } from "./ha-read-only-editors.ts";
import { verifyCalendarEditor } from "./ha-calendar-editor.ts";
import { verifyAllEditorForms } from "./ha-all-editor-forms.ts";
import { verifyNativePicker } from "./ha-picker-previews.ts";

const origin = new URL(process.env.HARBORLINE_TEST_ORIGIN ?? "");
assert(origin.protocol === "http:" && origin.hostname === "127.0.0.1");
assert(process.env.HARBORLINE_DISPOSABLE_HA === "1");
const storage = await realpath(process.env.HARBORLINE_STORAGE ?? "");
assert(storage.startsWith((await realpath(resolve(".local"))) + sep));
const route = "harborline-editor-test";
const camera = "camera.harborline_example_driveway";
const cardType = "harborline-security-cameras";
const title = "Camera editor fixture";
const changedTitle = "Edited camera fixture";
const browser = await chromium.launch({
  executablePath: process.env.HARBORLINE_CHROMIUM || undefined,
});
let proof: import("playwright").Page | undefined;
try {
  const context = await browser.newContext({ storageState: storage });
  await context.route("**/*", (request) => {
    const url = new URL(request.request().url());
    return url.origin === origin.origin &&
      !url.pathname.startsWith("/api/services/")
      ? request.continue()
      : request.abort();
  });
  const page = await context.newPage();
  proof = page;
  page.setDefaultTimeout(30_000);
  const serviceCalls: string[] = [];
  await page.routeWebSocket("**/*", (socket) => {
    if (new URL(socket.url()).host !== origin.host) {
      socket.close();
      return;
    }
    const server = socket.connectToServer();
    socket.onMessage((message) => {
      if (typeof message === "string") {
        const data = JSON.parse(message);
        if (data.type === "call_service") {
          serviceCalls.push(String(data.domain));
          return;
        }
      }
      server.send(message);
    });
  });
  await page.goto(new URL("/lovelace-harborline/home", origin).href);
  await page.waitForFunction(() =>
    Boolean(customElements.get("harborline-security-cameras")),
  );
  await page.evaluate(
    async ({ route }) => {
      const app = document.querySelector("home-assistant") as HTMLElement & {
        hass: { callWS: (message: object) => Promise<unknown> };
      };
      await app.hass.callWS({
        type: "lovelace/dashboards/create",
        url_path: route,
        title: "Harborline editor test",
        mode: "storage",
        show_in_sidebar: false,
        require_admin: true,
      });
      await app.hass.callWS({
        type: "lovelace/config/save",
        url_path: route,
        config: {
          views: [
            {
              type: "sections",
              title: "Editor",
              path: "editor",
              sections: [
                {
                  type: "grid",
                  cards: [
                    { type: "heading", heading: "Camera fixture section" },
                  ],
                },
              ],
            },
          ],
        },
      });
    },
    { route },
  );
  const dashboardUrl = new URL(`/${route}/editor`, origin).href;
  // Open HA\'s built-in dashboard edit route independent of toolbar overflow.
  await page.goto(dashboardUrl + "?edit=1");
  await page
    .getByText("Camera fixture section", { exact: true })
    .first()
    .waitFor();
  await page
    .locator("hui-grid-section")
    .getByRole("button", { name: "Add card", exact: true })
    .click();
  await page.getByText("By card", { exact: true }).click();
  const picker = page.locator("hui-card-picker");
  await picker
    .locator("ha-input-search input, ha-textfield input, input")
    .first()
    .fill("Harborline Security Cameras");
  await picker
    .getByRole("button", { name: "Harborline Security Cameras", exact: true })
    .click();

  const editor = page.locator("hui-dialog-edit-card");
  const titleInput = editor.locator("ha-form ha-selector-text input");
  await titleInput.fill(title);
  // Check the actual native picker proposes the one synthetic camera.
  const cameraSelector = editor.locator("ha-selector-object").first();
  await cameraSelector.waitFor({ state: "visible" });
  const selectedCameras = await cameraSelector.evaluate(
    (selector) =>
      (selector as HTMLElement & { value: { entity: string }[] }).value,
  );
  assert.deepEqual(selectedCameras, [{ entity: camera }]);
  await cameraSelector
    .getByRole("button", { name: "Edit", exact: true })
    .click();
  // The dialog host itself can have a zero-size box even while its
  // native overlay and fields are visibly open. Scope to visible children.
  const rowEditor = page.locator("dialog-form").last();
  await rowEditor
    .locator("ha-selector-text input")
    .filter({ visible: true })
    .first()
    .fill("Edited synthetic camera");
  const rowSave = rowEditor
    .getByRole("button", { name: "Save", exact: true })
    .filter({ visible: true });
  await rowSave.click();
  await rowSave.waitFor({ state: "hidden" });
  assert.deepEqual(
    await cameraSelector.evaluate(
      (selector) => (selector as HTMLElement & { value: unknown }).value,
    ),
    [{ entity: camera, name: "Edited synthetic camera" }],
  );

  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await editor.locator("wa-dialog dialog[open]").waitFor({ state: "hidden" });
  await page
    .locator(`#view ${cardType}`)
    .getByRole("heading", { name: title })
    .waitFor({ state: "visible" });

  await page
    .locator("hui-grid-section")
    .getByRole("button", { name: "Edit card", exact: true })
    .last()
    .press("Space");
  await editor.locator("wa-dialog dialog[open]").waitFor({ state: "visible" });
  assert.equal(await titleInput.inputValue(), title);
  await titleInput.fill(changedTitle);
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await editor.locator("wa-dialog dialog[open]").waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.reload();
  await page
    .locator(`#view ${cardType}`)
    .getByRole("heading", { name: changedTitle })
    .waitFor({ state: "visible" });

  await page.setViewportSize({ width: 390, height: 844 });
  const box = await page.locator(`#view ${cardType}`).boundingBox();
  assert(
    box && box.x >= 0 && box.x + box.width <= 390,
    "Camera card fits the phone viewport",
  );
  await verifyApplianceEditor(page, dashboardUrl);
  await verifyReadOnlyEditors(page, dashboardUrl, route);
  await verifyCalendarEditor(page, dashboardUrl, route);
  await verifyAllEditorForms(page, origin);
  await verifyNativePicker(page, dashboardUrl);
  await page.goto(dashboardUrl + "?edit=1");
  const section = page.locator("hui-grid-section").first();
  await section.getByRole("button", { name: "Add card", exact: true }).click();
  await page.getByText("By card", { exact: true }).click();
  const embeddedPicker = page.locator("hui-card-picker");
  await embeddedPicker
    .locator("ha-input-search input, ha-textfield input, input")
    .first()
    .fill("Harborline Card");
  await embeddedPicker
    .getByRole("button", { name: "Harborline Card", exact: true })
    .click();
  const embeddedEditor = page.locator("hui-dialog-edit-card");
  const embeddedTitle = embeddedEditor
    .locator("ha-form ha-selector-text input")
    .first();
  await embeddedTitle.fill("Fixture embedded editor");
  // The card body YAML is the top-level selector; the optional Drawer
  // section has its own YAML selector and must round-trip independently.
  const nested = embeddedEditor.locator("ha-form ha-selector-object").first();
  const drawerSection = embeddedEditor
    .locator("ha-expansion-panel")
    .filter({ hasText: "Optional drawer" });
  const drawerToggle = drawerSection.getByText("Optional drawer", {
    exact: true,
  });
  const drawerObject = drawerSection.locator("ha-selector-object");
  const drawerInputs = drawerSection.locator("ha-selector-text input");
  await nested.waitFor();
  const markdown = {
    type: "markdown",
    content: "Fictional nested Markdown content",
  };
  await nested.evaluate((selector, config) => {
    selector.dispatchEvent(
      new CustomEvent("value-changed", {
        detail: { value: config },
        bubbles: true,
        composed: true,
      }),
    );
  }, markdown);
  await drawerToggle.click();
  await drawerInputs.nth(0).fill("fictional-editor-drawer");
  await drawerInputs.nth(1).fill("Fixture editor details");
  await drawerInputs.nth(2).fill("Open editor details");
  const drawerMarkdown = {
    type: "markdown",
    content: "Fictional drawer notes",
  };
  await drawerObject.evaluate((selector, config) => {
    selector.dispatchEvent(
      new CustomEvent("value-changed", {
        detail: { value: config },
        bubbles: true,
        composed: true,
      }),
    );
  }, drawerMarkdown);
  await embeddedEditor
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await embeddedEditor
    .locator("wa-dialog dialog[open]")
    .waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.reload();
  const wrapper = page.locator("#view harborline-card");
  await wrapper
    .getByRole("heading", { name: "Fixture embedded editor" })
    .waitFor();
  await wrapper.getByText(markdown.content, { exact: true }).waitFor();
  await wrapper
    .getByRole("button", { name: "Open editor details", exact: true })
    .click();
  const savedDrawer = wrapper.getByRole("dialog", {
    name: "Fixture editor details",
  });
  await savedDrawer
    .getByText(drawerMarkdown.content, { exact: true })
    .waitFor();
  await page.keyboard.press("Escape");
  await savedDrawer.waitFor({ state: "hidden" });
  await page.waitForURL((url) => !url.hash);

  await page.goto(dashboardUrl + "?edit=1");
  await page
    .locator("hui-grid-section")
    .first()
    .getByRole("button", { name: "Edit card", exact: true })
    .last()
    .press("Space");
  await embeddedEditor
    .locator("wa-dialog dialog[open]")
    .waitFor({ state: "visible" });
  assert.equal(await embeddedTitle.inputValue(), "Fixture embedded editor");
  await nested.waitFor();
  assert.deepEqual(
    await nested.evaluate(
      (el) => (el as HTMLElement & { value: unknown }).value,
    ),
    markdown,
  );
  assert.deepEqual(
    await drawerObject.evaluate(
      (el) => (el as HTMLElement & { value: unknown }).value,
    ),
    drawerMarkdown,
  );
  assert.deepEqual(
    serviceCalls,
    [],
    "Editor test must not send device service calls",
  );
  console.log(
    "Native HA camera add, edit, save and reopen passed on a disposable Sections dashboard",
  );
} catch (error) {
  await proof
    ?.screenshot({
      path: resolve(".local/render-proof/native-editor-failure.png"),
    })
    .catch(() => undefined);
  throw error;
} finally {
  await browser.close();
}
