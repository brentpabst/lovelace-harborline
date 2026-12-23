/** Disposable HA's real Lovelace factory and no optional custom resources. */
import assert from "node:assert/strict";
import { realpath } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { chromium } from "playwright";

const origin = new URL(process.env.HARBORLINE_TEST_ORIGIN ?? "");
assert.equal(origin.hostname, "127.0.0.1");
assert.equal(origin.protocol, "http:");
assert(!origin.username && !origin.password);
const root = await realpath(resolve(".local"));
const storage = await realpath(resolve(process.env.HARBORLINE_STORAGE ?? ""));
assert(storage.startsWith(root + sep));
const dashboard = process.env.HARBORLINE_TEST_ROUTE ?? "";
assert.match(dashboard, /^[a-z0-9-]+$/);

const withMushroom = Boolean(process.env.HARBORLINE_TEST_MUSHROOM_MODULE);
const browser = await chromium.launch();
try {
  for (const [width, colorScheme] of [
    [390, "dark"],
    [1440, "light"],
  ] as const) {
    const context = await browser.newContext({
      storageState: storage,
      viewport: { width, height: 850 },
      colorScheme,
      hasTouch: width === 390,
      isMobile: width === 390,
    });
    const errors: string[] = [];
    const writes: string[] = [];
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin.origin) return route.abort();
      if (
        url.pathname.startsWith("/api/services/") &&
        !url.pathname.endsWith("/weather/get_forecasts")
      ) {
        writes.push(url.pathname);
        return route.abort();
      }
      return route.continue();
    });
    const page = await context.newPage();
    await page.routeWebSocket("**/*", (socket) => {
      if (new URL(socket.url()).host !== origin.host) {
        void socket.close();
        return;
      }
      const transport = socket.connectToServer();
      socket.onMessage((message) => {
        if (typeof message === "string") {
          const data = JSON.parse(message);
          if (
            data?.type === "call_service" &&
            (data.domain !== "weather" || data.service !== "get_forecasts")
          ) {
            writes.push(`${data.domain}/${data.service}`);
            return;
          }
        }
        transport.send(message);
      });
    });
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("response", (response) => {
      if (
        response.url().startsWith(origin.origin + "/local/harborline/") &&
        response.status() >= 400
      )
        errors.push(String(response.status()) + " " + response.url());
    });

    // Let HA register optional resources before composing the heading slots.
    await page.goto(new URL(`/${dashboard}/native-only`, origin).href);
    await page
      .locator("hui-heading-card")
      .getByText("No custom heading", { exact: true })
      .waitFor({ timeout: 45000 });
    if (withMushroom) {
      await page.waitForFunction(() =>
        Boolean(customElements.get("mushroom-entity-card")),
      );
    }

    for (const [view, name] of [
      ["north-room", "North Room"],
      ["south-room", "South Room"],
    ] as const) {
      const url = `/${dashboard}/${view}`;
      await page
        .getByRole("tab", { name, exact: true })
        .or(page.locator(`a[href="${url}"]`))
        .filter({ visible: true })
        .first()
        .click();
      await page.waitForURL((current) => current.pathname === url);
      const heading = page.locator("harborline-page-heading").first();
      await heading
        .getByRole("heading", { name: "Fixture Heading", exact: true })
        .waitFor({
          timeout: 45000,
        });
      const shouldUseMushroom = withMushroom && view === "south-room";
      const status = heading.locator('[data-heading-slot="status"]');
      if (shouldUseMushroom) {
        const card = status.locator("mushroom-entity-card");
        await card.waitFor({ timeout: 20000 }).catch(async (error: unknown) => {
          const children = await status.evaluate((slot) =>
            [...slot.querySelectorAll("*")].map((child) => child.localName),
          );
          throw new Error("Registered Mushroom did not mount: " + children, {
            cause: error,
          });
        });
        await card
          .getByText("Mushroom status", { exact: true })
          .waitFor({ timeout: 20000 });
        assert.equal(await status.locator("hui-tile-card").count(), 0);
      } else {
        await status
          .locator("hui-tile-card")
          .getByText(
            view === "north-room" ? "Native status" : "Native fallback",
            { exact: true },
          )
          .waitFor({ timeout: 20000 });
      }
      const action = heading.locator(
        '[data-heading-slot="actions"] hui-button-card',
      );
      await action.getByText("Readings", { exact: true }).waitFor();
      assert.equal(
        await page.evaluate(() => !!customElements.get("harborline-page")),
        false,
      );
      assert.equal(
        await page.evaluate(() => !!customElements.get("mushroom-entity-card")),
        withMushroom,
      );
      assert.equal(
        await page.evaluate(() => !!customElements.get("weather-radar-card")),
        false,
      );

      if (view === "south-room") {
        const radar = page.locator("harborline-page-heading").nth(1);
        await radar
          .getByRole("heading", { name: "Optional radar", exact: true })
          .waitFor();
        const radarStatus = radar.locator('[data-heading-slot="status"]');
        await radarStatus
          .getByText("Radar unavailable", { exact: true })
          .waitFor();
        assert.equal(await radarStatus.locator("hui-tile-card").count(), 0);
        assert.equal(
          await radar.locator('[data-heading-slot="actions"]').isHidden(),
          true,
        );
        await page
          .locator("hui-weather-forecast-card")
          .getByText("Fixture forecast", { exact: true })
          .waitFor({ timeout: 20000 });
      }
    }

    await page.goto(new URL(`/${dashboard}/native-only`, origin).href);
    await page
      .locator("hui-heading-card")
      .getByText("No custom heading", { exact: true })
      .waitFor({
        timeout: 45000,
      });
    assert.equal(await page.locator("harborline-page-heading").count(), 0);
    assert.deepEqual(errors, []);
    assert.deepEqual(writes, []);
    if (width === 1440 && !withMushroom) {
      await page.evaluate(async () => {
        const app = document.querySelector("home-assistant") as HTMLElement & {
          hass: { callWS(args: object): Promise<unknown> };
        };
        await app.hass.callWS({
          type: "lovelace/dashboards/create",
          url_path: "header-editor-fixture",
          title: "Header editor fixture",
          require_admin: false,
          show_in_sidebar: false,
        });
        await app.hass.callWS({
          type: "lovelace/config/save",
          url_path: "header-editor-fixture",
          config: {
            title: "Header editor fixture",
            views: [
              {
                title: "Editor",
                path: "editor",
                cards: [
                  {
                    type: "custom:harborline-page-heading",
                    title: "Before visual edit",
                    subtitle: "YAML owned",
                    status_items: [
                      {
                        entity: "sensor.harborline_example_station_temperature",
                        presentation: "value",
                        label: "Temperature",
                      },
                    ],
                    slots: {
                      status: {
                        type: "custom:mushroom-entity-card",
                        entity: "sensor.harborline_example_station_temperature",
                      },
                    },
                    fallbacks: { status: { label: "YAML fallback" } },
                  },
                ],
              },
            ],
          },
        });
      });
      await page.goto(
        new URL("/header-editor-fixture/editor?edit=1", origin).href,
      );
      await page
        .getByRole("heading", { name: "Before visual edit", exact: true })
        .waitFor();
      await page
        .getByRole("button", { name: "Edit", exact: true })
        .last()
        .click();
      const title = page.getByRole("textbox", { name: "Title", exact: true });
      await title.fill("After visual edit");
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await page.goto(new URL("/header-editor-fixture/editor", origin).href);
      await page
        .getByRole("heading", { name: "After visual edit", exact: true })
        .waitFor();
      await page.getByText("YAML fallback", { exact: true }).waitFor();
      await page.getByText("YAML owned", { exact: true }).waitFor();
      const saved = await page.evaluate(async () => {
        const app = document.querySelector("home-assistant") as HTMLElement & {
          hass: {
            callWS(args: object): Promise<{ views: { cards: object[] }[] }>;
          };
        };
        return (
          await app.hass.callWS({
            type: "lovelace/config",
            url_path: "header-editor-fixture",
          })
        ).views[0].cards[0];
      });
      assert.deepEqual(saved, {
        type: "custom:harborline-page-heading",
        title: "After visual edit",
        subtitle: "YAML owned",
        status_items: [
          {
            entity: "sensor.harborline_example_station_temperature",
            presentation: "value",
            label: "Temperature",
          },
        ],
        slots: {
          status: {
            type: "custom:mushroom-entity-card",
            entity: "sensor.harborline_example_station_temperature",
          },
        },
        fallbacks: { status: { label: "YAML fallback" } },
      });

      await page.goto(
        new URL("/header-editor-fixture/editor?edit=1", origin).href,
      );
      await page
        .getByRole("button", { name: "Add card", exact: true })
        .first()
        .click();
      await page.getByText("By card", { exact: true }).click();
      const picker = page.locator("hui-card-picker");
      await picker
        .locator("ha-input-search input, ha-textfield input, input")
        .first()
        .fill("Harborline Page Heading");
      await picker
        .getByRole("button", { name: "Harborline Page Heading", exact: true })
        .click();

      const editor = page.locator("hui-dialog-edit-card");
      await editor
        .locator("ha-form ha-selector-text input")
        .first()
        .fill("Added from picker");
      await editor.getByRole("button", { name: "Save", exact: true }).click();
      await editor
        .locator("wa-dialog dialog[open]")
        .waitFor({ state: "hidden" });
      await page.goto(new URL("/header-editor-fixture/editor", origin).href);
      await page
        .getByRole("heading", { name: "Added from picker", exact: true })
        .waitFor();
      await page
        .getByRole("heading", { name: "After visual edit", exact: true })
        .waitFor();
      await page.getByText("YAML fallback", { exact: true }).waitFor();
      console.log(
        "PASS native Header picker add and Title edit/save/reopen with nested YAML preserved",
      );
    }
    await context.close();
    console.log(
      "PASS disposable HA header and independent forecast",
      width,
      colorScheme,
    );
  }
} finally {
  await browser.close();
}
