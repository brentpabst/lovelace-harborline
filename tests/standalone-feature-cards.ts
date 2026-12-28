/** Verify isolated card resources with fictional equipment and team scores. */
import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { unzipSync } from "fflate";
import { chromium } from "playwright";
import type { Browser } from "playwright";
import {
  activityArtifact,
  applianceArtifact,
  cameraArtifact,
  climateArtifact,
  moonArtifact,
  hockeyArtifacts,
  homeArtifacts,
  securityDeviceArtifacts,
} from "../scripts/package-card.ts";
import type { HomeAssistant, LovelaceCard } from "../src/types.js";
import { checkAppliancePresentation } from "./appliance-presentation-browser.ts";

for (const artifact of [
  cameraArtifact,
  activityArtifact,
  climateArtifact,
  moonArtifact,
  ...securityDeviceArtifacts,
  ...hockeyArtifacts,
  ...homeArtifacts,
  applianceArtifact,
]) {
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
        hasTouch: width === 390,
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
      if (artifact === moonArtifact)
        await page.clock.setFixedTime(new Date("2026-12-24T00:00:10Z"));
      const title = await page.evaluate(
        ({ tag, dark }) => {
          const card = document.createElement(tag) as LovelaceCard;
          const camera = "camera.harborline_example_offline";
          const door = "binary_sensor.harborline_example_contact";
          const isCamera = tag === "harborline-security-cameras";
          const climate = "climate.harborline_example_zone";
          const alarm = "alarm_control_panel.harborline_example_alarm";
          const team = "sensor.harborline_example_team";
          const washer = "sensor.harborline_example_washer";
          const alert = "sensor.harborline_example_alerts";
          const homeConfigs: Record<
            string,
            { title: string; [key: string]: unknown }
          > = {
            "harborline-moon": { title: "Moon" },
            "harborline-security-summary": { title: "Fixture security" },
            "harborline-weather-alerts": {
              title: "NWS alert active",
              nws: alert,
            },
          };
          const homeConfig = homeConfigs[tag];
          const isAppliance = tag === "harborline-appliances";
          const isHockey = tag === "harborline-team-scoreboard";
          const isClimate = tag === "harborline-climate";
          const isAlarm = tag === "harborline-security-alarm";
          const isEntry = tag === "harborline-security-entry";
          const title =
            homeConfig?.title ??
            (isAppliance
              ? "Standalone appliance fixture"
              : isHockey
                ? "EXA vs EXB"
                : isClimate || isAlarm
                  ? "Standalone device fixture"
                  : isEntry
                    ? "Needs attention · 1"
                    : isCamera
                      ? "Standalone camera fixture"
                      : "Standalone activity fixture");
          card.setConfig(
            Object.freeze(
              homeConfig ??
                (isAppliance
                  ? { title, entity: washer, kind: "washer" }
                  : isHockey
                    ? {
                        entity: team,
                        presentation: "auto",
                      }
                    : isClimate
                      ? {
                          title,
                          zones: Object.freeze([
                            Object.freeze({
                              entity: climate,
                              name: "Fixture zone",
                            }),
                          ]),
                        }
                      : isAlarm
                        ? { title, alarm }
                        : isEntry
                          ? {
                              default_filter: "attention",
                              groups: Object.freeze({
                                doors: Object.freeze([
                                  Object.freeze({
                                    entity: door,
                                    name: "Fixture door",
                                  }),
                                ]),
                              }),
                            }
                          : isCamera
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
                              }),
            ),
          );
          const unavailable = Object.freeze({
            state: "unavailable",
            attributes: Object.freeze({}),
          });
          const states = Object.freeze({
            [team]: Object.freeze({
              state: "IN",
              attributes: Object.freeze({
                sport: "hockey",
                team_abbr: "EXA",
                opponent_abbr: "EXB",
                team_score: 2,
                opponent_score: 1,
                clock: "5:20",
                quarter: 2,
              }),
            }),
            [alert]: Object.freeze({
              state: "1",
              attributes: Object.freeze({}),
            }),
            [washer]: unavailable,
            [climate]: unavailable,
            [alarm]: unavailable,
            [camera]: Object.freeze({
              state: "unavailable",
              attributes: Object.freeze({}),
            }),
            [door]: Object.freeze({
              state: isEntry ? "unavailable" : "off",
              attributes: Object.freeze({}),
            }),
          });
          const hass: HomeAssistant = {
            states,
            themes: { darkMode: dark },
            config: {
              time_zone: "UTC",
              unit_system: { length: dark ? "mi" : "km" },
              ...{ latitude: 45, longitude: 0 },
            },
            callApi: async <T>(_method: string, path: string) => {
              if (!path.startsWith("calendars/")) return {} as T;
              const now = Date.now();
              return [
                {
                  start: { dateTime: new Date(now + 60000).toISOString() },
                  end: { dateTime: new Date(now + 120000).toISOString() },
                  summary: "Fixture calendar event",
                },
              ] as T;
            },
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
      if (!hockeyArtifacts.some(({ tag }) => tag === artifact.tag))
        await page
          .getByText(
            artifact.tag === "harborline-security-entry"
              ? "Fixture door"
              : title,
            { exact: true },
          )
          .first()
          .waitFor({ state: "visible" });
      if (artifact === moonArtifact) {
        const moon = page.locator(artifact.tag);
        await moon.getByText(/^[0-9]+% illuminated$/).waitFor();
        assert.equal(await moon.locator(".moon-disk").count(), 1);
        assert.equal(
          await moon.locator(".moon-disk").getAttribute("aria-hidden"),
          "true",
        );
        const dimensions = await moon.locator(".moon-body").boundingBox();
        assert(dimensions && dimensions.height < 110, "Compact Moon layout");
        await moon.getByText(/^(Above|Below) horizon$/).waitFor();
        await moon.getByText(/^Next (full|new) moon ·/).waitFor();
        const progress = moon.getByRole("progressbar", {
          name: "Time above horizon elapsed",
        });
        await progress.waitFor({ state: "visible" });
        const percentage = Number(await progress.getAttribute("value"));
        assert(percentage >= 0 && percentage <= 100);
        const track = await progress.boundingBox();
        assert(track && track.height === 6 && track.width > 100);
        const section = await moon.locator(".moon-visibility").boundingBox();
        assert(section && section.height < 85, "Compact lower Moon progress");
        assert.equal(
          await moon.locator(".moon-visibility-events > span").count(),
          2,
        );
        const trigger = moon.getByRole("button", { name: "Moon Details" });
        if (width === 390) await trigger.tap();
        else await trigger.click();
        const dialog = page.getByRole("dialog", { name: "Moon Details" });
        await dialog.waitFor({ state: "visible" });
        await dialog.getByText("Next moonrise", { exact: true }).waitFor();
        const distance = dialog
          .locator(".moon-detail-row")
          .filter({ hasText: "Distance from Earth" });
        assert.match(
          await distance.innerText(),
          width === 390 ? /mi \(approx\.\)/ : /km \(approx\.\)/,
        );
        await dialog.getByText("Next full moon", { exact: true }).waitFor();
        await dialog.getByText("Azimuth", { exact: true }).waitFor();
        await dialog.getByText("182.9° · S", { exact: true }).waitFor();
        const heading = dialog.getByRole("heading", { name: "Moon Details" });
        await heading.focus();
        // Change only the clock, not the HA object or configuration. The
        // drawer and progress must refresh even within the same minute.
        await page.clock.setFixedTime(new Date("2026-12-24T00:00:40Z"));
        await dialog
          .getByText("183.3° · S", { exact: true })
          .waitFor({ timeout: 2500 });
        assert(Number(await progress.getAttribute("value")) > percentage);
        await heading.and(page.locator(":focus")).waitFor();
        // All displayed current metrics are recomputed using the current
        // time, including the horizon transition and next rise/set.
        const metric = (label: string) =>
          dialog
            .locator(".moon-detail-row")
            .filter({ hasText: label })
            .locator("strong");
        const age = await metric("Age since new moon").innerText();
        const altitude = await metric("Altitude").innerText();
        const nextSet = await metric("Next moonset").innerText();
        const nextFull = await metric("Next full moon").innerText();
        const nextNew = await metric("Next new moon").innerText();
        const oldDistance = await metric("Distance from Earth").innerText();
        const oldIllumination = await metric("Illumination").innerText();
        await page.clock.setFixedTime(new Date("2026-12-24T12:00:00Z"));
        await dialog
          .getByText("353.7° · N", { exact: true })
          .waitFor({ timeout: 2500 });
        assert.notEqual(await metric("Age since new moon").innerText(), age);
        assert.notEqual(await metric("Altitude").innerText(), altitude);
        assert.notEqual(await metric("Next moonset").innerText(), nextSet);
        await moon
          .locator(".moon-copy")
          .getByText("Below horizon", { exact: true })
          .waitFor();
        assert.equal(Number(await progress.getAttribute("value")), 0);
        assert.equal(await metric("Phase").innerText(), "Waning gibbous");
        assert.notEqual(await metric("Next full moon").innerText(), nextFull);
        await page.clock.setFixedTime(new Date("2027-01-09T12:00:00Z"));
        await dialog
          .getByText("Waxing crescent", { exact: true })
          .waitFor({ timeout: 2500 });
        assert.notEqual(
          await metric("Illumination").innerText(),
          oldIllumination,
        );
        assert.notEqual(
          await metric("Distance from Earth").innerText(),
          oldDistance,
        );
        assert.notEqual(await metric("Next new moon").innerText(), nextNew);
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden" });
      } else if (hockeyArtifacts.some(({ tag }) => tag === artifact.tag)) {
        const trigger = page.getByRole("button", {
          name: /open game details|EXA vs EXB/i,
        });
        if (width === 390) await trigger.tap();
        else await trigger.click();
        const dialog = page.getByRole("dialog", { name: "Game Details" });
        await dialog.waitFor({ state: "visible" });
        await dialog
          .getByText("EXA", { exact: true })
          .first()
          .waitFor({ state: "visible" });
        const dismiss = dialog.getByRole("button", { name: "Close details" });
        if (width === 390) await dismiss.tap();
        else await dismiss.click();
        await dialog.waitFor({ state: "hidden" });
        await trigger.and(page.locator(":focus")).waitFor();
        assert.equal(
          await trigger.evaluate((el) => getComputedStyle(el).outlineStyle),
          "none",
        );
        assert(
          await trigger.evaluate((el) =>
            el.hasAttribute("data-harborline-pointer-focus"),
          ),
        );
        await trigger.press("Enter");
        await dialog.waitFor({ state: "visible" });
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden" });
        await trigger.and(page.locator(":focus")).waitFor();
        assert(await trigger.evaluate((el) => el.matches(":focus-visible")));
        if (artifact.tag === "harborline-team-scoreboard") {
          const scoreboard = page.locator(artifact.tag);
          assert.equal(await scoreboard.count(), 1);
          await scoreboard.evaluate((element) => {
            (element as HTMLElement).style.inlineSize = "175px";
          });
          const pill = scoreboard.locator(".home-status-pill");
          await pill.waitFor({ state: "visible" });
          await pill.click();
          await dialog.waitFor({ state: "visible" });
          await scoreboard.evaluate((element) => {
            (element as HTMLElement).style.inlineSize = "344px";
          });
          await scoreboard
            .locator(".card.scoreboard")
            .waitFor({ state: "visible" });
          await dialog.waitFor({ state: "visible" });
          await page.keyboard.press("Escape");
          await dialog.waitFor({ state: "hidden" });
          await scoreboard
            .getByRole("button", { name: "Open game details" })
            .and(page.locator(":focus"))
            .waitFor();
        }
      } else if (artifact === applianceArtifact) {
        await page.getByText("Unavailable", { exact: true }).first().waitFor();
        const trigger = page.getByRole("button", {
          name: /open standalone appliance fixture details/i,
        });
        await trigger.click();
        const dialog = page.getByRole("dialog");
        await dialog.waitFor();
        await dialog
          .getByText("No remote controls available in this state")
          .waitFor();
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden" });
      } else if (artifact.tag === "harborline-security-summary") {
        await page
          .getByText("Fixture security", { exact: true })
          .first()
          .waitFor();
      } else if (artifact.tag === "harborline-weather-alerts") {
        await page.getByRole("button", { name: /NWS alert active/ }).click();
        await page.getByRole("dialog", { name: "Weather Alerts" }).waitFor();
      } else if (artifact === cameraArtifact) {
        await page
          .getByText("Camera unavailable", { exact: true })
          .waitFor({ state: "visible" });
        assert.equal(await page.locator("video").count(), 0);
      } else if (
        artifact === climateArtifact ||
        securityDeviceArtifacts.includes(
          artifact as (typeof securityDeviceArtifacts)[number],
        )
      ) {
        await page
          .getByText(
            artifact.tag === "harborline-security-alarm"
              ? "Status unavailable"
              : "Unavailable",
            { exact: true },
          )
          .first()
          .waitFor({ state: "visible" });
        assert.equal(
          await page
            .locator("button[data-action^='entry-arm']:not(:disabled)")
            .count(),
          0,
        );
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
        "PASS standalone feature artifact",
        artifact.tag,
        width,
        colorScheme,
      );
    }
    if (artifact === applianceArtifact)
      await checkAppliancePresentation(browser, new URL(origin), {
        standalone: true,
      });
  } finally {
    await browser?.close();
    await new Promise<void>((done, fail) =>
      server.close((error) => (error ? fail(error) : done())),
    );
  }
}
