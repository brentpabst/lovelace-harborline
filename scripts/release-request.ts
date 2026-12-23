import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const marker = ".github/release-request.json";
const versionPattern = /^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/;

export function parseReleaseRequest(text: string): {
  version: string;
  publishWiki: boolean;
} {
  const value: unknown = JSON.parse(text);
  assert(
    value && typeof value === "object" && !Array.isArray(value),
    "Release marker must be a JSON object",
  );
  const fields = value as Record<string, unknown>;
  assert(
    Object.keys(fields).every(
      (key) => key === "version" || key === "publishWiki",
    ),
    "Unknown release marker field",
  );
  assert(
    typeof fields.version === "string" && versionPattern.test(fields.version),
    "Require a stable release version",
  );
  assert(
    fields.publishWiki === undefined || typeof fields.publishWiki === "boolean",
    "publishWiki must be boolean",
  );
  return { version: fields.version, publishWiki: fields.publishWiki === true };
}

/** Require a committed marker change for this main push, not persistent file presence. */
export function readMarkerRequest(before: string, cwd = process.cwd()) {
  assert(
    /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(before) && !/^0+$/.test(before),
    "Missing prior push commit",
  );
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  git("cat-file", "-e", before + "^{commit}");
  git("merge-base", "--is-ancestor", before, "HEAD");
  assert.equal(
    git("diff", "--name-only", before, "HEAD", "--", marker),
    marker,
    "Release request marker did not change in this push",
  );
  const current = parseReleaseRequest(git("show", "HEAD:" + marker));
  assert.equal(
    readFileSync(resolve(cwd, marker), "utf8").trim(),
    git("show", "HEAD:" + marker),
    "Release request has uncommitted edits",
  );
  const priorPath = git("ls-tree", "--name-only", before, "--", marker);
  if (priorPath)
    assert.notEqual(
      parseReleaseRequest(git("show", before + ":" + marker)).version,
      current.version,
      "Release request version did not change",
    );
  return current;
}

if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
)
  console.log(JSON.stringify(readMarkerRequest(process.argv[2] ?? "")));
