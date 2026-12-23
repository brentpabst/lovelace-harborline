/** Drive the actual packaged feature buttons with short and long fictional content. */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import type { Browser } from "playwright";
import type { HomeAssistant, LovelaceCard } from "../src/types.js";
import { calendarChild } from "../scripts/calendar-child.ts";
import { loadCalendarProFixture } from "./calendar-pro-fixture.ts";

const triggers = [
  ["short-calendar", "button[data-harborline-action]", false],
  ["long-calendar", "button[data-harborline-action]", true],
  ["alerts", "button[data-action='alert-banner']", true],
  ["entry", "button[data-action='security-overview']", true],
  ["team-pill", "button[data-action='team-tracker']", false],
  ["team-card", "button[data-action='team-tracker']", false],
] as const;

export async function checkDrawerScrollFixtures(browser: Browser, origin: URL) {
  const proofRoot = process.env.HARBORLINE_VISUAL_ARTIFACTS;
  if (proofRoot) await mkdir(proofRoot, { recursive: true });
  for (const width of [390, 1366]) {
    for (const palette of ["stock", "harborline"]) {
      for (const dark of [false, true]) {
        const proof = `${width}-${palette}-${dark ? "dark" : "light"}`;
        const page = await browser.newPage({
          viewport: { width, height: 790 },
          colorScheme: dark ? "dark" : "light",
          hasTouch: width === 390,
        });
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await page.route("**/*", (request) =>
          new URL(request.request().url()).origin === origin.origin
            ? request.continue()
            : request.abort(),
        );
        try {
          await page.goto(
            new URL("/ordinary-dashboard/drawer-fixture", origin).href,
          );
          const actualCalendar = await loadCalendarProFixture(page);
          const calendars: {
            kind: string;
            preview: Record<string, unknown>;
            agenda: Record<string, unknown>;
          }[] = ["short", "long"].map((kind) => ({
            kind,
            preview: calendarChild({
              entity: "calendar.harborline_example_" + kind,
            }),
            agenda: calendarChild(
              { entity: "calendar.harborline_example_" + kind },
              true,
            ),
          }));
          await page.evaluate(
            async ({ dark, palette, actualCalendar, calendars }) => {
              const main = document.querySelector("main")!;
              main.style.minHeight = "2400px";
              if (innerWidth <= 600) {
                main.style.setProperty("--harborline-safe-area-top", "47px");
                main.style.setProperty("--harborline-safe-area-bottom", "34px");
                main.style.setProperty("--harborline-safe-area-left", "6px");
                main.style.setProperty("--harborline-safe-area-right", "8px");
              }
              Object.entries({
                "--ha-card-background": dark ? "#202020" : "#fff",
                "--primary-text-color": dark ? "#eee" : "#17263a",
                "--secondary-text-color": dark ? "#bbb" : "#485f79",
                "--primary-color": dark ? "#b9d3f9" : "#203a60",
                ...(palette === "harborline"
                  ? {
                      "--harborline-drawer-surface": dark
                        ? "#142135"
                        : "#f6f8fc",
                      "--harborline-drawer-raised": dark
                        ? "#1a2a40"
                        : "#e8eff7",
                      "--harborline-drawer-ink": dark ? "#eff4fb" : "#132740",
                      "--harborline-drawer-muted": dark ? "#b6c3d3" : "#485f79",
                      "--harborline-radius-hero": "24px",
                    }
                  : {}),
              }).forEach(([key, value]) => main.style.setProperty(key, value));
              const now = Date.now();
              const iso = (minutes: number) =>
                new Date(now + minutes * 60000).toISOString();
              const id = (domain: string, name: string) =>
                domain + ".harborline_example_" + name;
              const nws = id("sensor", "test_alerts");
              const team = id("sensor", "test_team");
              const doorRows = Array.from({ length: 30 }, (_, i) => ({
                entity: id("binary_sensor", "test_door_" + i),
                name: "Fictional studio door " + (i + 1),
              }));
              const states: HomeAssistant["states"] = {
                [nws]: {
                  state: "5",
                  attributes: {
                    Alerts: Array.from({ length: 5 }, (_, i) => ({
                      ID: "fictional-" + i,
                      Event: "Fictional test warning " + (i + 1),
                      Status: "Actual",
                      Expires: iso(70),
                      Description:
                        "This is a fictional weather bulletin solely for dashboard layout testing. ".repeat(
                          33,
                        ),
                    })),
                  },
                },
                [team]: {
                  state: "IN",
                  attributes: {
                    sport: "hockey",
                    league: "NHL",
                    team_name: "Test Owls",
                    team_abbr: "OWL",
                    opponent_name: "Test Foxes",
                    opponent_abbr: "FOX",
                    team_score: "2",
                    opponent_score: "1",
                    team_homeaway: "home",
                    venue: "Fictional arena",
                  },
                },
              };
              for (const row of doorRows)
                states[row.entity] = {
                  state: "on",
                  attributes: { device_class: "door" },
                };
              for (const kind of ["short", "long"])
                states[id("calendar", kind)] = {
                  state: "off",
                  attributes: { friendly_name: "Fictional " + kind },
                };
              const hass: HomeAssistant = {
                states,
                config: { time_zone: "UTC" },
                themes: { darkMode: dark },
                locale: { language: "en" },
                callApi: async <T>(method: string, path: string) => {
                  if (method === "GET" && path.startsWith("calendars/")) {
                    const count = path.includes("_long?") ? 36 : 2;
                    return Array.from({ length: count }, (_, i) => ({
                      summary: "Fictional reservation " + (i + 1),
                      location: "Demo studio",
                      start: { dateTime: iso(20 + i * 25) },
                      end: { dateTime: iso(40 + i * 25) },
                    })) as T;
                  }
                  return [] as T;
                },
                callWS: async <T>() => ({}) as T,
                callService: async () => {
                  throw Error("Drawer fixture must not operate devices");
                },
              };
              // Offline fixture proves generic scrolling only. Pinned CI proves actual Calendar Card Pro.
              if (
                !actualCalendar &&
                !customElements.get("fixture-drawer-content")
              ) {
                class DrawerFixture extends HTMLElement {
                  setConfig(config: { count: number }) {
                    const root =
                      this.shadowRoot ?? this.attachShadow({ mode: "open" });
                    root.replaceChildren(
                      ...Array.from({ length: config.count }, (_, i) => {
                        const row = document.createElement("p");
                        row.textContent = "Fictional reservation " + (i + 1);
                        row.style.paddingBlock = "12px";
                        return row;
                      }),
                    );
                  }
                }
                customElements.define("fixture-drawer-content", DrawerFixture);
              }
              const cards: [string, string, Record<string, unknown>][] = [
                ...calendars.map(
                  ({
                    kind,
                    preview,
                    agenda,
                  }): [string, string, Record<string, unknown>] => [
                    kind + "-calendar",
                    "harborline-card",
                    {
                      variant: "accent",
                      title: "Coming up",
                      details: "Fictional " + kind + " agenda",
                      whole_card_action: true,
                      card: actualCalendar
                        ? preview
                        : {
                            type: "custom:fixture-drawer-content",
                            count: kind === "short" ? 2 : 3,
                          },
                      drawer: {
                        id: "fixture-" + kind + "-calendar",
                        title: "Fictional " + kind + " agenda",
                        trigger_label: "View calendar",
                        card: actualCalendar
                          ? agenda
                          : {
                              type: "custom:fixture-drawer-content",
                              count: kind === "short" ? 2 : 36,
                            },
                      },
                    },
                  ],
                ),
                ["alerts", "harborline-weather-alerts", { nws }],
                [
                  "entry",
                  "harborline-security-summary",
                  {
                    compact: true,
                    read_only: true,
                    groups: { doors: doorRows },
                  },
                ],
                [
                  "team-pill",
                  "harborline-team-scoreboard",
                  { entity: team, presentation: "pill" },
                ],
                [
                  "team-card",
                  "harborline-team-scoreboard",
                  { entity: team, presentation: "card" },
                ],
              ];
              for (const [key, tag, config] of cards) {
                await customElements.whenDefined(tag);
                const card = document.createElement(tag) as LovelaceCard;
                card.dataset.drawerFixture = key;
                card.setConfig(config);
                card.hass = hass;
                main.append(card);
              }
            },
            { dark, palette, actualCalendar, calendars },
          );

          let shortCalendarWidth = 0;
          for (const [fixture, selector, long] of triggers) {
            const trigger = page
              .locator('[data-drawer-fixture="' + fixture + '"]')
              .locator(selector);
            if (actualCalendar && fixture.endsWith("-calendar")) {
              const card = page
                .locator(
                  '[data-drawer-fixture="' + fixture + '"] calendar-card-pro',
                )
                .first();
              await card
                .getByText("Fictional reservation 1", { exact: true })
                .waitFor();
              assert.equal(
                await card
                  .getByText("Fictional reservation 4", { exact: true })
                  .count(),
                0,
                "Preview cap retains no fourth event",
              );
            }
            await trigger.click();
            const drawer = page.getByRole("dialog").first();
            await drawer.waitFor({ state: "visible" });
            const body = drawer.locator(
              ":scope > [data-harborline-drawer-body]",
            );
            const close = drawer.getByRole("button", {
              name: "Close details",
              exact: true,
            });
            assert.equal(await body.count(), 1, proof + " " + fixture);
            const spacing = await drawer.evaluate((el) => {
              const head = el
                .querySelector(
                  ":scope > :is(.sheet-head,.harborline-shared-drawer-head)",
                )!
                .getBoundingClientRect();
              const content = el
                .querySelector(":scope > [data-harborline-drawer-body]")!
                .getBoundingClientRect();
              return {
                actual: content.top - head.bottom,
                expected: parseFloat(getComputedStyle(el).rowGap),
              };
            });
            assert(
              Math.abs(spacing.actual - spacing.expected) <= 1,
              `${proof} ${fixture}: exact shared header/body gap (${spacing.actual} vs ${spacing.expected})`,
            );
            const title = drawer.getByRole("heading", { level: 2 }).first();
            const headBefore = {
              close: await close.boundingBox(),
              title: await title.boundingBox(),
            };
            assert(
              headBefore.close && headBefore.title,
              "Drawer title and named close are visible: " + fixture,
            );
            if (fixture.endsWith("-calendar")) {
              await body
                .getByText("Fictional reservation " + (long ? 36 : 2), {
                  exact: true,
                })
                .waitFor();
            }
            if (width === 390) {
              const sheet = await drawer.boundingBox();
              const content = await body.boundingBox();
              assert(sheet && content);
              assert(sheet.y >= 46, proof + " top safe area");
              assert(content.x - sheet.x >= 21, proof + " content gutter");
              assert(
                790 - content.y - content.height >= 49,
                proof + " bottom safe area",
              );
              assert(
                sheet.x +
                  sheet.width -
                  headBefore.close.x -
                  headBefore.close.width >=
                  23,
                proof + " close focus gutter",
              );
            }
            const widthBefore = await body.evaluate((el) => el.clientWidth);
            if (fixture === "short-calendar") {
              shortCalendarWidth = widthBefore;
              assert(
                await body.evaluate(
                  (el) => el.scrollHeight <= el.clientHeight + 1,
                ),
              );
            }
            if (fixture === "long-calendar")
              assert.equal(
                widthBefore,
                shortCalendarWidth,
                "No layout shift when Calendar needs a scrollbar",
              );
            if (long) {
              assert(
                await body.evaluate(
                  (el) => el.scrollHeight > el.clientHeight + 10,
                ),
                proof + " " + fixture + " has real overflowing data",
              );
              await body.evaluate((el) => {
                el.scrollTop = el.scrollHeight;
              });
              assert(await body.evaluate((el) => el.scrollTop > 0));
              assert.deepEqual(
                {
                  close: await close.boundingBox(),
                  title: await title.boundingBox(),
                },
                headBefore,
                "Keep the title/close row fixed while data scrolls",
              );
            }
            if (fixture.endsWith("-calendar") || long) {
              const scrollY = await page.evaluate(() => window.scrollY);
              const box = await body.boundingBox();
              assert(box);
              await page.mouse.move(
                box.x + box.width / 2,
                box.y + box.height / 2,
              );
              await page.mouse.wheel(0, 720);
              await page.mouse.move(1, 1);
              await page.mouse.wheel(0, 720);
              await page.evaluate(
                () =>
                  new Promise<void>((done) =>
                    requestAnimationFrame(() =>
                      requestAnimationFrame(() => done()),
                    ),
                  ),
              );
              assert.equal(
                await page.evaluate(() => window.scrollY),
                scrollY,
                proof +
                  " " +
                  fixture +
                  ": scroll body and backdrop do not move the dashboard",
              );
              assert.equal(await drawer.evaluate((el) => el.scrollTop), 0);
              if (
                proofRoot &&
                (fixture.endsWith("-calendar") || fixture === "alerts")
              )
                await page.screenshot({
                  path: resolve(
                    proofRoot,
                    "drawer-" + fixture + "-" + proof + ".png",
                  ),
                  animations: "disabled",
                });
            }
            await page.keyboard.press("Escape");
            await drawer.waitFor({ state: "hidden" });
            await trigger
              .and(page.locator(":focus"))
              .waitFor({ state: "visible" });
          }
          // Closing the last modal must restore wheel scrolling to the page.
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.mouse.move(1, 1);
          await page.mouse.wheel(0, 180);
          await page.waitForFunction(() => window.scrollY > 0);
          assert.deepEqual(errors, [], proof);
          console.log(
            "PASS drawer containment, gutter, and focus",
            proof,
            actualCalendar
              ? "actual Calendar Card Pro v7.1.0"
              : "offline generic fixture",
          );
        } finally {
          await page.close();
        }
      }
    }
  }
}
