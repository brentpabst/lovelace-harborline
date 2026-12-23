import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  rmSync,
  readFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  parseReleaseRequest,
  readMarkerRequest,
} from "../scripts/release-request.ts";
import { parse } from "yaml";

test("release request schema requires an explicit stable version and boolean Wiki choice", () => {
  assert.deepEqual(parseReleaseRequest('{"version":"v0.0.11"}'), {
    version: "v0.0.11",
    publishWiki: false,
  });
  assert.deepEqual(
    parseReleaseRequest('{"version":"v0.0.11","publishWiki":true}'),
    { version: "v0.0.11", publishWiki: true },
  );
  for (const text of [
    "{}",
    '{"version":"v0.01.1"}',
    '{"version":"v0.0.1-rc"}',
    '{"version":"v0.0.1","publishWiki":"true"}',
    '{"version":"v0.0.1","extra":true}',
  ])
    assert.throws(() => parseReleaseRequest(text));
});

test("only a change to the committed marker's stable version requests release", () => {
  const root = mkdtempSync(join(tmpdir(), "harborline-release-request-"));
  const git = (...args: string[]) =>
    execFileSync("git", ["-C", root, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  const commit = () => {
    git("add", ".");
    git(
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.invalid",
      "commit",
      "-qm",
      "fixture",
    );
    return git("rev-parse", "HEAD");
  };
  try {
    git("init", "-q", "-b", "main");
    mkdirSync(join(root, ".github"));
    const request = join(root, ".github", "release-request.json");
    writeFileSync(join(root, "readme"), "base");
    const base = commit();
    writeFileSync(request, '{"version":"v0.0.11","publishWiki":true}');
    const first = commit();
    assert.deepEqual(readMarkerRequest(base, root), {
      version: "v0.0.11",
      publishWiki: true,
    });
    writeFileSync(join(root, "readme"), "unrelated");
    const second = commit();
    assert.throws(() => readMarkerRequest(first, root), /did not change/);
    writeFileSync(request, '{"version":"v0.0.11","publishWiki":false}');
    const third = commit();
    assert.throws(
      () => readMarkerRequest(second, root),
      /version did not change/,
    );
    writeFileSync(request, '{"version":"v0.0.12"}');
    commit();
    assert.deepEqual(readMarkerRequest(third, root), {
      version: "v0.0.12",
      publishWiki: false,
    });
    writeFileSync(request, '{"version":"v0.0.13"}');
    assert.throws(() => readMarkerRequest(third, root), /uncommitted edits/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("release workflow preserves both earlier triggers and gates the exact artifact and Wiki", () => {
  const wf = parse(readFileSync(".github/workflows/release.yaml", "utf8"));
  assert.deepEqual(wf.on.push, {
    tags: ["v*.*.*"],
    branches: ["main"],
    paths: [".github/release-request.json"],
  });
  const validation = wf.jobs.validate_package.steps;
  const source = validation.find(
    (step: { id?: string }) => step.id === "version",
  ).run;
  assert.match(source, /scripts\/release-request.ts/);
  assert.match(source, /refs\/heads\/main/);
  assert.match(source, /refs\/tags/);
  const wikiCheck = validation.find((step: { name?: string }) =>
    step.name?.startsWith("Verify current Wiki"),
  );
  assert.match(wikiCheck.run, /wiki.ts --check --stage/);
  const ccp = validation.find((step: { name?: string }) =>
    step.name?.startsWith("Download exact optional"),
  );
  assert.match(
    ccp.run,
    /2fb1bc91489fe9f770688cceb2579a18988c512cb05de2971560ff8aff884c6b/,
  );
  for (const step of validation.filter(
    (step: { name?: string }) =>
      step.name?.startsWith("Gate release") ||
      step.name?.startsWith("Build and test"),
  ))
    assert.equal(
      step.env.HARBORLINE_TEST_CALENDAR_PRO_MODULE,
      ".local/calendar-card-pro-v7.1.0.js",
    );
  const publication = wf.jobs.publish.steps.find((step: { name?: string }) =>
    step.name?.startsWith("Publish only"),
  ).run;
  assert.match(publication, /sha256sum --check/);
  assert.match(publication, /--paginate/);
  assert.match(publication, /matching or newer stable release/);
  assert.match(publication, /--verify-tag/);
  assert(!publication.includes("PATCH"));
  assert.deepEqual(wf.jobs.publish_wiki.needs, ["validate_package", "publish"]);
  assert.equal(
    wf.jobs.publish_wiki.steps[0].with.ref,
    "${{ needs.validate_package.outputs.commit }}",
  );
  assert.equal(
    wf.jobs.publish_wiki.steps[2].env.WIKI_SOURCE,
    "${{ needs.validate_package.outputs.commit }}",
  );
  for (const job of Object.values(wf.jobs) as { steps: { run?: string }[] }[])
    for (const step of job.steps)
      if (step.run) execFileSync("bash", ["-n"], { input: step.run });
});

test("publication script fails closed on duplicate, older or conflicting tags and releases only a validated artifact", () => {
  const root = mkdtempSync(join(tmpdir(), "harborline-release-publish-"));
  const workflow = parse(
    readFileSync(".github/workflows/release.yaml", "utf8"),
  );
  const script = workflow.jobs.publish.steps.find((step: { name?: string }) =>
    step.name?.startsWith("Publish only"),
  ).run;
  try {
    mkdirSync(join(root, "release"));
    writeFileSync(join(root, "release", "harborline.zip"), "fixture");
    const hash = execFileSync(
      "sha256sum",
      [join(root, "release", "harborline.zip")],
      { encoding: "utf8" },
    ).split(" ")[0];
    const gh = join(root, "gh");
    const log = join(root, "commands");
    writeFileSync(
      gh,
      `#!/bin/bash
set -eu
printf '%s\\n' "$*" >> "$LOG"
if [[ "$1" == api && "$2" == --paginate ]]; then
  printf '%s\\n' "$PUBLISHED"
elif [[ "$1" == api && "$2" == *git/ref/tags/* ]]; then
  printf '{"object":{"sha":"%s","type":"commit"}}\\n' "$EXISTING"
elif [[ "$1" == release && "$2" == create ]]; then
  exit 0
else
  exit 9
fi
`,
      { mode: 0o755 },
    );
    const run = (published: string, existing: string, sha = hash) =>
      execFileSync("bash", ["-c", script], {
        cwd: root,
        stdio: "pipe",
        env: {
          ...process.env,
          PATH: root + ":" + process.env.PATH,
          LOG: log,
          PUBLISHED: published,
          EXISTING: existing,
          GH_REPO: "fixture/fixture",
          RELEASE_TAG: "v0.0.11",
          RELEASE_COMMIT: "exact",
          ZIP_SHA256: sha,
          GITHUB_REF: "refs/heads/main",
        },
      });
    for (const [published, existing, sha] of [
      ["v0.0.11", "exact", hash],
      ["v0.0.12", "exact", hash],
      ["v0.0.9", "wrong", hash],
      ["v0.0.9", "exact", "0".repeat(64)],
    ]) {
      writeFileSync(log, "");
      assert.throws(() => run(published, existing, sha));
      assert(!readFileSync(log, "utf8").includes("release create"));
    }
    writeFileSync(log, "");
    run("v0.0.10", "exact");
    assert.match(
      readFileSync(log, "utf8"),
      /release create v0.0.11 release\/harborline.zip --verify-tag --generate-notes/,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
