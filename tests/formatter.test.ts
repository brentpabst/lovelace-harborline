import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { format } from "prettier";
import {
  changedSourcePaths,
  createSourceFormatLinter,
  selectedSourceFiles,
} from "../scripts/format-source.ts";
import { root } from "../scripts/release-model.ts";

test("the ESLint Prettier rule rejects unformatted TypeScript and accepts the default output", async () => {
  assert.deepEqual(
    JSON.parse(readFileSync(resolve(root, ".prettierrc.json"), "utf8")),
    {},
  );
  const source = "const options={ compact:true }\nexport{options}";
  const filePath = "tests/format-probe.ts";
  const lint = createSourceFormatLinter();
  const [bad] = await lint.lintText(source, { filePath });
  assert(
    bad.messages.some(
      (message) =>
        message.ruleId === "prettier/prettier" && message.severity === 2,
    ),
  );
  const fixed = await format(source, { filepath: filePath });
  const [good] = await lint.lintText(fixed, { filePath });
  assert.equal(good.errorCount, 0);
});

test("changed-file selection preserves unrelated source and ignores build outputs", async () => {
  const cwd = mkdtempSync(join(tmpdir(), "harborline-format-scope-"));
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd, encoding: "utf8" });
  try {
    writeFileSync(join(cwd, ".gitignore"), "/dist/\n");
    writeFileSync(join(cwd, ".prettierignore"), "/package-lock.json\n");
    writeFileSync(join(cwd, "unchanged.ts"), "const old={a:1}");
    writeFileSync(join(cwd, "edited file.ts"), "const old=1");
    writeFileSync(join(cwd, "deleted.ts"), "const gone=1");
    writeFileSync(join(cwd, "package-lock.json"), "{}");
    git("init", "-q");
    git("add", ".");
    git(
      "-c",
      "user.name=Harborline Fixture",
      "-c",
      "user.email=fixture@example.invalid",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "-qm",
      "Baseline",
    );
    const base = git("rev-parse", "HEAD").trim();
    writeFileSync(join(cwd, "edited file.ts"), "const changed=2");
    writeFileSync(join(cwd, "added.mts"), "const added=2");
    writeFileSync(join(cwd, "package-lock.json"), '{"fixture":true}');
    rmSync(join(cwd, "deleted.ts"));
    mkdirSync(join(cwd, "dist"));
    writeFileSync(join(cwd, "dist", "bundle.js"), "const generated=1");
    git("add", "edited file.ts");
    const paths = changedSourcePaths(cwd, base);
    assert.deepEqual(paths, [
      "added.mts",
      "edited file.ts",
      "package-lock.json",
    ]);
    const selected = await selectedSourceFiles(cwd, [
      ...paths,
      "dist/bundle.js",
    ]);
    assert.deepEqual(
      selected.map((file) => file.display),
      ["added.mts", "edited file.ts"],
    );
    assert.equal(
      readFileSync(join(cwd, "unchanged.ts"), "utf8"),
      "const old={a:1}",
    );
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
