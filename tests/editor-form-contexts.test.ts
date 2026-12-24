import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { standaloneArtifacts } from "../scripts/package-card.ts";
import {
  editorFormCases,
  editorFormBatches,
  editorFormWorkers,
  expectedEditorFormProof,
  verifyEditorFormProof,
} from "./editor-form-cases.ts";
import { permitsEditorWorkerMessage } from "./ha-parallel-editor-forms.ts";

test("editor worker setting retains the local serial default and rejects any unknown count", () => {
  assert.equal(editorFormWorkers(), 1);
  assert.equal(editorFormWorkers("1"), 1);
  assert.equal(editorFormWorkers("2"), 2);
  for (const value of ["", "0", "3", "bogus"])
    assert.throws(() => editorFormWorkers(value));
});

test("two context batches cover the exact original 31 cases with stable route/global-index screenshots", () => {
  const one = editorFormBatches(1);
  const two = editorFormBatches(2);
  const cases = editorFormCases();
  assert.equal(cases.length, 31);
  assert.deepEqual(one[0].cases, cases);
  assert.equal(new Set(two.map((item) => item.route)).size, 2);
  assert.deepEqual(
    two.map((item) => item.cases.length),
    [16, 15],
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
