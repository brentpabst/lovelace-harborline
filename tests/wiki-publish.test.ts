import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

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
