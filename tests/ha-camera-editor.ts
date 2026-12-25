/** Native editor E2E for the fresh, loopback-only HA container. */
import assert from "node:assert/strict";
import { realpath } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { chromium } from "playwright";
import { verifyApplianceEditor } from "./ha-appliance-editor.ts";
import { verifyReadOnlyEditors } from "./ha-read-only-editors.ts";
import { verifyAllEditorForms } from "./ha-all-editor-forms.ts";
import { editorFormWorkers } from "./editor-form-cases.ts";
import { verifyParallelEditorForms } from "./ha-parallel-editor-forms.ts";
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
  if (editorFormWorkers(process.env.HARBORLINE_EDITOR_FORM_WORKERS) === 2)
    await verifyParallelEditorForms(browser, storage, origin);
  else await verifyAllEditorForms(page, origin);
  // Picker theme switching remains sequential and isolated from form workers.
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
  // Locate the actual card body field, not an ordinal object selector.
  // The optional wide presentation and drawer have independent YAML fields.
  async function nestedObject() {
    const root = embeddedEditor.locator("ha-form").first();
    const section = root
      .locator("ha-form-expandable")
      .filter({ hasText: "Optional embedded content" })
      .first();
    const embeddedForm = section.locator("ha-form").first();
    if (!(await embeddedForm.isVisible()))
      await section
        .getByText("Optional embedded content", { exact: true })
        .first()
        .click();
    await embeddedForm.waitFor({ state: "visible" });
    const embeddedCardField = await embeddedForm.evaluate((element) => {
      const form = element as HTMLElement & {
        schema?: Array<{ name: string }>;
      };
      if (!form.schema?.some((field) => field.name === "card")) return false;
      const controls = [
        ...(form.shadowRoot?.querySelector(".root")?.children ?? []),
      ];
      const control = controls.find((child) => {
        const field = child as HTMLElement & {
          schema?: { name: string };
          name?: string;
        };
        return field.schema?.name === "card" || field.name === "card";
      });
      if (!control) return false;
      control.setAttribute("data-fixture-embedded-card-field", "");
      return true;
    });
    assert(embeddedCardField, "Native embedded card schema field missing");
    return embeddedForm.locator(
      "[data-fixture-embedded-card-field] ha-selector-object",
    );
  }
  let nested = await nestedObject();
  const drawerSection = embeddedEditor
    .locator("ha-expansion-panel")
    .filter({ hasText: "Optional drawer" });
  const drawerToggle = drawerSection.getByText("Optional drawer", {
    exact: true,
  });
  const drawerObject = drawerSection.locator("ha-selector-object");
  async function drawerField(name: string) {
    // Locate the public native schema field, not an index that changes when a
    // new drawer option is inserted (e.g. the optional subtitle).
    const form = drawerSection.locator("ha-form").first();
    await form.waitFor({ state: "visible" });
    const marker = "drawer-editor-" + name;
    const found = await form.evaluate(
      (element, { name, marker }) => {
        const form = element as HTMLElement & {
          schema?: Array<{ name: string }>;
        };
        if (!form.schema?.some((field) => field.name === name)) return false;
        const children = [
          ...(form.shadowRoot?.querySelector(".root")?.children ?? []),
        ];
        const control = children.find((child) => {
          const field = child as HTMLElement & {
            schema?: { name: string };
            name?: string;
          };
          return field.schema?.name === name || field.name === name;
        });
        if (!control) return false;
        control.setAttribute("data-fixture-drawer-field", marker);
        return true;
      },
      { name, marker },
    );
    assert(found, "Required native drawer field missing: " + name);
    return form.locator('[data-fixture-drawer-field="' + marker + '"]');
  }
  const drawerTextField = async (name: string) =>
    (await drawerField(name)).locator("ha-selector-text input");
  const drawerIcon = "mdi:calendar";
  const drawerTextValues = {
    id: "fictional-editor-drawer",
    title: "Fixture editor details",
    subtitle: "Fixture drawer subtitle",
    trigger_label: "Open editor details",
  };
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
  for (const [name, value] of Object.entries(drawerTextValues))
    await (await drawerTextField(name)).fill(value);
  await (await drawerField("icon")).locator("ha-selector-icon").evaluate(
    (selector, value) =>
      selector.dispatchEvent(
        new CustomEvent("value-changed", {
          detail: { value },
          bubbles: true,
          composed: true,
        }),
      ),
    drawerIcon,
  );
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
  const launcher = wrapper.getByRole("button", {
    name: drawerTextValues.trigger_label,
    exact: true,
  });
  await launcher.locator('ha-icon[icon="' + drawerIcon + '"]').waitFor({
    state: "visible",
  });
  await launcher.click();
  const savedDrawer = wrapper.getByRole("dialog", {
    name: "Fixture editor details",
  });
  await savedDrawer
    .getByText(drawerMarkdown.content, { exact: true })
    .waitFor();
  await savedDrawer
    .getByText(drawerTextValues.subtitle, { exact: true })
    .waitFor({ state: "visible" });
  assert.equal(
    await savedDrawer.getAttribute("aria-describedby"),
    "harborline-configured-drawer-subtitle",
  );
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
  if (!(await drawerSection.locator("ha-form").first().isVisible()))
    await drawerToggle.click();
  for (const [name, value] of Object.entries(drawerTextValues))
    assert.equal(await (await drawerTextField(name)).inputValue(), value, name);
  assert.equal(
    await (
      await drawerField("icon")
    )
      .locator("ha-selector-icon")
      .evaluate((node) => (node as HTMLElement & { value: unknown }).value),
    drawerIcon,
    "Drawer icon must reopen with its authored value",
  );
  nested = await nestedObject();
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
