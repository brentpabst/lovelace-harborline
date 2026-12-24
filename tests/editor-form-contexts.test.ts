import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { fixtures } from "./ha-fixtures.ts";
import { standaloneArtifacts } from "../scripts/package-card.ts";
import {
  editorFormCases,
  editorFormBatches,
  editorFormWorkers,
  expectedEditorFormProof,
  verifyEditorFormProof,
} from "./editor-form-cases.ts";
import {
  permitsEditorWorkerMessage,
  permitsEditorWorkerRequest,
} from "./ha-parallel-editor-forms.ts";

test("editor worker setting retains the local serial default and rejects any unknown count", () => {
  assert.equal(editorFormWorkers(), 1);
  assert.equal(editorFormWorkers("1"), 1);
  assert.equal(editorFormWorkers("2"), 2);
  for (const value of ["", "0", "3", "bogus"])
    assert.throws(() => editorFormWorkers(value));
});

test("two context batches cover the exact 33 cases with stable route/global-index screenshots", () => {
  const one = editorFormBatches(1);
  const two = editorFormBatches(2);
  const cases = editorFormCases();
  assert.equal(cases.length, 33);
  assert.deepEqual(one[0].cases, cases);
  assert.equal(new Set(two.map((item) => item.route)).size, 2);
  assert.deepEqual(
    two.map((item) => item.cases.length),
    [17, 16],
  );
  assert.deepEqual(
    two.flatMap((batch) => batch.cases).sort((a, b) => a.index - b.index),
    cases,
  );
  assert.equal(new Set(cases.map((item) => item.key)).size, cases.length);
  assert.deepEqual(
    [...new Set(cases.map((item) => item.card.type))].sort(),
    standaloneArtifacts.map((item) => "custom:" + item.tag).sort(),
  );
  const images = cases.map(({ index }) => "editor-" + index + ".png");
  const proof = expectedEditorFormProof(2);
  verifyEditorFormProof(2, proof, images);
  assert.throws(() =>
    verifyEditorFormProof(2, expectedEditorFormProof(1), images),
  );
  assert.throws(() => verifyEditorFormProof(2, proof, images.slice(1)));
  assert.throws(() => verifyEditorFormProof(2, proof, [...images, images[0]]));
  assert.throws(() =>
    verifyEditorFormProof(
      2,
      { ...proof, batches: proof.batches.slice(1) },
      images,
    ),
  );
  assert.throws(() =>
    verifyEditorFormProof(
      2,
      { ...proof, batches: [proof.batches[0], proof.batches[0]] },
      images,
    ),
  );
});

test("AQI edits an observation entity and Moon edits its title without adding or reordering matrix cases", () => {
  const cases = editorFormCases();
  const aqi = cases[20];
  const moon = cases[21];
  assert.equal(aqi.card.type, "custom:harborline-air-quality");
  assert.equal(aqi.card.aq_observation_entity, undefined);
  assert.equal(moon.card.type, "custom:harborline-moon");
  const timestamp =
    fixtures()["sensor.harborline_example_outdoor_aqi_observed"];
  assert.equal(timestamp.attributes.device_class, "timestamp");
  assert.equal(timestamp.attributes.friendly_name, "Demo AQI observation time");
  assert(Number.isFinite(Date.parse(timestamp.state)));
});

test("concurrent contexts cannot save another dashboard, create routes after setup, change a registry or call a service", () => {
  const route = "harborline-editor-matrix-0";
  const allowed = (type: string, url_path?: string, creating = false) =>
    permitsEditorWorkerMessage({ type, url_path }, route, creating);
  assert(allowed("lovelace/config/save", route));
  assert(allowed("lovelace/dashboards/create", route, true));
  assert(!allowed("lovelace/dashboards/create", route));
  assert(
    !allowed("lovelace/dashboards/create", "harborline-editor-matrix-1", true),
  );
  assert(!allowed("lovelace/config/save", "harborline-editor-matrix-1"));
  assert(!allowed("lovelace/config/save", undefined));
  for (const type of [
    "call_service",
    "config/entity_registry/update",
    "config/device_registry/remove",
    "lovelace/resources/update",
    "frontend/set_user_data",
    "lovelace/dashboards/delete",
    "config/core/update",
    "config/device_registry/configure",
    "frontend/unknown_shared_command",
    "lovelace/config/delete",
  ])
    assert(!allowed(type), type);
  for (const type of [
    "auth",
    "ping",
    "get_states",
    "lovelace/config",
    "lovelace/dashboards/list",
    "config/device_registry/list",
    "subscribe_events",
    "subscribe_trigger",
    "render_template",
    "frontend/get_user_data",
  ])
    assert(allowed(type), type);
});

test("editor HTTP guard permits only the exact loopback weather fixture's response-only forecast reads", () => {
  const origin = "http://127.0.0.1:8123";
  const path = "/api/services/weather/get_forecasts?return_response";
  const data = {
    entity_id: "weather.harborline_example_forecast",
    type: "daily",
  };
  const allowed = (method: string, route: string, body: string | null = null) =>
    permitsEditorWorkerRequest(method, new URL(route, origin), body);
  for (const type of ["daily", "hourly"])
    assert(allowed("POST", path, JSON.stringify({ ...data, type })));
  assert(allowed("GET", "/api/states"));
  assert(allowed("HEAD", "/frontend_latest/index.js"));
  assert(allowed("POST", "/auth/token", "grant_type=refresh_token"));
  for (const method of ["GET", "HEAD", "DELETE", "PUT", "PATCH", "OPTIONS"])
    assert(!allowed(method, path, JSON.stringify(data)), method);
  for (const route of [
    "/api/services/weather/get_forecasts",
    "/api/services/weather/get_forecasts?return_response=false",
    "/api/services/weather/get_forecasts?return_response&other=1",
    "/api/services/weather/get_forecasts?return_response&return_response",
    "/api/services/weather/get_forecasts/",
    "/api/services/light/turn_on",
    "/api/services/alarm_control_panel/alarm_disarm",
    "/api/states/weather.harborline_example_forecast",
    "/api/config/config_entries/entry",
    "/api/config/lovelace",
    "/auth/revoke",
  ])
    assert(!allowed("POST", route, JSON.stringify(data)), route);
  for (const body of [
    null,
    "",
    "not JSON",
    "null",
    "[]",
    "{}",
    JSON.stringify({ type: "daily" }),
    JSON.stringify({ ...data, entity_id: "weather.other" }),
    JSON.stringify({ ...data, entity_id: [data.entity_id] }),
    JSON.stringify({ ...data, type: "twice_daily" }),
    JSON.stringify({ ...data, type: "unknown" }),
    JSON.stringify({ ...data, device_id: "fixture" }),
    JSON.stringify({ ...data, area_id: "all" }),
    JSON.stringify({ ...data, target: { entity_id: "weather.other" } }),
  ])
    assert(!allowed("POST", path, body));
  assert(!allowed("DELETE", "/auth/token"));
  assert(!allowed("GET", "/api/services/light/turn_on"));
});

test("only CI editor jobs select two workers, native proof stages their receipt, and the aggregate gate remains mandatory", () => {
  for (const workflowPath of [
    ".github/workflows/home-assistant-e2e.yaml",
    ".github/workflows/demo-headings-ha.yaml",
  ]) {
    const workflow = parse(readFileSync(workflowPath, "utf8"));
    const job =
      workflow.jobs[
        workflowPath.includes("demo") ? "demo-shard" : "native-shard"
      ];
    const check = job.steps.find(
      (step: { run?: string }) => step.run === "npm run test:ha:disposable",
    );
    assert.equal(
      check.env.HARBORLINE_EDITOR_FORM_WORKERS,
      "${{ matrix.suite == 'editors' && '2' || '1' }}",
    );
    assert.equal(job.strategy["fail-fast"], false);
    const aggregate =
      workflow.jobs[
        workflowPath.includes("demo") ? "disposable" : "home-assistant"
      ];
    assert.equal(aggregate.if, "always()");
    assert.match(aggregate.steps[0].run, /success/);
  }
  assert.match(
    readFileSync(".github/workflows/home-assistant-e2e.yaml", "utf8"),
    /render-proof\/editor-form-results\.json/,
  );
});
