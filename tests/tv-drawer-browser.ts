import assert from "node:assert/strict";
import type { Browser } from "playwright";
import type { HomeAssistant, LovelaceCard } from "../src/types.js";
const { encodeTvSourceKey } = await import(
  new URL("../dist/features/tv-capabilities.mjs", import.meta.url).href
);

/** Drawer source buttons and sound-mode select issue real media_player services. */
export async function checkTvDrawer(browser: Browser, url: URL) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 900 },
    colorScheme: "light",
    hasTouch: true,
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.goto(url.href);
    await page.waitForFunction(() => !!customElements.get("harborline-tv"));
    const hostile = 'Input & "special"<>';
    const sourceKey = encodeTvSourceKey(hostile);
    const services = await page.evaluate(async (expectedSourceKey) => {
      const entity = "media_player.fixture_tv";
      const hostile = 'Input & "special"<>';
      const states: HomeAssistant["states"] = {
        [entity]: {
          state: "on",
          attributes: {
            friendly_name: "Fixture TV",
            source: "HDMI 1",
            source_list: ["HDMI 1", hostile],
            sound_mode_list: ["Standard", "Movie"],
            sound_mode: "Standard",
            supported_features: 128 + 256 + 2048 + 65536,
          },
        },
      };
      const calls: {
        domain: string;
        service: string;
        data: Record<string, unknown>;
      }[] = [];
      const hass: HomeAssistant = {
        states,
        entities: {
          [entity]: { entity_id: entity, device_id: "device_tv" },
        },
        themes: { darkMode: false },
        callService: async <T = unknown>(
          domain: string,
          service: string,
          data?: object,
        ) => {
          calls.push({
            domain,
            service,
            data: { ...(data as Record<string, unknown>) },
          });
          return undefined as T;
        },
      };
      const card = document.createElement("harborline-tv") as LovelaceCard & {
        activate(action: string): void;
        shadowRoot: ShadowRoot;
      };
      card.setConfig({ entity, show_details: true });
      card.hass = hass;
      (document.querySelector("main") ?? document.body).append(card);
      await customElements.whenDefined("harborline-tv");
      await new Promise((resolve) =>
        requestAnimationFrame(() => resolve(null)),
      );
      card.activate("tv-details");
      await new Promise((resolve) =>
        requestAnimationFrame(() => resolve(null)),
      );
      const dialog = card.shadowRoot.querySelector("dialog");
      if (!dialog) return { error: "missing-dialog", calls, injection: false };
      const sourceBtn = dialog.querySelector<HTMLButtonElement>(
        `button[data-action="${expectedSourceKey}"]`,
      );
      if (!sourceBtn)
        return { error: "missing-source-button", calls, injection: false };
      sourceBtn.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
      const sound = dialog.querySelector<HTMLSelectElement>(
        "select[data-tv-sound]",
      );
      if (!sound)
        return { error: "missing-sound-select", calls, injection: false };
      sound.value = "Movie";
      sound.dispatchEvent(new Event("change", { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
      return {
        calls,
        injection:
          dialog.querySelector("img[alt]") !== null ||
          dialog.innerHTML.includes("onerror="),
      };
    }, sourceKey);
    assert.equal(services.error, undefined, String(services.error));
    assert.equal(services.injection, false, "Drawer markup must stay intact");
    assert.equal(services.calls.length, 2);
    assert.deepEqual(services.calls[0], {
      domain: "media_player",
      service: "select_source",
      data: { source: 'Input & "special"<>' },
    });
    assert.deepEqual(services.calls[1], {
      domain: "media_player",
      service: "select_sound_mode",
      data: { sound_mode: "Movie" },
    });
    assert.equal(errors.length, 0, errors.join("; "));
  } finally {
    await page.close();
  }
}
