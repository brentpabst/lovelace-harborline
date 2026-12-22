/** Verify only one packaged artifact is available, without the suite or a theme. */
import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { unzipSync } from "fflate";
import { chromium } from "playwright";
import type { Browser } from "playwright";
import {
  currentWeatherArtifact,
  weatherArtifacts,
} from "../scripts/package-card.ts";
import type { HomeAssistant, LovelaceCard } from "../src/types.js";

const fixtures = new Map(
  await Promise.all(
    weatherArtifacts.map(
      async (artifact) =>
        [
          artifact.tag,
          {
            artifact,
            archive: unzipSync(await readFile("release/" + artifact.file)),
          },
        ] as const,
    ),
  ),
);
const server = createServer((request, response) => {
  const [key, ...segments] = new URL(
    request.url ?? "/",
    "http://localhost",
  ).pathname
    .split("/")
    .slice(1);
  const fixture = fixtures.get(key as (typeof weatherArtifacts)[number]["tag"]);
  if (!fixture) {
    response.writeHead(404).end();
    return;
  }
  const { artifact, archive } = fixture;
  const path = segments.join("/");
  if (!path) {
    response.setHeader("Content-Type", "text/html");
    response.end(
      `<!doctype html><meta name="viewport" content="width=device-width"><main></main><script type="module" src="./${artifact.entry}"></script>`,
    );
    return;
  }
  const bytes = Object.hasOwn(archive, path) ? archive[path] : undefined;
  if (!bytes) {
    response.writeHead(404).end();
    return;
  }
  response.setHeader(
    "Content-Type",
    path.endsWith(".css") ? "text/css" : "text/javascript",
  );
  response.end(bytes);
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert(address && typeof address === "object");
const origin = "http://127.0.0.1:" + address.port;
let browser: Browser | undefined;
try {
  browser = await chromium.launch({
    executablePath: process.env.HARBORLINE_CHROMIUM || undefined,
  });
  for (const artifact of weatherArtifacts) {
    for (const colorScheme of ["light", "dark"] as const) {
      const page = await browser.newPage({
        viewport: { width: colorScheme === "dark" ? 390 : 1366, height: 850 },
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
        const registry = customElements.define.bind(customElements);
        const names: string[] = [];
        Object.defineProperty(window, "registeredByFixture", { value: names });
        customElements.define = (name, implementation, options) => {
          registry(name, implementation, options);
          names.push(name);
        };
      });
      await page.goto(origin + "/" + artifact.tag + "/");
      await page.waitForFunction(
        (tag) => Boolean(customElements.get(tag)),
        artifact.tag,
      );
      const registered = await page.evaluate(
        () =>
          (window as unknown as { registeredByFixture: string[] })
            .registeredByFixture,
      );
      assert.deepEqual(registered, [artifact.tag]);
      const isCurrent = artifact === currentWeatherArtifact;
      if (isCurrent) {
        const editor = await page.evaluate((tag) => {
          const ctor = customElements.get(tag) as CustomElementConstructor & {
            getConfigElement?: () => HTMLElement;
          };
          return ctor.getConfigElement?.().localName;
        }, artifact.tag);
        assert.equal(editor, artifact.tag + "-editor");
      }
      await page.evaluate(
        ({ tag, dark }) => {
          const card = document.createElement(tag) as LovelaceCard;
          const id = "weather.harborline_example_weather";
          card.setConfig(
            Object.freeze({
              entity: id,
              ambient_motion: false,
              title: "Current weather fixture",
            }),
          );
          const states = Object.freeze({
            [id]: Object.freeze({
              state: "sunny",
              attributes: Object.freeze({
                temperature: 20,
                temperature_unit: "°C",
              }),
            }),
          });
          const hass: HomeAssistant = {
            states,
            themes: { darkMode: dark },
            config: { time_zone: "UTC", unit_system: { temperature: "°C" } },
            callApi: async <T>() => ({}) as T,
            callWS: async <T>() => ({}) as T,
            callService: async () => {
              throw Error("Device operation is outside this fixture");
            },
          };
          card.hass = Object.freeze(hass);
          document.querySelector("main")?.append(card);
        },
        { tag: artifact.tag, dark: colorScheme === "dark" },
      );
      const temp = page.locator(isCurrent ? ".wx-now .temp" : ".wx-main-temp");
      await temp.waitFor({ state: "visible" });
      assert.equal(Number.parseFloat(await temp.innerText()), 20);
      if (isCurrent) {
        const trigger = page.getByRole("button", {
          name: "Weather details",
          exact: true,
        });
        await trigger.click();
        const dialog = page.getByRole("dialog");
        await dialog.waitFor({ state: "visible" });
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden" });
      }
      assert.deepEqual(errors, [], artifact.tag + " " + colorScheme);
      await page.close();
      console.log("PASS standalone artifact", artifact.tag, colorScheme);
    }
  }
} finally {
  await browser?.close();
  await new Promise<void>((done, fail) =>
    server.close((error) => (error ? fail(error) : done())),
  );
}
