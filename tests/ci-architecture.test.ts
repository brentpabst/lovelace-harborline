import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { parse } from "yaml";

const workflow = parse(readFileSync(".github/workflows/ci.yaml", "utf8"));
const gate = workflow.jobs["build-and-tests"];
const verify = readFileSync(".github/scripts/verify-test-artifacts.sh", "utf8");
assert.equal(
  workflow.jobs.browser.steps.find(
    (step: { name?: string }) =>
      step.name === "Verify source and every artifact file",
  ).run,
  "bash .github/scripts/verify-test-artifacts.sh",
);

test("all browser lanes run independently of the Wiki and pass the original required check", () => {
  assert.deepEqual(workflow.jobs.browser.strategy.matrix.lane, [
    "portable",
    "standalone",
    "webkit",
  ]);
  assert.equal(workflow.jobs.browser.strategy["fail-fast"], false);
  assert.equal(workflow.jobs.browser.needs, "build-artifacts");
  assert.equal(gate.name, "Merge gate: code and component tests");
  assert.equal(gate.if, "always()");
  assert.deepEqual(gate.needs, [
    "static-unit-wiki",
    "build-artifacts",
    "browser",
  ]);
  const allCommands = workflow.jobs.browser.steps
    .map((step: { run?: string }) => step.run ?? "")
    .join("\n");
  for (const script of [
    "portable-cards",
    "standalone-weather",
    "standalone-feature-cards",
    "page-heading-browser",
    "base-variants-browser",
    "calendar-generated-config-browser",
    "standalone-coexistence",
    "page-heading-clock-browser",
    "embedded-card-first-paint-browser",
  ])
    assert.match(allCommands, new RegExp("tests/" + script + "\\.ts"));
  assert.match(allCommands, /HARBORLINE_EMBEDDED_WEBKIT=1/);
  assert.match(allCommands, /HARBORLINE_BASE_WEBKIT=1/);
  assert.equal(
    workflow.jobs.browser.steps.some(
      (s: Record<string, unknown>) => s["continue-on-error"],
    ),
    false,
  );
});

test("the aggregate job rejects any failure, cancellation or skipped lane", () => {
  const run = gate.steps[0].run as string;
  const success = {
    STATIC_RESULT: "success",
    BUILD_RESULT: "success",
    BROWSER_RESULT: "success",
  };
  assert.equal(
    spawnSync("bash", ["-c", run], { env: { ...process.env, ...success } })
      .status,
    0,
  );
  for (const variable of Object.keys(success)) {
    for (const result of ["failure", "cancelled", "skipped", ""]) {
      assert.notEqual(
        spawnSync("bash", ["-c", run], {
          env: { ...process.env, ...success, [variable]: result },
        }).status,
        0,
        variable + ": " + result,
      );
    }
  }
});

test("artifact verification rejects changed or missing bytes, extra files, and the wrong checkout", () => {
  for (const defect of ["none", "tamper", "missing", "extra", "revision"]) {
    const dir = mkdtempSync(join(tmpdir(), "harborline-ci-proof-"));
    try {
      const shell = (cmd: string) =>
        spawnSync("bash", ["-c", cmd], { cwd: dir, encoding: "utf8" });
      const setup = shell(
        "git init -q && git -c user.name=Fixture -c user.email=fixture@example.invalid commit --allow-empty -qm fixture && mkdir -p ci-artifacts/dist ci-artifacts/release",
      );
      assert.equal(setup.status, 0, setup.stderr);
      const fixture = join(dir, "ci-artifacts");
      writeFileSync(join(fixture, "dist", "entry.mjs"), "export {};");
      writeFileSync(
        join(fixture, "release", "fixture.zip"),
        "fictional archive",
      );
      const manifest = shell(
        "cd ci-artifacts && git rev-parse HEAD > revision && find dist release -type f -print0 | sort -z | xargs -0 sha256sum > manifest.sha256",
      );
      assert.equal(manifest.status, 0, manifest.stderr);
      if (defect === "tamper")
        writeFileSync(join(fixture, "dist", "entry.mjs"), "tampered");
      if (defect === "missing") rmSync(join(fixture, "release", "fixture.zip"));
      if (defect === "extra")
        writeFileSync(join(fixture, "dist", "extra.mjs"), "extra");
      if (defect === "revision")
        writeFileSync(join(fixture, "revision"), "wrong");
      const result = shell(verify);
      assert.equal(
        result.status === 0,
        defect === "none",
        defect + ": " + result.stderr,
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test("standalone native cards consume one verified artifact producer without losing their isolated matrix", () => {
  const native = parse(
    readFileSync(".github/workflows/standalone-weather-ha.yaml", "utf8"),
  );
  assert.equal(native.jobs.card.needs, "build-artifacts");
  assert.equal(native.jobs.card.strategy.matrix.card.length, 14);
  assert.equal(native.jobs.card.strategy.matrix.include.length, 4);
  assert.equal(native.jobs.card.strategy["fail-fast"], false);
  assert(
    native.jobs["build-artifacts"].steps.some(
      (step: { run?: string }) =>
        step.run === "bash .github/scripts/build-test-artifacts.sh",
    ),
  );
  assert(
    native.jobs.card.steps.some(
      (step: { run?: string }) =>
        step.run === "bash .github/scripts/verify-test-artifacts.sh",
    ),
  );
  assert(
    native.jobs.card.steps.some(
      (step: { run?: string }) => step.run === "node tests/ha-disposable.ts",
    ),
  );
  assert(
    !native.jobs.card.steps.some(
      (step: { run?: string }) => step.run === "node scripts/package-card.ts",
    ),
  );
});

test("demo matrix preserves both themes, all editor/check groups, original gate and artifact", () => {
  const demo = parse(
    readFileSync(".github/workflows/demo-headings-ha.yaml", "utf8"),
  );
  const shard = demo.jobs["demo-shard"];
  const gate = demo.jobs.disposable;
  assert.deepEqual(shard.strategy.matrix, {
    theme: ["stock", "harborline"],
    suite: ["dashboard", "editors", "device-even", "device-odd"],
  });
  assert.equal(shard.strategy["fail-fast"], false);
  assert.equal(
    shard.steps.find(
      (s: { run?: string }) => s.run === "npm run test:ha:disposable",
    ).env.HARBORLINE_NATIVE_SUITE,
    "${{ matrix.suite }}",
  );
  assert.equal(gate.needs, "demo-shard");
  assert.equal(gate.if, "always()");
  assert.match(gate.steps[0].run, /test "\$DEMO_RESULT" = success/);
  assert.deepEqual(gate.strategy.matrix.theme, shard.strategy.matrix.theme);
  assert.equal(
    gate.steps.at(-1).with.name,
    "fictional-demo-heading-screenshots-${{ matrix.theme }}",
  );
  assert.equal(gate.steps.at(-1).with["if-no-files-found"], "error");
  assert(
    !shard.steps.some((s: Record<string, unknown>) => s["continue-on-error"]),
  );
});
