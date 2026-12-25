import assert from "node:assert/strict";
import { test } from "node:test";

const registry = new Map<string, CustomElementConstructor>();
const picker = { customCards: [] as Array<{ type: string }> };
Object.defineProperties(globalThis, {
  HTMLElement: { configurable: true, value: class {} },
  customElements: {
    configurable: true,
    value: {
      get: (tag: string) => registry.get(tag),
      define: (tag: string, ctor: CustomElementConstructor) => {
        assert(!registry.has(tag), "Duplicate card: " + tag);
        registry.set(tag, ctor);
      },
    },
  },
  window: { configurable: true, value: picker },
});
const built = (path: string) =>
  new URL("../dist/" + path, import.meta.url).href;

test("Only the canonical scoreboard is registered and exposes native presentation choices", async () => {
  const base = await import(built("features/team-tracker-base.mjs"));
  assert.equal(registry.size, 0);
  assert(!("registerTeamTracker" in base));
  await import(built("features/hockey.mjs"));
  assert.deepEqual([...registry.keys()], ["harborline-team-scoreboard"]);
  const scoreboard = registry.get(
    "harborline-team-scoreboard",
  )! as CustomElementConstructor & {
    getConfigForm(): {
      schema: Array<{
        name: string;
        selector: { select?: { options: Array<{ value: string }> } };
      }>;
    };
  };
  assert.equal(
    Object.getPrototypeOf(scoreboard),
    base.HarborlineTeamPresentation,
  );
  assert.deepEqual(
    picker.customCards.map((card) => card.type),
    ["harborline-team-scoreboard"],
  );
  const config = scoreboard.getConfigForm();
  const field = config.schema.find((item) => item.name === "presentation")!;
  assert.deepEqual(
    field.selector.select!.options.map((item) => item.value),
    ["card", "pill", "auto", "details"],
  );
  assert.equal(
    config.schema.filter((item) => item.name === "entity").length,
    1,
  );
});

test("The same bound scoreboard renders game states and guarded details in every mode", async () => {
  await import(built("features/hockey.mjs"));
  const constructor = registry.get("harborline-team-scoreboard")!;
  const card = Object.create(constructor.prototype);
  const entity = "sensor.harborline_example_game";
  const attrs = {
    sport: "hockey",
    team_abbr: "EXA",
    opponent_abbr: "EXB",
    date: "2026-12-23T00:00:00Z",
    team_score: 0,
    opponent_score: 2,
    clock: "10:23",
    quarter: 2,
    tv_network: "ESPN+",
    venue: "Example arena",
  };
  let state = {
    state: "PRE",
    attributes: attrs,
    last_updated: new Date().toISOString(),
  };
  let opens = 0;
  Object.defineProperties(card, {
    timezone: { value: "UTC" },
    locale: { value: "en-US" },
    compact: { value: true, writable: true },
    scoreboardDetailsStyled: { value: true },
    failedLogos: { value: new Set() },
    cfg: { value: { entity }, writable: true },
    entity: {
      value: (id: string) => {
        assert.equal(id, entity);
        return state;
      },
    },
    open: {
      value: () => {
        opens++;
      },
    },
  });
  for (const [gameState, label] of [
    ["PRE", "Upcoming"],
    ["IN", "Live"],
    ["POST", "Final"],
    ["unavailable", "Scores unavailable"],
  ]) {
    state = { ...state, state: gameState };
    card.cfg = { entity, presentation: "card" };
    let full = card.render() as string;
    assert.match(full, /scoreboard/);
    assert.match(full, new RegExp(label));
    if (gameState === "IN" || gameState === "POST") {
      assert.match(full, /EXA 0/);
      assert.match(card.details().body, /https:\/\/www\.espn\.com\/watch\//);
    }
    card.cfg = { entity, presentation: "details" };
    const details = card.render() as string;
    if (gameState !== "unavailable") {
      assert.equal(
        details,
        card.details().body,
        "Embedded details reuse the complete existing drawer body",
      );
      assert.match(details, /scoreboard-modal/);
      assert.match(details, /https:\/\/www\.espn\.com\/watch\//);
      assert.match(details, /Example arena/);
      card.activate("team-tracker");
      assert.equal(opens, 0, "Embedded detail never opens a second drawer");
    } else assert.match(details, /Scores unavailable/);
    card.cfg = { entity, presentation: "card" };
    if (gameState === "IN") {
      state = { ...state, attributes: { ...attrs, clock: "Timeout" } };
      full = card.render();
      assert.match(full, /Paused/);
    }
    for (const presentation of ["pill", "auto"]) {
      card.cfg = { entity, presentation };
      const compact = card.render() as string;
      assert.match(compact, /home-status-pill/);
      assert.match(
        compact,
        gameState === "PRE" ? /EXA vs EXB/ : new RegExp(label),
      );
      if (gameState === "IN") assert.match(compact, /Paused/);
      if (gameState === "IN" || gameState === "POST")
        assert.match(compact, /0–2/);
      if (gameState === "unavailable") assert.match(compact, /disabled/);
    }
  }
  state = { ...state, state: "POST" };
  card.cfg = { entity, presentation: "pill", show_details: false };
  assert.match(card.render(), /disabled/);
  card.activate("team-tracker");
  assert.equal(opens, 0);
  card.cfg.show_details = true;
  card.activate("team-tracker");
  assert.equal(opens, 1);
  card.cfg.presentation = "auto";
  card.compact = false;
  assert.match(card.render(), /scoreboard-matchup/);
});

test("Confirmed away and home roles order the complete scoreboard consistently", async () => {
  await import(built("features/hockey.mjs"));
  const card = Object.create(
    registry.get("harborline-team-scoreboard")!.prototype,
  );
  let attrs: Record<string, unknown> = {
    sport: "hockey",
    team_abbr: "EXA",
    opponent_abbr: "EXB",
    team_name: "Example A",
    opponent_name: "Example B",
    team_score: 1,
    opponent_score: 4,
    team_logo: "https://a.espncdn.com/i/teamlogos/example/EXA.png",
    opponent_logo: "https://a.espncdn.com/i/teamlogos/example/EXB.png",
    team_colors: ["#a20000"],
    opponent_colors: ["#0022aa"],
    team_shots_on_target: 9,
    opponent_shots_on_target: 23,
  };
  let state = "POST";
  Object.defineProperties(card, {
    timezone: { value: "UTC" },
    locale: { value: "en-US" },
    compact: { value: true, writable: true },
    scoreboardDetailsStyled: { value: true },
    failedLogos: { value: new Set() },
    cfg: {
      value: { entity: "sensor.harborline_example_game", presentation: "card" },
      writable: true,
    },
    entity: { value: () => ({ state, attributes: attrs }) },
  });
  for (const scenario of [
    {
      team_homeaway: "home",
      opponent_homeaway: "away",
      title: "EXB @ EXA",
      score: "4–1",
      left: "EXB 4",
      right: "EXA 1",
      shots: "EXB 23, EXA 9",
      colors: ["#0022aa", "#a20000"],
    },
    {
      team_homeaway: "away",
      opponent_homeaway: "home",
      title: "EXA @ EXB",
      score: "1–4",
      left: "EXA 1",
      right: "EXB 4",
      shots: "EXA 9, EXB 23",
      colors: ["#a20000", "#0022aa"],
    },
    {
      team_homeaway: undefined,
      opponent_homeaway: "away",
      title: "EXB @ EXA",
      score: "4–1",
      left: "EXB 4",
      right: "EXA 1",
      shots: "EXB 23, EXA 9",
      colors: ["#0022aa", "#a20000"],
    },
    {
      team_homeaway: "home",
      opponent_homeaway: "home",
      title: "EXA vs EXB",
      score: "1–4",
      left: "EXA 1",
      right: "EXB 4",
      shots: "EXA 9, EXB 23",
      colors: ["#a20000", "#0022aa"],
    },
    {
      team_homeaway: undefined,
      opponent_homeaway: undefined,
      title: "EXA vs EXB",
      score: "1–4",
      left: "EXA 1",
      right: "EXB 4",
      shots: "EXA 9, EXB 23",
      colors: ["#a20000", "#0022aa"],
    },
  ]) {
    attrs = {
      ...attrs,
      team_homeaway: scenario.team_homeaway,
      opponent_homeaway: scenario.opponent_homeaway,
    };
    for (const phase of ["PRE", "IN", "POST"]) {
      state = phase;
      const g = card.game();
      assert.equal(g.matchup, scenario.title);
      assert(g.teams[0].logo.endsWith(scenario.left.slice(0, 3) + ".png"));
      assert(g.teams[1].logo.endsWith(scenario.right.slice(0, 3) + ".png"));
      assert.equal(g.score, phase === "PRE" ? "" : scenario.score);
      card.cfg.presentation = "details";
      const details = card.render() as string;
      assert(
        details.indexOf(scenario.colors[0]) <
          details.indexOf(scenario.colors[1]),
        "Accents must follow teams",
      );
      if (phase !== "PRE") {
        assert(
          details.indexOf(scenario.left) < details.indexOf(scenario.right),
          "Scores must follow their teams",
        );
        assert(details.includes("Shots on goal: " + scenario.shots));
      }
      if (scenario.title.includes("@")) {
        assert(details.indexOf(">Away<") < details.indexOf(">Home<"));
      } else {
        assert(!details.includes(">Away<") && !details.includes(">Home<"));
      }
      card.cfg.presentation = "pill";
      assert.equal(card.game().title, scenario.title);
      if (phase !== "PRE") assert(card.render().includes(scenario.score));
    }
  }
});

test("Czech scoreboard keeps game state, venue roles, teams and data intact in pill, card and details", async () => {
  await import(built("features/hockey.mjs"));
  const card = Object.create(
    registry.get("harborline-team-scoreboard")!.prototype,
  );
  const attributes = {
    sport: "hockey",
    team_abbr: "EXA",
    opponent_abbr: "EXB",
    team_name: "Example A",
    opponent_name: "Example B",
    team_homeaway: "home",
    opponent_homeaway: "away",
    team_score: 1,
    opponent_score: 4,
    team_shots_on_target: 9,
    opponent_shots_on_target: 23,
    tv_network: "ESPN+",
    venue: "Example arena",
  };
  Object.defineProperties(card, {
    timezone: { value: "UTC" },
    locale: { value: "cs-CZ" },
    compact: { value: true },
    scoreboardDetailsStyled: { value: true },
    failedLogos: { value: new Set() },
    entity: { value: () => ({ state: "POST", attributes }) },
    cfg: {
      value: { entity: "sensor.harborline_example_game", presentation: "pill" },
    },
  });
  assert.equal(card.game().label, "Final");
  assert.equal(card.game().title, "EXB @ EXA");
  assert.equal(card.game().subtitle, "Konec · 4–1");
  assert.match(card.render(), /Konec · 4–1/);
  card.cfg.presentation = "card";
  assert.match(card.render(), /Otevřít podrobnosti zápasu/);
  card.cfg.presentation = "details";
  const details = card.render();
  assert.match(details, /Hosté/);
  assert.match(details, /Domácí/);
  assert.match(details, /Střely na branku: EXB 23, EXA 9/);
  assert.match(details, /Example arena/);
  assert.match(details, /ESPN\+/);
  assert.match(details, /otevře se na nové kartě/);
  assert.equal(card.details().title, "Podrobnosti zápasu");
});
