/** Real HA visual editor, selectors and storage with fictional display registry
 * rows behind the standard loopback WebSocket protocol. No device services. */
import assert from "node:assert/strict";
import { realpath } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { chromium, type Locator, type Page } from "playwright";
import {
  deviceFixtures,
  fixtureDeviceRegistry,
  fixtureEntityRegistry,
  fixtureDeviceStates,
  representativeEntity,
  type DeviceFixtureGroup,
} from "./ha-device-fixture.ts";
import {
  type DeviceEditorCase,
  deviceEditorCases,
} from "./device-editor-cases.ts";
import {
  nativeSuite,
  selectDeviceCases,
  isDeviceShard,
} from "./native-suite.ts";
import { writeFile } from "node:fs/promises";

type Config = Record<string, unknown>;
type Choice = { field: string; label: string; value: string };
const fieldName = (item: DeviceEditorCase) => item.deviceField ?? "device";
const suite = nativeSuite(process.env.HARBORLINE_NATIVE_SUITE);
const cases = selectDeviceCases(suite, deviceEditorCases);

type FormSchema = { name: string; title?: string; selector?: object };
type NativeForm = HTMLElement & { schema?: FormSchema[] };

let mark = 0;
async function field(form: Locator, name: string) {
  const marker = "fixture-device-field-" + ++mark;
  await form.waitFor({ state: "visible" });
  const schema = await form.evaluate(
    (value, { name, marker }) => {
      const node = value as NativeForm;
      const item = node.schema?.find((candidate) => candidate.name === name);
      if (!item) return;
      const children = [
        ...(node.shadowRoot?.querySelector(".root")?.children ?? []),
      ];
      const control = children.find((child) => {
        const selector = child as HTMLElement & {
          schema?: FormSchema;
          name?: string;
        };
        return selector.schema?.name === name || selector.name === name;
      });
      if (!control) return;
      control.setAttribute("data-fixture-device-field", marker);
      return item;
    },
    { name, marker },
  );
  assert(schema, "Native schema/field missing: " + name);
  return {
    ui: form.locator('[data-fixture-device-field="' + marker + '"]'),
    schema,
  };
}

async function through(form: Locator, path: readonly string[]) {
  let current = form;
  for (const name of path) {
    const section = await field(current, name);
    assert(section.schema.title, "Native expandable missing: " + name);
    let child = section.ui.locator("ha-form").first();
    if (!(await child.isVisible())) {
      await section.ui
        .getByText(section.schema.title, { exact: true })
        .first()
        .click();
      child = section.ui.locator("ha-form").first();
    }
    await child.waitFor({ state: "visible" });
    current = child;
  }
  return current;
}

// The shared editor describes effective matches without writing IDs to YAML.
async function checkAssignment(
  editor: Locator,
  owner: { id: string },
  proof: string,
) {
  const dashboardStatus = editor.getByRole("list", {
    name: "Device assignments",
    exact: true,
  });
  const candidateIds = fixtureEntityRegistry
    .filter((row) => row.di === owner.id)
    .map((row) => row.ei);
  const assignment = candidateIds.flatMap((id) => [
    id,
    String(fixtureDeviceStates[id].attributes.friendly_name),
  ]);
  await dashboardStatus.waitFor({ state: "visible", timeout: 5000 });
  await waitUntil(
    async () => {
      const copy = await dashboardStatus.textContent();
      return assignment.some((name) => (copy ?? "").includes(name));
    },
    true,
    proof + " must preview the selected device",
  );
}
async function checkCompanionRain(
  editor: Locator,
  side: number,
  proof: string,
) {
  const owner = deviceFixtures["weather-status"][side];
  const entity = fixtureEntityRegistry.find(
    (row) => row.di === owner.id && row.tk === "is_raining",
  )!;
  const friendly = String(
    fixtureDeviceStates[entity.ei].attributes.friendly_name,
  );
  await waitUntil(
    async () =>
      (
        (await editor
          .getByRole("list", { name: "Device assignments", exact: true })
          .textContent()) ?? ""
      ).includes(friendly),
    true,
    proof + ": verified companion rain status",
  );
}
const selectorValue = (selector: Locator) =>
  selector.evaluate((node) => (node as HTMLElement & { value: unknown }).value);

async function waitUntil<T>(
  read: () => Promise<T>,
  expected: T,
  proof: string,
) {
  // Native HA Device Picker dispatches the selected value during its
  // close animation. Wait for the exact value, not merely a hidden search.
  const deadline = Date.now() + 5000;
  let observed = await read();
  while (!Object.is(observed, expected) && Date.now() < deadline) {
    await delay(40);
    observed = await read();
  }
  assert.equal(observed, expected, proof);
}

async function choose(form: Locator, choice: Choice) {
  const native = (await field(form, choice.field)).ui.locator(
    "ha-selector-select",
  );
  await native.getByText(choice.label, { exact: true }).first().click();
  await waitUntil(
    () => selectorValue(native),
    choice.value,
    "Selected " + choice.field,
  );
}

async function chooseDevice(
  form: Locator,
  key: string,
  owner: { id: string; name: string },
) {
  const control = (await field(form, key)).ui.locator("ha-selector-device");
  const generic = control.locator("ha-generic-picker");
  await generic.evaluate((element) => {
    element.removeAttribute("data-fixture-picker-opened");
    element.addEventListener(
      "picker-opened",
      () => element.setAttribute("data-fixture-picker-opened", ""),
      { once: true },
    );
  });
  await control.locator("ha-device-picker").click();
  await control
    .locator("ha-generic-picker[data-fixture-picker-opened]")
    .waitFor({ state: "attached" });
  const picker = generic.locator("ha-picker-combo-box");
  const search = picker.locator("input:visible").last();
  await search.fill(owner.name);
  // HA search can rank a partial match above the exact name. Click the
  // verified native option itself after the popover has fully opened.
  const option = picker
    .locator("ha-list-item-option:visible")
    .filter({ hasText: owner.name });
  await waitUntil(
    () => selectorValue(option),
    owner.id,
    "Exact device result " + owner.name,
  );
  await option.click();
  await search.waitFor({ state: "hidden" });
  await waitUntil(
    () => selectorValue(control),
    owner.id,
    "Selected device " + owner.name,
  );
}

async function rowForm(
  page: Page,
  root: Locator,
  path: readonly string[],
  edit: boolean,
) {
  const form = await through(root, path.slice(0, -1));
  const object = (await field(form, path.at(-1)!)).ui.locator(
    "ha-selector-object",
  );
  const action = edit ? "Edit" : "Add";
  await object
    .getByRole("button", { name: new RegExp("^" + action + "(?: |$)", "i") })
    .last()
    .click();
  const row = page.locator("dialog-form").last();
  await row.locator("ha-form").first().waitFor({ state: "visible" });
  return { row, form: row.locator("ha-form").first() };
}

function fromConfig(config: unknown, path: readonly string[]): unknown {
  return path.reduce<unknown>(
    (value, part) =>
      value && typeof value === "object" ? (value as Config)[part] : undefined,
    config,
  );
}

const origin = new URL(process.env.HARBORLINE_TEST_ORIGIN ?? "");
assert(origin.protocol === "http:" && origin.hostname === "127.0.0.1");
assert(process.env.HARBORLINE_DISPOSABLE_HA === "1");
const storage = await realpath(process.env.HARBORLINE_STORAGE ?? "");
assert(storage.startsWith((await realpath(resolve(".local"))) + sep));
const route = "harborline-device-editor-test";
const nativePalette =
  process.env.HARBORLINE_VERIFY_THEME === "1" ? "Harborline" : undefined;
const browser = await chromium.launch({
  executablePath: process.env.HARBORLINE_CHROMIUM || undefined,
});
let proof: Page | undefined;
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
  page.setDefaultTimeout(22_000);
  const serviceCalls: string[] = [];
  // Only exact, intentionally requested fixture commands may receive
  // a mocked response; no service request ever reaches the HA server.
  type MockCommand = { domain: string; service: string; entity: string };
  let expectedCommand: MockCommand | undefined;
  const mockedCommands: MockCommand[] = [];
  const dockedDevice = deviceFixtures.vacuum[1].id;
  const fixtureRole = (device: string, key: string) => {
    const row = fixtureEntityRegistry.find(
      ({ di, tk }) => di === device && tk === key,
    );
    assert(row, "Missing fictional vacuum registry role: " + key);
    return row.ei;
  };
  const fixtureVacuum = fixtureRole(dockedDevice, "vacuum");
  const fixtureWash = fixtureRole(dockedDevice, "station_action_wash_mop");
  const testVacuumControls = cases.some(({ item }) => item.group === "vacuum");

  const registryRequests = new Set<string>();
  await page.routeWebSocket("**/*", (socket) => {
    if (new URL(socket.url()).host !== origin.host) {
      socket.close();
      return;
    }
    const server = socket.connectToServer();
    const queries = new Map<number, string>();
    socket.onMessage((message) => {
      if (typeof message === "string") {
        const req = JSON.parse(message);
        if (req.type === "call_service") {
          const command = {
            domain: String(req.domain),
            service: String(req.service),
            entity: req.target?.entity_id ?? req.service_data?.entity_id,
          };
          if (
            expectedCommand &&
            command.domain === expectedCommand.domain &&
            command.service === expectedCommand.service &&
            command.entity === expectedCommand.entity
          ) {
            mockedCommands.push(command);
            expectedCommand = undefined;
            socket.send(
              JSON.stringify({
                id: req.id,
                type: "result",
                success: true,
                result: {
                  context: {
                    id: "00000000000000000000000000",
                    parent_id: null,
                    user_id: null,
                  },
                  response: null,
                },
              }),
            );
          } else {
            serviceCalls.push(String(req.domain));
            console.error(
              "Unexpected intercepted native fixture command",
              JSON.stringify(command),
            );
          }
          return;
        }
        if (
          [
            "config/device_registry/list",
            "config/entity_registry/list_for_display",
          ].includes(req.type)
        )
          queries.set(req.id, req.type);
      }
      server.send(message);
    });
    server.onMessage((message) => {
      if (typeof message === "string") {
        let parsed: unknown;
        try {
          parsed = JSON.parse(message);
        } catch {
          socket.send(message);
          return;
        }
        const transform = (input: unknown) => {
          if (!input || typeof input !== "object") return input;
          const raw = input as {
            id?: number;
            type?: string;
            success?: boolean;
            result?: unknown;
          };
          if (typeof raw.id !== "number") return raw;
          const type = queries.get(raw.id);
          if (!type || raw.type !== "result" || !raw.success) return raw;
          queries.delete(raw.id);
          registryRequests.add(type);
          if (type === "config/device_registry/list")
            return {
              ...raw,
              result: [
                ...(Array.isArray(raw.result) ? raw.result : []),
                ...fixtureDeviceRegistry,
              ],
            };
          const response = raw.result as { entities: unknown[] };
          return {
            ...raw,
            result: {
              ...response,
              entities: [...response.entities, ...fixtureEntityRegistry],
            },
          };
        };
        socket.send(
          JSON.stringify(
            Array.isArray(parsed) ? parsed.map(transform) : transform(parsed),
          ),
        );
      } else socket.send(message);
    });
  });

  await page.goto(new URL("/lovelace-harborline/home", origin).href);
  await page.waitForFunction(() => {
    const app = document.querySelector("home-assistant") as HTMLElement & {
      hass?: { devices?: Record<string, { name: string }> };
    };
    return Object.values(app?.hass?.devices ?? {}).some(
      ({ name }) => name === "Fixture division station 1",
    );
  });
  assert.equal(
    registryRequests.size,
    2,
    "Both native registry feeds were used",
  );
  const publicNames = await page.evaluate(() => {
    const cards =
      (
        window as Window & {
          customCards?: Array<{ type: string; name: string }>;
        }
      ).customCards ?? [];
    return Object.fromEntries(cards.map((card) => [card.type, card.name]));
  });
  const views: Config[] = cases.map(({ item, index }) => ({
    type: "sections",
    title: "Fictional device editor " + index,
    path: "device-" + index,
    ...(nativePalette ? { theme: nativePalette } : {}),
    sections: [
      {
        type: "grid",
        cards:
          item.config || !publicNames[item.tag]
            ? [{ type: "custom:" + item.tag, ...item.config }]
            : [{ type: "heading", heading: "Fictional device test" }],
      },
    ],
  }));
  if (testVacuumControls) {
    views.push({
      type: "sections",
      title: "Fictional vacuum controls",
      path: "vacuum-controls",
      ...(nativePalette ? { theme: nativePalette } : {}),
      sections: [
        {
          type: "grid",
          cards: [
            {
              type: "custom:harborline-appliances",
              title: "Vacuum fixture",
              kind: "vacuum",
              device: dockedDevice,
              vacuum_controls: {
                cleaning: true,
                empty_dustbin: fixtureRole(
                  dockedDevice,
                  "station_action_empty_dustbin",
                ),
                wash_mop: fixtureWash,
                dry_mop: fixtureRole(dockedDevice, "station_action_dry_mop"),
              },
            },
            {
              type: "custom:harborline-appliances",
              title: "Wrong-device fixture",
              kind: "vacuum",
              device: dockedDevice,
              vacuum_controls: {
                wash_mop: fixtureRole(
                  deviceFixtures.vacuum[0].id,
                  "station_action_wash_mop",
                ),
              },
            },
          ],
        },
      ],
    });
  }
  await page.evaluate(
    async ({ route, views }) => {
      const app = document.querySelector("home-assistant") as HTMLElement & {
        hass: { callWS: (message: Config) => Promise<unknown> };
      };
      await app.hass.callWS({
        type: "lovelace/dashboards/create",
        url_path: route,
        title: "Fictional device-first editors",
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

  const completed: number[] = [];
  for (const { index, item } of cases) {
    const testLabel =
      item.tag +
      (item.choice ? " " + item.choice.value : "") +
      " " +
      item.group +
      (item.rowPath ? " " + item.rowPath.join(".") : "");
    console.log("Testing device picker:", testLabel);
    const view = "device-" + index;
    const editUrl = new URL("/" + route + "/" + view + "?edit=1", origin).href;
    await page.setViewportSize({ width: 1366, height: 890 });
    await page.emulateMedia({ colorScheme: index % 2 ? "dark" : "light" });
    await page.goto(editUrl);
    const section = page.locator("hui-grid-section");
    const openExisting = () =>
      section
        .getByRole("button", { name: "Edit card", exact: true })
        .last()
        .press("Space");
    if (item.config || !publicNames[item.tag]) {
      await openExisting();
    } else {
      await section
        .getByRole("button", { name: "Add card", exact: true })
        .click();
      await page.getByText("By card", { exact: true }).click();
      const picker = page.locator("hui-card-picker");
      const label = publicNames[item.tag];
      await picker
        .locator("ha-input-search input, ha-textfield input, input")
        .first()
        .fill(label);
      await picker.getByRole("button", { name: label, exact: true }).click();
    }
    const editor = page.locator("hui-dialog-edit-card");
    const dialog = editor.locator("wa-dialog dialog[open]");
    const root = editor.locator("ha-form").first();
    const save = async () => {
      await editor.getByRole("button", { name: "Save", exact: true }).click();
      await dialog.waitFor({ state: "hidden" });
    };
    const assertSaved = async (
      owner: { id: string },
      group: DeviceFixtureGroup,
      choice?: Choice,
    ) => {
      const saved = await page.evaluate(
        async ({ route, view, tag }) => {
          const app = document.querySelector(
            "home-assistant",
          ) as HTMLElement & {
            hass: {
              callWS: (message: Config) => Promise<{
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
          return result.views
            .find((item) => item.path === view)
            ?.sections.flatMap((section) => section.cards)
            .find((card) => card.type === "custom:" + tag);
        },
        { route, view, tag: item.tag },
      );
      assert(saved, testLabel + " not persisted by HA");
      if (choice)
        assert.equal(
          saved[choice.field],
          choice.value,
          testLabel + " variant persisted",
        );
      const value = item.rowPath
        ? (fromConfig(saved, item.rowPath) as Config[])?.at(-1)?.[
            fieldName(item)
          ]
        : fromConfig(
            saved,
            item.deviceConfigPath ?? item.devicePath ?? [fieldName(item)],
          );
      assert.equal(value, owner.id, testLabel + " saved the chosen device");
      for (const entity of [
        ...representativeEntity[item.group],
        ...representativeEntity[group],
        ...(item.tag === "harborline-weather-rain"
          ? representativeEntity["weather-status"]
          : []),
      ])
        assert(
          !JSON.stringify(saved).includes(entity),
          "Auto entity leaked into saved config: " + testLabel,
        );
    };
    await dialog.waitFor({ state: "visible" });
    if (item.choice) {
      const ordered = await root.evaluate(
        (form) => (form as NativeForm).schema?.map((node) => node.name) ?? [],
      );
      assert(
        ordered.indexOf(item.choice.field) >= 0 &&
          ordered.indexOf(item.choice.field) < ordered.indexOf(fieldName(item)),
        "Type must precede device: " + testLabel,
      );
      await choose(root, item.choice);
    }
    if (item.rowPath) {
      const add = await rowForm(page, root, item.rowPath, false);
      if (item.roleLabel)
        await choose(add.form, {
          field: "role",
          label: item.roleLabel,
          value: item.roleLabel.toLowerCase(),
        });
      await chooseDevice(
        add.form,
        fieldName(item),
        deviceFixtures[item.group][0],
      );
      // Cameras also offer Add inside the detection list. Submit the row
      // through HA's actual dialog footer, not the nested list action.
      await add.row
        .locator('ha-dialog-footer ha-button[slot="primaryAction"]')
        .getByRole("button", { name: "Add", exact: true })
        .click();
      await add.form.waitFor({ state: "hidden" });
    } else {
      const path = item.devicePath ?? [fieldName(item)];
      await chooseDevice(
        await through(root, path.slice(0, -1)),
        path.at(-1)!,
        deviceFixtures[item.group][0],
      );
    }
    await checkAssignment(editor, deviceFixtures[item.group][0], testLabel);
    if (item.tag === "harborline-weather-rain")
      await checkCompanionRain(editor, 0, testLabel);
    await save();
    await assertSaved(deviceFixtures[item.group][0], item.group, item.choice);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: index % 2 ? "light" : "dark" });
    await page.goto(editUrl);
    await openExisting();
    await dialog.waitFor({ state: "visible" });
    if (item.switchTo) await choose(root, item.switchTo.choice);
    const group = item.switchTo?.group ?? item.group;
    const second = deviceFixtures[group][1];
    if (item.rowPath) {
      const edit = await rowForm(page, root, item.rowPath, true);
      assert.equal(
        await selectorValue(
          (await field(edit.form, fieldName(item))).ui.locator(
            "ha-selector-device",
          ),
        ),
        deviceFixtures[item.group][0].id,
      );
      await chooseDevice(edit.form, fieldName(item), second);
      await edit.row
        .getByRole("button", { name: "Save", exact: true })
        .filter({ visible: true })
        .click();
      await edit.form.waitFor({ state: "hidden" });
    } else {
      const path = item.devicePath ?? [fieldName(item)];
      const container = await through(root, path.slice(0, -1));
      if (!item.switchTo)
        assert.equal(
          await selectorValue(
            (await field(container, path.at(-1)!)).ui.locator(
              "ha-selector-device",
            ),
          ),
          deviceFixtures[item.group][0].id,
        );
      await chooseDevice(container, path.at(-1)!, second);
    }
    await checkAssignment(editor, second, testLabel + " switched");
    if (item.tag === "harborline-weather-rain")
      await checkCompanionRain(editor, 1, testLabel);
    await save();
    await assertSaved(second, group, item.switchTo?.choice ?? item.choice);
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await page.reload();
    await page
      .locator("#view " + item.tag)
      .first()
      .waitFor({ state: "attached" });
    console.log("PASS native Device add/switch/save/reopen:", testLabel);
    completed.push(index);
  }
  assert.deepEqual(
    serviceCalls,
    [],
    "Device selection/editing must not call services",
  );
  if (testVacuumControls) {
    console.log("Testing opt-in vacuum drawer in native HA");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(new URL("/" + route + "/vacuum-controls", origin).href);
    const card = page
      .locator("#view harborline-appliances")
      .filter({ hasText: "Vacuum fixture" });
    await card.locator(".card-surface__trigger").click();
    const drawer = card.locator("dialog[open]");
    const tile = drawer.locator("hui-tile-card");
    await tile.waitFor({ state: "visible" });
    const commands = tile.locator(
      "hui-vacuum-commands-card-feature ha-control-button",
    );
    await commands.first().waitFor({ state: "visible" });
    const actualFixture = await page.evaluate((id) => {
      const app = document.querySelector("home-assistant") as HTMLElement & {
        hass?: {
          states?: Record<
            string,
            {
              state: string;
              attributes: {
                supported_features?: number;
                fan_speed_list?: string[];
              };
            }
          >;
        };
      };
      const source = app.hass?.states?.[id];
      return (
        source && {
          state: source.state,
          supported_features: source.attributes.supported_features,
          fan_speed_list: source.attributes.fan_speed_list,
        }
      );
    }, fixtureVacuum);
    console.log("Native vacuum fixture state:", JSON.stringify(actualFixture));
    assert.deepEqual(actualFixture, {
      state: "docked",
      supported_features: 29500,
      fan_speed_list: ["quiet", "normal", "high"],
    });
    assert.deepEqual(
      await commands.evaluateAll((nodes) =>
        nodes.map(
          (node) =>
            (node as HTMLElement & { entry?: { serviceName: string } }).entry
              ?.serviceName,
        ),
      ),
      ["start", "return_to_base"],
    );
    // HA 2026.12.3 pins frontend 20261125.7. Its canReturnHome()
    // permits docked, and disables only returning or unavailable.
    // https://github.com/home-assistant/frontend/blob/20261125.7/src/data/vacuum.ts
    assert.equal(
      await commands
        .last()
        .evaluate(
          (node) => (node as HTMLElement & { disabled?: boolean }).disabled,
        ),
      false,
      "Native HA return command remains enabled while docked",
    );
    const suction = tile.locator(
      "hui-vacuum-fan-speed-card-feature ha-control-select-menu",
    );
    await suction.waitFor({ state: "visible" });
    assert.deepEqual(
      await suction.evaluate((node) =>
        (
          node as HTMLElement & { options?: Array<{ value: string }> }
        ).options?.map((option) => option.value),
      ),
      ["quiet", "normal", "high"],
    );
    for (const label of ["Empty dustbin", "Wash mop", "Dry mop"])
      await drawer
        .getByRole("button", { name: label, exact: true })
        .waitFor({ state: "visible" });
    // Screenshot of the opted-in fixture, separate from read-only Wiki baselines.
    await page.screenshot({
      path: resolve(".local/render-proof/vacuum-native-controls-phone.png"),
    });
    expectedCommand = {
      domain: "vacuum",
      service: "start",
      entity: fixtureVacuum,
    };
    await commands.first().click();
    await waitUntil(
      async () => mockedCommands.length,
      1,
      "Native vacuum Start dispatch is intercepted for the selected device",
    );
    expectedCommand = {
      domain: "vacuum",
      service: "return_to_base",
      entity: fixtureVacuum,
    };
    await commands.last().click();
    await waitUntil(
      async () => mockedCommands.length,
      2,
      "Native vacuum Return to dock dispatch is intercepted for the selected device",
    );
    await drawer.getByRole("button", { name: "Wash mop", exact: true }).click();
    await drawer
      .getByRole("button", { name: "Confirm wash mop", exact: true })
      .waitFor({ state: "visible" });
    assert.equal(
      mockedCommands.length,
      2,
      "First dock click must not dispatch",
    );
    expectedCommand = {
      domain: "button",
      service: "press",
      entity: fixtureWash,
    };
    await drawer
      .getByRole("button", { name: "Confirm wash mop", exact: true })
      .click();
    await drawer
      .getByText("Request sent. Waiting for the station to update.", {
        exact: true,
      })
      .waitFor({ state: "visible" });
    assert.deepEqual(mockedCommands, [
      { domain: "vacuum", service: "start", entity: fixtureVacuum },
      { domain: "vacuum", service: "return_to_base", entity: fixtureVacuum },
      { domain: "button", service: "press", entity: fixtureWash },
    ]);
    await drawer
      .getByRole("button", { name: "Close appliance details" })
      .click();
    await drawer.waitFor({ state: "hidden" });
    const wrong = page
      .locator("#view harborline-appliances")
      .filter({ hasText: "Wrong-device fixture" });
    await wrong.locator(".card-surface__trigger").click();
    const wrongDrawer = wrong.locator("dialog[open]");
    await wrongDrawer
      .getByText("Reported readings", { exact: true })
      .waitFor({ state: "visible" });
    assert.equal(
      await wrongDrawer
        .getByRole("button", { name: "Wash mop", exact: true })
        .count(),
      0,
      "Wrong-device station button stays unavailable",
    );
    assert.equal(
      await wrongDrawer.locator("hui-tile-card").count(),
      0,
      "Cleaning controls remain explicitly opt-in",
    );
    await wrongDrawer
      .getByRole("button", { name: "Close appliance details" })
      .click();
    await wrongDrawer.waitFor({ state: "hidden" });
    await page.setViewportSize({ width: 1366, height: 890 });
    await page.emulateMedia({ colorScheme: "light" });
    await page.reload();
    await card.locator(".card-surface__trigger").click();
    await suction.waitFor({ state: "visible" });
    await drawer
      .getByRole("button", { name: "Wash mop", exact: true })
      .waitFor({ state: "visible" });
    await page.screenshot({
      path: resolve(".local/render-proof/vacuum-native-controls-desktop.png"),
    });
    console.log(
      "PASS native vacuum controls, exact mock dispatch and dock confirmation",
    );
  }
  assert.deepEqual(
    serviceCalls,
    [],
    "Unexpected service requests remain blocked",
  );
  assert.equal(expectedCommand, undefined, "No pending mock command");
  assert.deepEqual(
    completed,
    cases.map(({ index }) => index),
  );
  if (isDeviceShard(suite))
    await writeFile(
      resolve(".local/render-proof/device-editor-results.json"),
      JSON.stringify({ suite, completed }) + "\n",
    );
} catch (error) {
  await proof
    ?.screenshot({
      path: resolve(".local/render-proof/device-editor-failure.png"),
    })
    .catch(() => {});
  throw error;
} finally {
  await browser.close();
}
