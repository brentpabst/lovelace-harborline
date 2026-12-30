import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { resolve } from "node:path";
import {
  assertRuntimeStrictDebtRatchet,
  parseRuntimeStrictDebtOutput,
  runRuntimeStrictDebtCheck,
  type RuntimeStrictDebtBaseline,
} from "../scripts/runtime-strict-debt.ts";

const tsc = resolve("node_modules/typescript/bin/tsc");
const root = resolve(".");

test("runtime strict tranche 1 compiles with strict true", () => {
  execFileSync(
    process.execPath,
    [tsc, "-p", "tsconfig.runtime.strict-tranche1.json", "--pretty", "false"],
    { cwd: root, stdio: "inherit" },
  );
});

test("full runtime strict debt ratchet matches pinned baseline (fail closed)", () => {
  const baseline = JSON.parse(
    readFileSync(
      new URL("./fixtures/runtime-strict-debt-baseline.json", import.meta.url),
      "utf8",
    ),
  ) as RuntimeStrictDebtBaseline & { baseCommit?: string };
  const measured = runRuntimeStrictDebtCheck(root);
  assert.ok(
    measured.total <= baseline.totalDiagnostics,
    `strict diagnostics regressed: ${measured.total} > ${baseline.totalDiagnostics}`,
  );
  assertRuntimeStrictDebtRatchet(measured, baseline);
});

test("runtime strict debt parser rejects unparsed compiler output", () => {
  const parsed = parseRuntimeStrictDebtOutput(
    "error TS5023: Unknown compiler option '--nope'.\n",
  );
  assert.equal(parsed.total, 0);
  assert.equal(parsed.unparsedDiagnosticLines.length, 1);
});

test("runtime strict debt parser counts Windows paths and new-code regression", () => {
  const sample = [
    "src\\features\\climate.mts(1,1): error TS7006: Parameter 'x' implicitly has an 'any' type.",
    "src/features/climate.mts(2,1): error TS2345: Argument of type 'string' is not assignable to parameter of type 'number'.",
    "src/features/new-file.mts(1,1): error TS2322: Type 'string' is not assignable to type 'number'.",
  ].join("\n");
  const parsed = parseRuntimeStrictDebtOutput(sample);
  assert.equal(parsed.total, 3);
  assert.equal(parsed.byFile["src/features/climate.mts"]?.TS7006, 1);
  assert.equal(parsed.byFile["src/features/new-file.mts"]?.TS2322, 1);
  const baseline: RuntimeStrictDebtBaseline = {
    totalDiagnostics: 2,
    diagnosticsByCode: { TS7006: 1, TS2345: 1 },
    diagnosticsByFile: {
      "src/features/climate.mts": { TS7006: 1, TS2345: 1 },
    },
  };
  assert.throws(() =>
    assertRuntimeStrictDebtRatchet({ exitCode: 2, ...parsed }, baseline),
  );
});

test("runtime strict debt ratchet allows decreases when a code bucket shrinks", () => {
  const measured = {
    exitCode: 2 as const,
    total: 1,
    byCode: { TS7006: 1 },
    byFile: { "src/features/climate.mts": { TS7006: 1 } },
    unparsedDiagnosticLines: [] as string[],
  };
  const baseline: RuntimeStrictDebtBaseline = {
    totalDiagnostics: 3,
    diagnosticsByCode: { TS7006: 2, TS2345: 1 },
    diagnosticsByFile: {
      "src/features/climate.mts": { TS7006: 2, TS2345: 1 },
    },
  };
  assertRuntimeStrictDebtRatchet(measured, baseline);
});
