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
