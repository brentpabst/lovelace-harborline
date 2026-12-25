import assert from "node:assert/strict";
import { resolve } from "node:path";
import type { Page } from "playwright";
import { expectedPickerNames } from "./picker-contract.ts";
import { standaloneArtifacts } from "../scripts/package-card.ts";

export async function verifyNativePicker(page: Page, dashboardUrl: string) {
  assert(process.env.HARBORLINE_DISPOSABLE_HA === "1");
  const required = new Set(standaloneArtifacts.map(({ tag }) => tag));
  assert.equal(
    required.size,
    18,
    "Canonical native picker inventory has 18 types",
  );
  const themes =
    process.env.HARBORLINE_VERIFY_THEME === "1"
      ? ["default", "Harborline"]
      : ["default"];
  for (const theme of themes) {
    for (const [width, colorScheme] of [
      [1366, "light"],
      [1366, "dark"],
      [390, "light"],
      [390, "dark"],
    ] as const) {
      await page.setViewportSize({ width, height: 850 });
      await page.emulateMedia({ colorScheme });
      await page.goto(dashboardUrl + "?edit=1");
      await page.waitForFunction(() =>
        Boolean(
          (
            document.querySelector("home-assistant") as
              (HTMLElement & { hass?: object }) | null
          )?.hass,
        ),
      );
      await page.evaluate(
        ({ theme, dark }) => {
          document
            .querySelector("home-assistant")!
            .dispatchEvent(
              new CustomEvent("settheme", { detail: { theme, dark } }),
            );
        },
        { theme, dark: colorScheme === "dark" },
      );
      await page.waitForFunction(
        ({ theme, dark }) => {
          const root = document.querySelector(
            "home-assistant",
          ) as HTMLElement & {
            hass?: { themes?: { theme?: string; darkMode?: boolean } };
          };
          return (
            root.hass?.themes?.theme === theme &&
            root.hass.themes.darkMode === dark
          );
        },
        { theme, dark: colorScheme === "dark" },
      );
      // Suite resources load independent cards concurrently. A single earlier
      // scoreboard definition is not a readiness signal for the whole catalog.
      await page.waitForFunction(
        (tags) => {
          const registered =
            (window as Window & { customCards?: { type: string }[] })
              .customCards ?? [];
          return tags.every(
            (tag) =>
              customElements.get(tag) &&
              registered.some((entry) => entry.type === tag),
          );
        },
        [...required],
        { timeout: 30_000 },
      );
      const registry = await page.evaluate(() => {
        const host = window as typeof window & {
          customCards?: {
            type: string;
            name: string;
            description?: string;
            preview?: boolean;
          }[];
        };
        return (host.customCards ?? []).filter(({ type }) =>
          type.startsWith("harborline-"),
        );
      });
      assert.deepEqual(
        Object.fromEntries(registry.map((entry) => [entry.type, entry.name])),
        expectedPickerNames,
      );
      assert.equal(new Set(registry.map((entry) => entry.name)).size, 18);
      const registered = new Set(registry.map(({ type }) => type));
      assert.deepEqual(
        [...registered].sort(),
        [...required].sort(),
        "Picker exposes exactly the canonical component inventory",
      );
      assert.equal(
        registry.length,
        required.size,
        "One native picker entry per public component",
      );
      await page
        .locator("hui-grid-section")
        .getByRole("button", { name: "Add card", exact: true })
        .click();
      await page.getByText("By card", { exact: true }).click();
      const picker = page.locator("hui-card-picker");
      await picker
        .locator("ha-input-search input, ha-textfield input, input")
        .first()
        .fill("harborline");
      const unavailable: string[] = [];
      for (const entry of registry) {
        const control = picker.getByRole("button", {
          name: entry.name,
          exact: true,
        });
        await control.waitFor({ state: "visible" });
        const cell = control.locator("..");
        const content = cell.locator(".preview");
        assert(
          entry.description?.trim(),
          "Missing native description: " + entry.type,
        );
        if (entry.preview) {
          const preview = content.locator(entry.type);
          const shown = await preview
            .waitFor({ state: "visible", timeout: 2500 })
            .then(
              () => true,
              () => false,
            );
          if (!shown) {
            unavailable.push(
              entry.type + ": " + (await content.textContent())?.trim(),
            );
            continue;
          }
          if (entry.type === "harborline-header") {
            const fits = await preview.locator("h1").evaluate((heading) => {
              const range = document.createRange();
              range.selectNodeContents(heading);
              return (
                range.getBoundingClientRect().width <=
                heading.getBoundingClientRect().width + 2
              );
            });
            assert(fits, "Header title is clipped in the native picker");
          }
          assert.equal(
            await content.locator("hui-error-card").count(),
            0,
            entry.type,
          );
          assert(
            (await content.boundingBox())!.height > 4,
            "Blank native reference: " + entry.type,
          );
        } else {
          assert.equal(
            (await content.textContent())?.trim(),
            entry.description,
            entry.type,
          );
        }
        if (
          theme === "Harborline" &&
          width === 1366 &&
          colorScheme === "light"
        ) {
          await cell.screenshot({
            path: resolve(
              ".local/render-proof",
              `native-picker-tile-${entry.type}.png`,
            ),
            animations: "disabled",
          });
        }
        const realConfig = await control.evaluate(
          (button) =>
            (button as HTMLButtonElement & { config?: object }).config,
        );
        assert(
          realConfig,
          "Picker did not expose the real configuration: " + entry.type,
        );
        const json = JSON.stringify(realConfig);
        if (entry.type !== "harborline-security-cameras") {
          assert(
            !/harborline_example_/.test(json),
            "Fictitious stub binding: " + entry.type,
          );
        }
        assert(
          !/"preview(?:_data|_fixture)?":/.test(json),
          "Preview data leaked into configuration: " + entry.type,
        );
      }
      await picker.screenshot({
        path: resolve(
          ".local/render-proof",
          `native-picker-${theme.toLowerCase()}-${width}-${colorScheme}.png`,
        ),
        animations: "disabled",
      });
      assert.deepEqual(unavailable, [], "Blank/error native references");
      console.log(
        "PASS native Harborline picker",
        theme,
        width,
        colorScheme,
        registry.length,
        "public offerings",
      );
    }
  }
}
