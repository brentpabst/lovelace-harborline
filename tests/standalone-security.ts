/** Verify independent Security card resources with only fictional, unavailable devices. */
import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { unzipSync } from "fflate";
import { chromium } from "playwright";
import type { Browser } from "playwright";
import { activityArtifact, cameraArtifact } from "../scripts/package-card.ts";
import type { HomeAssistant, LovelaceCard } from "../src/types.js";

for (const artifact of [cameraArtifact, activityArtifact]) {
  const archive = unzipSync(await readFile("release/" + artifact.file));
  const server = createServer((request, response) => {
    const path = new URL(request.url ?? "/", "http://localhost").pathname.slice(
      1,
    );
    if (!path) {
      response.setHeader("Content-Type", "text/html");
      response.end(
        `<!doctype html><meta name="viewport" content="width=device-width"><main></main><script type="module" src="/${artifact.entry}"></script>`,
      );
      return;
    }
    if (!Object.hasOwn(archive, path)) {
      response.writeHead(404).end();
      return;
    }
    response.setHeader(
      "Content-Type",
      path.endsWith(".css") ? "text/css" : "text/javascript",
    );
    response.end(archive[path]);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address === "object");
  const origin = "http://127.0.0.1:" + address.port;
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({
      executablePath: process.env.HARBORLINE_CHROMIUM,
    });
    for (const [width, colorScheme] of [
      [390, "dark"],
      [1366, "light"],
    ] as const) {
      const page = await browser.newPage({
        viewport: { width, height: 850 },
        colorScheme,
      });
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("response", (r) => {
        if (r.status() >= 400) errors.push(r.status() + " " + r.url());
      });
      await page.route("**/*", (route) => {
        if (new URL(route.request().url()).origin === origin)
          return route.continue();
        errors.push("Non-local request: " + route.request().url());
        return route.abort();
      });
      await page.addInitScript(() => {
        const define = customElements.define.bind(customElements);
        const names: string[] = [];
        Object.defineProperty(window, "registeredByFixture", { value: names });
        customElements.define = (name, implementation, options) => {
          define(name, implementation, options);
          names.push(name);
        };
      });
      await page.goto(origin);
      await page.waitForFunction(
        (tag) => Boolean(customElements.get(tag)),
        artifact.tag,
      );
      assert.deepEqual(
        await page.evaluate(
          () =>
            (window as unknown as { registeredByFixture: string[] })
              .registeredByFixture,
        ),
        [artifact.tag],
      );
      const title = await page.evaluate(
        ({ tag, dark }) => {
          const card = document.createElement(tag) as LovelaceCard;
          const camera = "camera.harborline_example_offline";
          const door = "binary_sensor.harborline_example_contact";
          const isCamera = tag === "harborline-security-cameras";
          const title = isCamera
            ? "Standalone camera fixture"
            : "Standalone activity fixture";
          card.setConfig(
            Object.freeze(
              isCamera
                ? {
                    title,
                    cameras: Object.freeze([
                      Object.freeze({
                        entity: camera,
                        name: "Offline fixture camera",
                      }),
                    ]),
                  }
                : {
                    title,
                    sources: Object.freeze([
                      Object.freeze({
                        entity: door,
                        role: "door",
                        label: "Fixture door",
                      }),
                    ]),
                  },
            ),
          );
          const states = Object.freeze({
            [camera]: Object.freeze({
              state: "unavailable",
              attributes: Object.freeze({}),
            }),
            [door]: Object.freeze({
              state: "off",
              attributes: Object.freeze({}),
            }),
          });
          const hass: HomeAssistant = {
            states,
            themes: { darkMode: dark },
            config: { time_zone: "UTC" },
            callWS: async <T>(message: { type: string }) => {
              if (message.type !== "history/history_during_period")
                return {} as T;
              const now = Date.now();
              return {
                [door]: [
                  { s: "off", lc: new Date(now - 60_000).toISOString() },
                  { s: "on", lc: new Date(now - 30_000).toISOString() },
                ],
              } as T;
            },
            callService: async () => {
              throw Error("Device operation is outside this fixture");
            },
          };
          card.hass = Object.freeze(hass);
          document.querySelector("main")?.append(card);
          return title;
        },
        { tag: artifact.tag, dark: colorScheme === "dark" },
      );
      await page
        .getByText(title, { exact: true })
        .first()
        .waitFor({ state: "visible" });
      if (artifact === cameraArtifact) {
        await page
          .getByText("Camera unavailable", { exact: true })
          .waitFor({ state: "visible" });
        assert.equal(await page.locator("video").count(), 0);
      } else {
        const row = page.getByRole("button", { name: /Fixture door opened/i });
        await row.click();
        const drawer = page.getByRole("dialog", {
          name: "Fixture door opened",
        });
        await drawer.waitFor({ state: "visible" });
        await page.keyboard.press("Escape");
        await drawer.waitFor({ state: "hidden" });
      }
      assert.deepEqual(errors, []);
      await page.close();
      console.log(
        "PASS standalone Security artifact",
        artifact.tag,
        width,
        colorScheme,
      );
    }
  } finally {
    await browser?.close();
    await new Promise<void>((done, fail) =>
      server.close((error) => (error ? fail(error) : done())),
    );
  }
}
