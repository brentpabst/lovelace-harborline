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

test("portable Chromium and the four native WebKit checks run in separate mandatory lanes and preserve the combined gallery", () => {
  const steps = workflow.jobs.browser.steps;
  const chromium = steps.find((step: { run?: string }) =>
    step.run?.includes("--engine-suite chromium"),
  );
  const webkit = steps.find((step: { run?: string }) =>
    step.run?.includes("--engine-suite webkit"),
  );
  assert.equal(chromium.if, "matrix.lane == 'portable'");
  assert.equal(webkit.if, "matrix.lane == 'webkit'");
  assert.equal(chromium.env.HARBORLINE_CLIMATE_WEBKIT, undefined);
  assert.equal(
    webkit.env.HARBORLINE_VISUAL_ARTIFACTS,
    chromium.env.HARBORLINE_VISUAL_ARTIFACTS,
  );
  const install = steps.find((step: { run?: string }) =>
    step.run?.includes("playwright install --with-deps webkit"),
  );
  assert.equal(install.if, "matrix.lane == 'webkit'");
  const uploads = steps.filter((step: { with?: { name?: string } }) =>
    step.with?.name?.startsWith("portable-visual-gallery"),
  );
  assert.deepEqual(
    uploads.map((step: { with: { name: string } }) => step.with.name),
    ["portable-visual-gallery-chromium", "portable-visual-gallery-webkit"],
  );
  assert.equal(uploads[0].with["if-no-files-found"], "error");
  assert.equal(uploads[1].with["if-no-files-found"], "error");
  const downloads = gate.steps.filter((step: { uses?: string }) =>
    step.uses?.startsWith("actions/download-artifact@"),
  );
  assert.deepEqual(
    downloads.map(
      (step: { with: { name: string; path: string } }) => step.with,
    ),
    [
      {
        name: "portable-visual-gallery-chromium",
        path: ".local/portable-visual-gallery",
      },
      {
        name: "portable-visual-gallery-webkit",
        path: ".local/portable-visual-gallery/webkit",
      },
    ],
  );
  const combined = gate.steps.find(
    (step: { with?: { name?: string } }) =>
      step.with?.name === "portable-visual-gallery",
  );
  assert.equal(combined.with["if-no-files-found"], "error");
  assert.equal(combined.if, "needs.browser.result == 'success'");
  assert.equal(gate.steps.at(-1).if, "always()");
});

test("the aggregate job rejects any failure, cancellation or skipped lane", () => {
  const run = gate.steps.find(
    (step: { env?: { STATIC_RESULT?: string } }) => step.env?.STATIC_RESULT,
  ).run as string;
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

test("standalone native card groups consume one verified artifact producer and fail closed", () => {
  const native = parse(
    readFileSync(".github/workflows/standalone-weather-ha.yaml", "utf8"),
  );
  const grouped = native.jobs["grouped-cards"];
  const gate = native.jobs.card;
  assert.equal(grouped.needs, "build-artifacts");
  assert.deepEqual(grouped.strategy.matrix.group, [0, 1, 2, 3, 4, 5]);
  assert.equal(grouped.strategy["fail-fast"], false);
  assert.deepEqual(gate.needs, ["build-artifacts", "grouped-cards"]);
  assert.match(gate.if, /^always\(\)/);
  assert.match(
    gate.steps[0].run,
    /test "\$BUILD_RESULT" = success && test "\$GROUP_RESULT" = success/,
  );
  assert(
    native.jobs["build-artifacts"].steps.some(
      (step: { run?: string }) =>
        step.run === "bash .github/scripts/build-test-artifacts.sh",
    ),
  );
  assert(
    grouped.steps.some(
      (step: { run?: string }) =>
        step.run === "bash .github/scripts/verify-test-artifacts.sh",
    ),
  );
  assert(
    grouped.steps.some(
      (step: { run?: string }) =>
        step.run ===
        "node tests/run-native-standalone-group.ts ${{ matrix.group }}",
    ),
  );
  assert(
    !grouped.steps.some(
      (step: { run?: string }) => step.run === "node scripts/package-card.ts",
    ),
  );
  const artifacts = gate.steps
    .filter((step: { uses?: string }) =>
      step.uses?.startsWith("actions/upload-artifact@"),
    )
    .map((step: { with: { name: string } }) => step.with.name);
  assert.deepEqual(
    artifacts.sort(),
    [
      "embedded-card-graph-harborline",
      "embedded-card-absent-stock",
      "station-camera-placeholder-harborline",
      "station-camera-placeholder-stock",
      "configurable-drawer-harborline-card-harborline",
      "configurable-drawer-harborline-card-stock",
      "configurable-drawer-harborline-header-harborline",
      "configurable-drawer-harborline-header-stock",
      "native-standalone-receipts",
    ].sort(),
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
