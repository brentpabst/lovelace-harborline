import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

/** Compare to the exact checkout, including GitHub's synthetic PR merge commit. */
export function assertWikiRuntimeTree(
  runtimeTree: string,
  cwd = process.cwd(),
) {
  const expected = execFileSync("git", ["rev-parse", "HEAD:src"], {
    cwd,
    encoding: "utf8",
  }).trim();
  assert.equal(
    runtimeTree,
    expected,
    "Re-capture the current card runtime before checking or publishing the Wiki",
  );
}
