import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { parse } from "yaml";
import { assertWikiRuntimeTree } from "../scripts/wiki-provenance.ts";

test("Wiki sync updates managed files, preserves other pages, and is idempotent", () => {
  const root = mkdtempSync(join(tmpdir(), "harborline-wiki-test-"));
  const wiki = join(root, "wiki");
  const staged = join(root, "staged");
  const git = (...args: string[]) =>
    execFileSync("git", ["-C", wiki, ...args], { encoding: "utf8" });
  const sync = () =>
    execFileSync(
      "bash",
      ["scripts/wiki-publish.sh", "copy-local", staged, wiki],
      {
        env: { ...process.env, RUNNER_TEMP: root },
      },
    );
  const record = () =>
    git(
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.invalid",
      "commit",
      "-qm",
      "fixture",
    );
  try {
    mkdirSync(wiki);
    mkdirSync(join(staged, "images"), { recursive: true });
    writeFileSync(join(wiki, "Unmanaged.md"), "Keep this page.\n");
    git("init", "-q");
    git("add", "Unmanaged.md");
    record();
    writeFileSync(join(staged, "Home.md"), "# Fictional Home\n");
    writeFileSync(
      join(staged, "images", "sample.png"),
      "Synthetic sync fixture",
    );
    writeFileSync(join(staged, "illustration-manifest.json"), "{}\n");
    sync();
    assert.deepEqual(
      git("diff", "--cached", "--name-only").trim().split("\n"),
      ["Home.md", "illustration-manifest.json", "images/sample.png"],
    );
    assert.equal(
      readFileSync(join(wiki, "Unmanaged.md"), "utf8"),
      "Keep this page.\n",
    );
    record();
    sync();
    assert.equal(git("status", "--porcelain"), "");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("Wiki check and stage provenance targets the checked-out commit's src tree, not worktree or PR branch", () => {
  const root = mkdtempSync(join(tmpdir(), "harborline-wiki-tree-"));
  const git = (...args: string[]) =>
    execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();
  const commit = () =>
    git(
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.invalid",
      "commit",
      "-qm",
      "fixture",
    );
  try {
    git("init", "-q", "-b", "main");
    mkdirSync(join(root, "src"));
    writeFileSync(join(root, "src", "runtime.ts"), "initial");
    git("add", "src");
    commit();
    const initial = git("rev-parse", "HEAD:src");
    git("switch", "-qc", "feature");
    writeFileSync(join(root, "src", "feature.ts"), "feature");
    git("add", "src");
    commit();
    const feature = git("rev-parse", "HEAD:src");
    git("switch", "-q", "main");
    writeFileSync(join(root, "src", "main.ts"), "base");
    git("add", "src");
    commit();
    git(
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.invalid",
      "merge",
      "--no-ff",
      "-q",
      "feature",
    );
    const mergeTree = git("rev-parse", "HEAD:src");
    assert.notEqual(mergeTree, feature);
    assertWikiRuntimeTree(mergeTree, root);
    assert.throws(
      () => assertWikiRuntimeTree(initial, root),
      /Re-capture the current card runtime/,
    );
    assert.throws(
      () => assertWikiRuntimeTree(feature, root),
      /Re-capture the current card runtime/,
    );
    writeFileSync(join(root, "src", "runtime.ts"), "dirty");
    git("add", "src");
    assertWikiRuntimeTree(mergeTree, root);
    assert.throws(
      () => assertWikiRuntimeTree(git("write-tree"), root),
      /Re-capture the current card runtime/,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("Both Wiki CLI check and staging reject a stale committed runtime before publishing", () => {
  const root = mkdtempSync(join(tmpdir(), "harborline-wiki-cli-"));
  const script = resolve("scripts/wiki.ts");
  const git = (...args: string[]) => execFileSync("git", ["-C", root, ...args]);
  try {
    git("init", "-q");
    mkdirSync(join(root, "src"));
    writeFileSync(
      join(root, "src", "fixture.ts"),
      "different committed runtime",
    );
    git("add", "src");
    git(
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.invalid",
      "commit",
      "-qm",
      "fixture",
    );
    symlinkSync(resolve("docs"), join(root, "docs"), "dir");
    for (const args of [
      ["--check"],
      ["--check", "--stage", join(root, "staged")],
    ]) {
      assert.throws(
        () =>
          execFileSync(process.execPath, [script, ...args], {
            cwd: root,
            stdio: "pipe",
          }),
        (error: unknown) => {
          assert(error instanceof Error);
          assert.match(
            String((error as Error & { stderr: Buffer }).stderr),
            /Re-capture the current card runtime before checking or publishing the Wiki/,
          );
          return true;
        },
      );
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("Native capture is independent of branch naming and the stale Wiki reference check", () => {
  const workflow = parse(
    readFileSync(".github/workflows/home-assistant-e2e.yaml", "utf8"),
  );
  assert(workflow.on.pull_request.paths.includes("src/**"));
  assert("workflow_dispatch" in workflow.on);
  const job = workflow.jobs["native-shard"];
  assert.equal(job.needs, undefined);
  assert.deepEqual(job.strategy.matrix.suite, [
    "phone-tablet",
    "desktop",
    "gallery",
    "editors",
    "device-even",
    "device-odd",
  ]);
  assert.equal(job.strategy["fail-fast"], false);
  const capture = job.steps.find(
    (step: { run?: string }) => step.run === "npm run test:ha:disposable",
  );
  assert.equal(
    capture.env.HARBORLINE_WIKI_ARTIFACTS,
    "${{ matrix.suite == 'gallery' && '.local/wiki-native-artifacts/images' || '' }}",
  );
  assert.equal(capture.env.HARBORLINE_NATIVE_SUITE, "${{ matrix.suite }}");
  assert.equal(capture.env.HARBORLINE_VERIFY_THEME, "1");
  const gate = workflow.jobs["home-assistant"];
  assert.equal(gate.name, "Merge gate: native dashboard and gallery");
  assert.equal(gate.needs, "native-shard");
  assert.equal(gate.if, "always()");
  assert.match(gate.steps[0].run, /test "\$NATIVE_RESULT" = success/);
  const artifact = gate.steps.find((step: { uses?: string }) =>
    step.uses?.startsWith("actions/upload-artifact@"),
  );
  assert.equal(artifact.with.name, "fictional-dashboard-screenshots-node-24");
  assert.equal(artifact.with["if-no-files-found"], "error");
  assert.match(
    artifact.with.path,
    /wiki-native-artifacts\/illustration-manifest.json/,
  );
});
