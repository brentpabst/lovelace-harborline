import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { resolve } from "node:path";

const tsc = resolve("node_modules/typescript/bin/tsc");
const root = resolve(".");

function runtimeStrictDiagnostics(): {
  total: number;
  byCode: Record<string, number>;
} {
  let output = "";
  try {
    execFileSync(
      process.execPath,
      [
        tsc,
        "-p",
        "tsconfig.runtime.json",
        "--noEmit",
        "--pretty",
        "false",
        "--strict",
      ],
      { cwd: root, encoding: "utf8" },
    );
  } catch (error) {
    const failed = error as NodeJS.ErrnoException & {
      stdout?: string;
      stderr?: string;
    };
    output = `${failed.stdout ?? ""}${failed.stderr ?? ""}`;
    if (!output.trim()) throw error;
  }
  const byCode: Record<string, number> = {};
  let total = 0;
  for (const line of output.split(/\r?\n/)) {
    const match = /^src\/.+\((\d+),(\d+)\): error (TS\d+):/.exec(line);
    if (!match) continue;
    total += 1;
    byCode[match[3]] = (byCode[match[3]] ?? 0) + 1;
  }
  return { total, byCode };
}

test("runtime strict tranche 1 compiles with strict true", () => {
  execFileSync(
    process.execPath,
    [tsc, "-p", "tsconfig.runtime.strict-tranche1.json", "--pretty", "false"],
    { cwd: root, stdio: "inherit" },
  );
});

test("full runtime strict debt does not exceed the recorded baseline", () => {
  const baseline = JSON.parse(
    readFileSync(
      new URL("./fixtures/runtime-strict-debt-baseline.json", import.meta.url),
      "utf8",
    ),
  ) as { totalDiagnostics: number; diagnosticsByCode: Record<string, number> };
  const measured = runtimeStrictDiagnostics();
  assert.ok(
    measured.total <= baseline.totalDiagnostics,
    `strict diagnostics regressed: ${measured.total} > ${baseline.totalDiagnostics}`,
  );
  for (const [code, count] of Object.entries(baseline.diagnosticsByCode)) {
    const current = measured.byCode[code] ?? 0;
    assert.ok(current <= count, `${code} regressed: ${current} > ${count}`);
  }
});
