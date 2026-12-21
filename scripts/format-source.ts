/** Apply default Prettier only to reviewed source paths. No generated files. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { lstat, readFile, realpath, writeFile } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { ESLint } from "eslint";
import { check, format, getFileInfo } from "prettier";

const root = fileURLToPath(new URL("../", import.meta.url));
const scriptExtension = /\.(?:[cm]?[jt]s|[jt]sx)$/;

const splitPaths = (output: string) => output.split("\0").filter(Boolean);

export function changedSourcePaths(cwd: string, base = "HEAD"): string[] {
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd, encoding: "utf8" });
  const commit = git(
    "rev-parse",
    "--verify",
    "--end-of-options",
    `${base}^{commit}`,
  ).trim();
  const tracked = git(
    "diff",
    "--name-only",
    "--diff-filter=ACMRT",
    "-z",
    commit,
    "--",
  );
  const added = git("ls-files", "--others", "--exclude-standard", "-z");
  return [...new Set([...splitPaths(tracked), ...splitPaths(added)])].sort();
}

export function createSourceFormatLinter(cwd = root): ESLint {
  return new ESLint({
    cwd,
    overrideConfigFile: resolve(root, "eslint.prettier.config.mjs"),
  });
}

type SourceFile = { path: string; display: string };

function inCheckout(rootPath: string, file: string) {
  const path = relative(rootPath, file);
  return (
    path && path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path)
  );
}

export async function selectedSourceFiles(
  cwd: string,
  entries: string[],
): Promise<SourceFile[]> {
  const selected: SourceFile[] = [];
  const realRoot = await realpath(cwd);
  for (const entry of [...new Set(entries)].sort()) {
    const path = resolve(cwd, entry);
    assert(
      inCheckout(cwd, path),
      `Formatting path is outside the checkout: ${entry}`,
    );
    const display = relative(cwd, path);
    const info = await getFileInfo(path, {
      ignorePath: [resolve(cwd, ".gitignore"), resolve(cwd, ".prettierignore")],
      resolveConfig: false,
    });
    if (info.ignored) continue;
    assert(
      (await lstat(path)).isFile(),
      `Pass regular source files, not directories or links: ${display}`,
    );
    assert(
      inCheckout(realRoot, await realpath(path)),
      `Formatting path leaves the checkout: ${display}`,
    );
    if (info.inferredParser) selected.push({ path, display });
  }
  return selected;
}

async function run() {
  const { values, positionals } = parseArgs({
    options: {
      check: { type: "boolean" },
      write: { type: "boolean" },
      base: { type: "string" },
    },
    allowPositionals: true,
  });
  assert(
    Boolean(values.check) !== Boolean(values.write),
    "Choose --check or --write",
  );
  assert(
    !values.base || !positionals.length,
    "Use either --base or explicit file paths",
  );
  const files = await selectedSourceFiles(
    root,
    positionals.length ? positionals : changedSourcePaths(root, values.base),
  );
  const scripts: string[] = [];
  const issues: string[] = [];
  for (const { path, display } of files) {
    if (values.check && scriptExtension.test(path)) {
      scripts.push(path);
      continue;
    }
    const source = await readFile(path, "utf8");
    if (values.write) {
      const output = await format(source, { filepath: path });
      if (source !== output) {
        await writeFile(path, output, "utf8");
        console.log(`Formatted ${display}`);
      }
    } else if (!(await check(source, { filepath: path }))) {
      issues.push(`${display}: Prettier formatting differs`);
    }
  }
  if (scripts.length) {
    const results = await createSourceFormatLinter().lintFiles(scripts);
    for (const result of results) {
      for (const message of result.messages) {
        if (message.severity === 2) {
          issues.push(
            `${relative(root, result.filePath)}:${message.line ?? 1}:${message.column ?? 1} ${message.ruleId ?? "eslint"}: ${message.message}`,
          );
        }
      }
    }
  }
  if (issues.length) {
    console.error(issues.join("\n"));
    console.error("Run npm run format for these source files.");
    process.exitCode = 1;
  } else if (values.check) {
    console.log(
      `Prettier checked ${files.length} source file(s) with default rules.`,
    );
  }
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === resolve(process.argv[1])
) {
  await run();
}
