/** Parse and compare full-runtime `tsc --strict` output for issue #342 debt tracking. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

const SOURCE_DIAGNOSTIC =
  /^(?<file>src\/[^(]+)\(\d+,\d+\): error (?<code>TS\d+):/;

export type RuntimeStrictDebtSnapshot = {
  exitCode: number;
  total: number;
  byCode: Record<string, number>;
  byFile: Record<string, Record<string, number>>;
  unparsedDiagnosticLines: string[];
};

export type RuntimeStrictDebtBaseline = {
  totalDiagnostics: number;
  diagnosticsByCode: Record<string, number>;
  diagnosticsByFile: Record<string, Record<string, number>>;
};

export function normalizeDiagnosticLine(line: string): string {
  return line.replace(/\\/g, "/");
}

export function parseRuntimeStrictDebtOutput(
  output: string,
): Omit<RuntimeStrictDebtSnapshot, "exitCode"> {
  const byCode: Record<string, number> = {};
  const byFile: Record<string, Record<string, number>> = {};
  const unparsedDiagnosticLines: string[] = [];
  let total = 0;
  for (const raw of output.split(/\r?\n/)) {
    const line = normalizeDiagnosticLine(raw);
    if (!line.trim()) continue;
    const match = SOURCE_DIAGNOSTIC.exec(line);
    if (match?.groups) {
      total += 1;
      const { file, code } = match.groups;
      byCode[code] = (byCode[code] ?? 0) + 1;
      byFile[file] ??= {};
      byFile[file][code] = (byFile[file][code] ?? 0) + 1;
      continue;
    }
    if (/error TS\d+/.test(line)) unparsedDiagnosticLines.push(line);
  }
  return { total, byCode, byFile, unparsedDiagnosticLines };
}

export function runRuntimeStrictDebtCheck(
  root = resolve("."),
): RuntimeStrictDebtSnapshot {
  const tsc = resolve(root, "node_modules/typescript/bin/tsc");
  let output: string;
  let exitCode = 0;
  try {
    output = execFileSync(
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
      status?: number | null;
      signal?: NodeJS.Signals | null;
      stdout?: string;
      stderr?: string;
    };
    if (failed.signal) {
      throw new Error(
        `tsc terminated by signal ${failed.signal} without a complete diagnostic report`,
        { cause: error },
      );
    }
    exitCode = failed.status ?? 1;
    output = `${failed.stdout ?? ""}${failed.stderr ?? ""}`;
    if (!output.trim()) {
      throw new Error(
        `tsc exited ${exitCode} without compiler output (config or invocation failure)`,
        { cause: error },
      );
    }
  }
  const parsed = parseRuntimeStrictDebtOutput(output);
  if (parsed.unparsedDiagnosticLines.length > 0) {
    throw new Error(
      `Unparsed TypeScript diagnostics (refuse fail-open ratchet):\n${parsed.unparsedDiagnosticLines.join("\n")}`,
    );
  }
  if (parsed.total === 0) {
    throw new Error(
      exitCode === 0
        ? "Expected measured runtime strict debt on main migration path"
        : `tsc exited ${exitCode} without parseable src/ strict diagnostics`,
    );
  }
  if (exitCode !== 0 && exitCode !== 2) {
    throw new Error(
      `Unexpected tsc exit ${exitCode} with ${parsed.total} src/ strict diagnostics`,
    );
  }
  return { exitCode, ...parsed };
}

export function assertRuntimeStrictDebtRatchet(
  measured: RuntimeStrictDebtSnapshot,
  baseline: RuntimeStrictDebtBaseline,
): void {
  assert.ok(
    measured.total <= baseline.totalDiagnostics,
    `strict diagnostics regressed: ${measured.total} > ${baseline.totalDiagnostics}`,
  );
  for (const code of Object.keys(measured.byCode)) {
    assert.ok(
      Object.hasOwn(baseline.diagnosticsByCode, code),
      `new strict diagnostic code ${code} (${measured.byCode[code]})`,
    );
    const allowed = baseline.diagnosticsByCode[code];
    const current = measured.byCode[code];
    assert.ok(current <= allowed, `${code} regressed: ${current} > ${allowed}`);
  }
  for (const file of Object.keys(measured.byFile)) {
    assert.ok(
      Object.hasOwn(baseline.diagnosticsByFile, file),
      `new strict diagnostic file ${file}`,
    );
    const baseFile = baseline.diagnosticsByFile[file];
    for (const [code, count] of Object.entries(measured.byFile[file])) {
      const allowed = baseFile[code] ?? 0;
      assert.ok(
        count <= allowed,
        `${file} ${code} regressed: ${count} > ${allowed}`,
      );
    }
  }
}
