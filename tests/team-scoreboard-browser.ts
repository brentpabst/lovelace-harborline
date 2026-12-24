import assert from "node:assert/strict";
import type { Browser } from "playwright";
import type { HomeAssistant, LovelaceCard } from "../src/types.js";

/** One binding across all three presentations, tested on the actual generated entry. */
export async function checkTeamScoreboard(browser: Browser, url: URL) {
  for (const dark of [false, true]) {
    const page = await browser.newPage({
      colorScheme: dark ? "dark" : "light",
      viewport: { width: 390, height: 900 },
    });
    try {
      await page.route("**/*", (route) =>
        new URL(route.request().url()).origin === url.origin
          ? route.continue()
          : route.abort(),
      );
      await page.goto(url.href);
      const tag = "harborline-team-scoreboard";
      await page.evaluate(
        async ({ dark, tag }) => {
          await customElements.whenDefined(tag);
          const card = document.createElement(tag) as LovelaceCard;
          card.style.display = "block";
          const entity = "sensor.harborline_example_game";
          const attributes = Object.freeze({
            sport: "hockey",
            team_abbr: "EXA",
            opponent_abbr: "EXB",
            team_name: "Example A",
            opponent_name: "Example B",
            date: "2026-12-22T23:00:00Z",
            event_id: "123",
            venue: "Example arena",
            tv_network: "ESPN+",
            team_score: 0,
            opponent_score: 2,
            clock: "10:23",
            quarter: 2,
            team_shots_on_target: 8,
            opponent_shots_on_target: 12,
          });
          const update = (
            state: string,
            last_play = "",
            team_homeaway?: "home" | "away",
          ) => {
            card.hass = {
              states: {
                [entity]: {
                  state,
                  last_updated: new Date().toISOString(),
                  attributes: { ...attributes, last_play, team_homeaway },
                },
              },
              themes: { darkMode: dark },
              config: { time_zone: "UTC" },
              callService: () => {
                throw Error("Scoreboard must never dispatch a service request");
              },
            } as unknown as HomeAssistant;
          };
          card.setConfig({ entity, presentation: "auto" });
          update("PRE");
          card.style.inlineSize = "175px";
          document.querySelector("main")!.append(card);
          Object.assign(card, { updateFixture: update });
        },
        { dark, tag },
      );
      const card = page.locator(tag);
      const pill = card.locator(".home-status-pill");
      const board = card.locator("#content .scoreboard");
      await pill.waitFor();
      await page.waitForFunction(
        (tag) =>
          Array.from(
            document
              .querySelector(tag)
              ?.shadowRoot?.querySelectorAll("link[rel=stylesheet]") ?? [],
          ).every((link) => Boolean((link as HTMLLinkElement).sheet)),
        tag,
      );
      const pillBox = await pill.boundingBox();
      assert(
        pillBox && Math.abs(pillBox.width - 175) < 2 && pillBox.height >= 44,
      );
      assert.match(await pill.innerText(), /EXA.*EXB/s);
      await card.evaluate((node) => {
        (node as HTMLElement).style.inlineSize = "344px";
      });
      await board.waitFor();
      assert.match(await board.innerText(), /Upcoming/);
      const geometry = await board.evaluate((node) => ({
        width: node.getBoundingClientRect().width,
        overflow: node.scrollWidth > node.clientWidth + 2,
      }));
      assert(geometry.width > 320 && !geometry.overflow);
      const setState = async (
        state: string,
        play = "",
        role?: "home" | "away",
      ) => {
        await card.evaluate(
          (element, { state, play, role }) => {
            (
              element as HTMLElement & {
                updateFixture(
                  state: string,
                  play: string,
                  role?: "home" | "away",
                ): void;
              }
            ).updateFixture(state, play, role);
          },
          { state, play, role },
        );
      };
      const presentation = async (mode: string, details = true) => {
        await card.evaluate(
          (element, { mode, details }) => {
            (element as LovelaceCard).setConfig({
              entity: "sensor.harborline_example_game",
              presentation: mode,
              show_details: details,
            });
          },
          { mode, details },
        );
      };
      for (const [state, play, label] of [
        ["IN", "", "Live"],
        ["IN", "Timeout", "Paused"],
        ["POST", "", "Final"],
        ["unavailable", "", "Scores unavailable"],
      ]) {
        await setState(state, play);
        await presentation("card");
        assert.match(await board.innerText(), new RegExp(label));
        if (state === "IN" || state === "POST") {
          assert.equal(
            await board.locator(".scoreboard-score").first().innerText(),
            "0",
          );
          await board
            .getByRole("button", { name: "Open game details" })
            .click();
          await card.getByRole("dialog").waitFor();
          assert.match(
            await card.getByRole("dialog").innerText(),
            /Example arena/,
          );
          await page.keyboard.press("Escape");
          await card.getByRole("dialog").waitFor({ state: "hidden" });
        }
        await presentation("pill");
        assert.match(await pill.innerText(), new RegExp(label));
        if (state === "IN" || state === "POST") {
          assert.match(await pill.innerText(), /0–2/);
          await pill.click();
          await card.getByRole("dialog").waitFor();
          assert.match(
            await card.getByRole("dialog").innerText(),
            /Example arena/,
          );
          await page.keyboard.press("Escape");
          await card.getByRole("dialog").waitFor({ state: "hidden" });
        } else {
          assert(await pill.isDisabled());
        }
      }
      for (const [state, label] of [
        ["PRE", "Upcoming"],
        ["IN", "Live"],
        ["POST", "Final"],
        ["NOT_FOUND", "No game listed"],
        ["unavailable", "Scores unavailable"],
      ]) {
        await setState(state, state === "IN" ? "Example shot blocked" : "");
        await presentation("details");
        const content = card.locator("#content");
        await content.getByText(label, { exact: false }).first().waitFor();
        assert.equal(
          await content
            .getByRole("button", { name: "Open game details" })
            .count(),
          0,
        );
        if (["PRE", "IN", "POST"].includes(state)) {
          await content.locator(".scoreboard-modal").waitFor();
          assert.equal(await content.locator(".scoreboard-side").count(), 2);
          assert.match(await content.innerText(), /Example arena/);
          assert.equal(
            await content.getByRole("link", { name: /ESPN\+/ }).count(),
            1,
          );
          if (state !== "PRE") {
            assert.equal(
              await content.locator(".scoreboard-score").first().innerText(),
              "0",
            );
            assert.match(await content.innerText(), /Shots on goal/i);
          }
          if (state === "IN")
            assert.match(await content.innerText(), /Example shot blocked/);
        }
      }
      // An asymmetric scoreboard must not pair an opponent logo/name with
      // the tracked team's score or shots when the tracked team is home.
      for (const role of ["home", "away"] as const) {
        const abbreviations = role === "home" ? ["EXB", "EXA"] : ["EXA", "EXB"];
        const scores = role === "home" ? ["2", "0"] : ["0", "2"];
        const shots = role === "home" ? "EXB 12, EXA 8" : "EXA 8, EXB 12";
        for (const phase of ["PRE", "IN", "POST"]) {
          await setState(phase, "", role);
          for (const mode of ["card", "details"]) {
            await presentation(mode);
            const content = card.locator("#content");
            const sides = content.locator(".scoreboard-side");
            await sides.first().waitFor();
            assert.equal(await sides.count(), 2);
            assert.deepEqual(
              await sides.locator(".scoreboard-role").allTextContents(),
              ["Away", "Home"],
            );
            assert.deepEqual(
              await sides
                .locator(".scoreboard-team-name small")
                .allTextContents(),
              abbreviations,
            );
            if (phase !== "PRE") {
              assert.deepEqual(
                await sides.locator(".scoreboard-score").allTextContents(),
                scores,
              );
              if (phase === "IN" || mode === "details")
                assert.equal(
                  await content
                    .locator(".scoreboard-shots")
                    .getAttribute("aria-label"),
                  "Shots on goal: " + shots,
                );
            }
          }
          await presentation("pill");
          assert.match(
            await pill.innerText(),
            new RegExp(abbreviations.join(" @ ")),
          );
          if (phase !== "PRE")
            assert.match(await pill.innerText(), new RegExp(scores.join("–")));
        }
      }
      await setState("PRE");
      await presentation("pill", false);
      assert(await pill.isDisabled());
      assert.equal(await pill.locator(".home-pill-arrow").count(), 0);
      await presentation("card", false);
      assert.equal(
        await board.getByRole("button", { name: "Open game details" }).count(),
        0,
      );
    } finally {
      await page.close();
    }
  }
}
