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
  const native = wf.jobs.validate_native.steps;
  assert.deepEqual(wf.jobs.publish.needs, [
    "validate_package",
    "validate_native",
  ]);
  assert.equal(wf.jobs.validate_package.needs, undefined);
  assert.equal(wf.jobs.validate_native.needs, undefined);
  assert.equal(wf.jobs.validate_package.if, undefined);
  assert.equal(wf.jobs.validate_native.if, undefined);
  assert.equal(wf.jobs.publish.if, undefined);
  assert.equal(wf.jobs.validate_native["continue-on-error"], undefined);
  assert.equal(wf.jobs.validate_package["continue-on-error"], undefined);
  assert.equal(
    wf.jobs.validate_package.outputs.zip_sha256,
    "${{ steps.package.outputs.sha256 }}",
  );
  assert.equal(
    wf.jobs.validate_native.outputs.zip_sha256,
    "${{ steps.native_package.outputs.sha256 }}",
  );
  for (const steps of [validation, native]) {
    assert.equal(steps[0].with.ref, "${{ github.sha }}");
    assert.equal(steps[0].with["fetch-depth"], 0);
    assert.equal(steps[0].with["persist-credentials"], false);
    assert(steps.some((step: { run?: string }) => step.run === "npm ci"));
    assert(
      steps.some(
        (step: { run?: string }) => step.run === "npm run setup:chromium",
      ),
    );
    assert(
      steps.some((step: { run?: string }) =>
        step.run?.includes('git rev-parse "$GITHUB_SHA^{commit}"'),
      ),
    );
    assert(
      steps.some((step: { run?: string }) =>
        step.run?.includes("git merge-base --is-ancestor"),
      ),
    );
  }
  assert.equal(
    wf.jobs.validate_package.steps.find(
      (step: { id?: string }) => step.id === "package",
    ).if,
    undefined,
  );
  const nativeGate = native.find(
    (step: { run?: string }) => step.run === "npm run test:ha:disposable",
  );
  assert.equal(nativeGate.if, undefined);
  assert.equal(nativeGate["continue-on-error"], undefined);
  assert.deepEqual(nativeGate.env, {
    HARBORLINE_NATIVE_LAYOUT: "1",
    HARBORLINE_TEST_CALENDAR_PRO_MODULE: ".local/calendar-card-pro-v7.1.0.js",
  });
  const nativeChecksum = native.find(
    (step: { id?: string }) => step.id === "native_package",
  );
  assert(native.indexOf(nativeChecksum) > native.indexOf(nativeGate));
  assert.match(nativeChecksum.run, /sha256sum release\/harborline.zip/);
  assert.equal(nativeChecksum.if, undefined);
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
  for (const steps of [validation, native]) {
    const ccp = steps.find((step: { name?: string }) =>
      step.name?.startsWith("Download exact optional"),
    );
    assert.match(
      ccp.run,
      /2fb1bc91489fe9f770688cceb2579a18988c512cb05de2971560ff8aff884c6b/,
    );
  }
  for (const step of [...validation, ...native].filter(
    (step: { name?: string }) =>
      step.name?.startsWith("Gate release") ||
      step.name?.startsWith("Build and test"),
  ))
    assert.equal(
      step.env.HARBORLINE_TEST_CALENDAR_PRO_MODULE,
      ".local/calendar-card-pro-v7.1.0.js",
    );
  const publish = wf.jobs.publish.steps.find((step: { name?: string }) =>
    step.name?.startsWith("Publish only"),
  );
  assert.equal(
    publish.env.NATIVE_COMMIT,
    "${{ needs.validate_native.outputs.commit }}",
  );
  assert.equal(
    publish.env.RELEASE_COMMIT,
    "${{ needs.validate_package.outputs.commit }}",
  );
  assert.equal(
    publish.env.NATIVE_ZIP_SHA256,
    "${{ needs.validate_native.outputs.zip_sha256 }}",
  );
  assert.equal(
    publish.env.PACKAGE_RESULT,
    "${{ needs.validate_package.result }}",
  );
  assert.equal(
    publish.env.NATIVE_RESULT,
    "${{ needs.validate_native.result }}",
  );
  const publication = publish.run;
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
    const run = (
      published: string,
      existing: string,
      sha = hash,
      nativeCommit = "exact",
      nativeHash = hash,
      nativeResult = "success",
      packageResult = "success",
    ) =>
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
          NATIVE_COMMIT: nativeCommit,
          NATIVE_ZIP_SHA256: nativeHash,
          PACKAGE_RESULT: packageResult,
          NATIVE_RESULT: nativeResult,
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
    for (const nativeCommit of ["", "different"]) {
      writeFileSync(log, "");
      assert.throws(() => run("v0.0.10", "exact", hash, nativeCommit));
      assert.equal(readFileSync(log, "utf8"), "");
    }
    for (const nativeHash of ["", "0".repeat(64)]) {
      writeFileSync(log, "");
      assert.throws(() => run("v0.0.10", "exact", hash, "exact", nativeHash));
      assert.equal(readFileSync(log, "utf8"), "");
    }
    for (const result of ["failure", "cancelled", "skipped", ""]) {
      writeFileSync(log, "");
      assert.throws(() => run("v0.0.10", "exact", hash, "exact", hash, result));
      assert.throws(() =>
        run("v0.0.10", "exact", hash, "exact", hash, "success", result),
      );
      assert.equal(readFileSync(log, "utf8"), "");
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

test("both release source scripts reject a mismatched checkout or unapproved branch before emitting proof", () => {
  const root = mkdtempSync(join(tmpdir(), "harborline-release-source-"));
  const wf = parse(readFileSync(".github/workflows/release.yaml", "utf8"));
  const packageSource = wf.jobs.validate_package.steps.find(
    (step: { id?: string }) => step.id === "version",
  ).run;
  const nativeSource = wf.jobs.validate_native.steps.find(
    (step: { id?: string }) => step.id === "source",
  ).run;
  const git = (...args: string[]) =>
    execFileSync("git", ["-C", root, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  const output = join(root, "output");
  function run(
    script: string,
    sha: string,
    ref = "refs/heads/main",
    version = "v0.0.11",
  ) {
    writeFileSync(output, "");
    execFileSync("bash", ["-c", script], {
      cwd: root,
      stdio: "pipe",
      env: {
        ...process.env,
        GITHUB_SHA: sha,
        GITHUB_REF: ref,
        GITHUB_EVENT_NAME: "workflow_dispatch",
        REQUESTED_VERSION: version,
        GITHUB_OUTPUT: output,
      },
    });
    return readFileSync(output, "utf8");
  }
  try {
    git("init", "-q", "-b", "main");
    writeFileSync(join(root, "fixture"), "first");
    git("add", "fixture");
    git(
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.invalid",
      "commit",
      "-qm",
      "fixture",
    );
    const first = git("rev-parse", "HEAD");
    git("update-ref", "refs/remotes/origin/main", first);
    assert.match(run(packageSource, first), new RegExp("commit=" + first));
    assert.match(run(nativeSource, first), new RegExp("commit=" + first));
    assert.throws(() => run(packageSource, first, "refs/heads/not-main"));
    assert.equal(readFileSync(output, "utf8"), "");
    assert.throws(() =>
      run(packageSource, first, "refs/heads/main", "v0.0.11-rc"),
    );
    assert.equal(readFileSync(output, "utf8"), "");
    writeFileSync(join(root, "fixture"), "different");
    git("add", "fixture");
    git(
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.invalid",
      "commit",
      "-qm",
      "different",
    );
    const second = git("rev-parse", "HEAD");
    for (const script of [packageSource, nativeSource]) {
      assert.throws(() => run(script, first)); // GitHub expected first, HEAD second.
      assert.equal(readFileSync(output, "utf8"), "");
      assert.throws(() => run(script, second)); // HEAD second, not on remote main.
      assert.equal(readFileSync(output, "utf8"), "");
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
