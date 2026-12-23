import assert from "node:assert/strict";
import { test } from "node:test";
import type {
  ApplianceConfig,
  ApplianceEntity,
  ApplianceStates,
  Mode,
  SheetControls,
} from "../src/features/appliance-types.js";

const cards = new Map<string, CustomElementConstructor>();
Object.defineProperties(globalThis, {
  HTMLElement: { configurable: true, value: class {} },
  customElements: {
    configurable: true,
    value: {
      get: (tag: string) => cards.get(tag),
      define: (tag: string, ctor: CustomElementConstructor) =>
        cards.set(tag, ctor),
    },
  },
  window: { configurable: true, value: {} },
});

// Execute the generated module consumed by Home Assistant, not the TS source.
const builtModule = new URL("../dist/features/appliances.mjs", import.meta.url)
  .href;
const { sheetControls, countdownFraction, lastProgramEnd, priorWasherWater } =
  (await import(builtModule)) as {
    sheetControls(
      config: ApplianceConfig,
      view: { mode: Mode },
      states: ApplianceStates,
    ): SheetControls;
    countdownFraction(remaining: number, total: number): number | null;
    lastProgramEnd(
      rows: ApplianceEntity[][],
      start: number,
      end: number,
    ): number;
    priorWasherWater(rows: ApplianceEntity[][], start: number): string;
  };

const unit = "sensor.harborline_example_washer";
const phase = "sensor.harborline_example_phase";
const controls = {
  course: "select.harborline_example_course",
  start: "button.harborline_example_start",
  pause: "button.harborline_example_pause",
};
const cfg: ApplianceConfig = {
  entity: unit,
  phase_entity: phase,
  kind: "washer",
  controls,
};

test("appliance controls require a compatible capability, phase, and remote-ready state", () => {
  const washer = { state: "on", attributes: { remote_start: "on" } };
  const runPhase = { state: "idle" };
  const pause = { state: "unknown" };
  const states: ApplianceStates = {
    [unit]: washer,
    [phase]: runPhase,
    [controls.course]: {
      state: "Normal",
      attributes: { options: ["Normal", "Delicates"] },
    },
    [controls.start]: { state: "unknown" },
    [controls.pause]: pause,
    "switch.harborline_example_wrong": { state: "on" },
  };
  assert.equal(
    sheetControls(cfg, { mode: "idle" }, states).target,
    controls.start,
  );
  assert.equal(
    sheetControls(cfg, { mode: "paused" }, states).action,
    "Resume cycle",
  );
  for (const mode of ["delayed", "finished", "unavailable"] as const) {
    assert.deepEqual(sheetControls(cfg, { mode }, states), {});
  }
  assert.deepEqual(
    sheetControls({ ...cfg, controls: undefined }, { mode: "idle" }, states),
    {},
  );
  assert.deepEqual(
    sheetControls({ ...cfg, kind: "dishwasher" }, { mode: "idle" }, states),
    {},
  );
  runPhase.state = "washing";
  assert.equal(
    sheetControls(cfg, { mode: "running" }, states).target,
    controls.pause,
  );
  assert.deepEqual(
    sheetControls(
      {
        ...cfg,
        controls: { ...controls, pause: "switch.harborline_example_wrong" },
      },
      { mode: "running" },
      states,
    ),
    {},
  );
  pause.state = "unavailable";
  assert.deepEqual(sheetControls(cfg, { mode: "running" }, states), {});
  runPhase.state = "idle";
  washer.attributes.remote_start = "off";
  assert.deepEqual(sheetControls(cfg, { mode: "idle" }, states), {});
});

test("countdown is bounded and omitted without a usable estimate", () => {
  assert.equal(countdownFraction(20, 40), 500);
  assert.equal(countdownFraction(60, 40), 1000);
  assert.equal(countdownFraction(0, 40), null);
  assert.equal(countdownFraction(20, NaN), null);
  assert.equal(countdownFraction(20, 86_400_001), null);
});

test("washer history does not borrow a water setting from another run", () => {
  const current = "2026-01-01T01:00:00Z";
  assert.equal(
    priorWasherWater(
      [
        [
          {
            state: "on",
            attributes: { start_time: current, water_temp: "warm" },
            last_updated: current,
          },
          {
            state: "on",
            attributes: {
              start_time: "2026-01-01T00:00:00Z",
              water_temp: "hot",
            },
            last_updated: "2026-01-01T01:01:00Z",
          },
        ],
      ],
      Date.parse(current),
    ),
    "Warm",
  );
});

test("dishwasher history returns the last completed cycle in the requested window", () => {
  const t = (minute: number) =>
    `2026-01-01T00:${String(minute).padStart(2, "0")}:00Z`;
  assert.equal(
    lastProgramEnd(
      [
        [
          { state: "program_ended", last_changed: t(0) },
          { state: "program_ended", last_changed: t(4) },
          { state: "program_ended", last_changed: t(6) },
          { state: "on", last_changed: t(7) },
          { state: "program_ended", last_changed: t(9) },
        ],
      ],
      Date.parse(t(1)),
      Date.parse(t(8)),
    ),
    Date.parse(t(6)),
  );
});

test("dishwasher drawer tolerates missing optional run-history fields", () => {
  type DrawerContext = {
    config: ApplianceConfig;
    _hass: { states: ApplianceStates };
    sheet: object;
  };
  const proto = cards.get("harborline-appliances")?.prototype as {
    phaseInfo(this: DrawerContext, view: { mode: string }): unknown;
  };
  assert.equal(typeof proto?.phaseInfo, "function");
  const fixture: DrawerContext = {
    config: {
      kind: "dishwasher",
      entity: "sensor.harborline_example_dishwasher",
    },
    _hass: { states: {} },
    sheet: {},
  };
  for (const mode of ["off", "idle", "unavailable", "running", "finished"]) {
    assert.doesNotThrow(() => proto.phaseInfo.call(fixture, { mode }), mode);
  }
});
