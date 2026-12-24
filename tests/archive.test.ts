import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { unzipSync, zipSync } from "fflate";
import { includeRootLicense, sha256 } from "../scripts/build.ts";
import {
  createRuntimeArchive,
  createVersionedRuntimeArchive,
  marketplaceMetadata,
  verifyRuntimeArchive,
} from "../scripts/package-release.ts";
import { checkedYaml, isObject, root } from "../scripts/release-model.ts";

test("Marketplace metadata points at the entry and requires the ZIP-capable Home Assistant version", () => {
  const metadata = JSON.parse(readFileSync(resolve(root, "hacs.json"), "utf8"));
  assert.deepEqual(marketplaceMetadata(metadata), {
    entry: "harborline.js",
    archive: "harborline.zip",
  });
  assert.throws(
    () => marketplaceMetadata({ ...metadata, homeassistant: "2026.11.5" }),
    /2026.12/,
  );
  assert.throws(
    () => marketplaceMetadata({ ...metadata, filename: "harborline.zip" }),
    /JavaScript entry/,
  );
  assert.throws(
    () => marketplaceMetadata({ ...metadata, zip_release: true }),
    /native Marketplace dashboard/,
  );
  assert.throws(
    () => marketplaceMetadata({ ...metadata, content_in_root: true }),
    /native Marketplace dashboard/,
  );
});

test("a reproducible ZIP contains the entry and every emitted dependency as verified bytes", () => {
  const { entry, sha256 } = JSON.parse(
    readFileSync(resolve(root, "release/build-manifest.json"), "utf8"),
  ) as {
    entry: string;
    sha256: Record<string, string>;
  };
  const dir = resolve(root, "dist");
  const first = createRuntimeArchive(dir, entry);
  assert.deepEqual(first, createRuntimeArchive(dir, entry));
  assert.equal(
    verifyRuntimeArchive(first, entry, sha256),
    Object.keys(sha256).length,
  );
  const contents = unzipSync(first);
  assert(!Object.hasOwn(contents, "assets/dashboard/styles/theme/fonts.css"));
  for (const path of [
    "harborline.js",
    "features/activity.mjs",
    "styles/drawers.css",
    "assets/dashboard/weather-ambient.js",
  ]) {
    assert(Object.hasOwn(contents, path), path);
  }
  assert(
    !Object.keys(contents).some((path) =>
      /^(?:dist|src|release)\/|\.(?:ts|mts|ya?ml|json)$/.test(path),
    ),
  );
  const withoutCSS = Object.fromEntries(
    Object.entries(contents).filter(([path]) => path !== "styles/drawers.css"),
  );
  assert.throws(
    () => verifyRuntimeArchive(zipSync(withoutCSS), entry, sha256),
    /exactly the verified runtime tree/,
  );
});

test("Marketplace ZIP keeps the existing public appliance stylesheet path", () => {
  const manifest = JSON.parse(
    readFileSync(resolve(root, "release/build-manifest.json"), "utf8"),
  ) as { entry: string; sha256: Record<string, string> };
  const files = unzipSync(
    createVersionedRuntimeArchive(
      resolve(root, "dist"),
      manifest.entry,
      manifest.sha256,
    ),
  );
  const asset = "assets/appliances-polish.css";
  const versioned = Object.keys(files).find((path) =>
    path.endsWith("/" + asset),
  );
  assert(versioned);
  assert.deepEqual(files[asset], files[versioned]);
  assert.equal(sha256(Buffer.from(files[asset])), manifest.sha256[asset]);
});

test("stable nested entries rotate their entire runtime graph when any asset changes", () => {
  const dir = mkdtempSync(join(tmpdir(), "harborline-archive-address-"));
  try {
    const entry = "cards/foo.mjs";
    const expected = {
      LICENSE: sha256("fixture license"),
      [entry]: sha256("import '../sibling.mjs';"),
      "sibling.mjs": sha256("export const ok = true;"),
      "style.css": sha256(":root { color: red; }"),
    };
    mkdirSync(join(dir, "cards"));
    writeFileSync(join(dir, "LICENSE"), "fixture license");
    writeFileSync(join(dir, entry), "import '../sibling.mjs';");
    writeFileSync(join(dir, "sibling.mjs"), "export const ok = true;");
    writeFileSync(join(dir, "style.css"), ":root { color: red; }");
    const first = createVersionedRuntimeArchive(dir, entry, expected);
    assert.deepEqual(
      first,
      createVersionedRuntimeArchive(dir, entry, expected),
    );
    const files = unzipSync(first);
    const path = Object.keys(files).find((key) => key.endsWith("/style.css"));
    assert(path);
    const namespace = path.split("/")[0];
    assert.match(namespace, /^runtime-[a-f0-9]{24}$/);
    assert.equal(
      Buffer.from(files[entry]).toString(),
      `export * from "../${namespace}/${entry}";\n`,
    );
    assert.equal(Buffer.from(files.LICENSE).toString(), "fixture license");
    assert(!Object.hasOwn(files, "sibling.mjs"));
    assert(Object.hasOwn(files, namespace + "/sibling.mjs"));

    writeFileSync(join(dir, "style.css"), ":root { color: blue; }");
    assert.throws(
      () => createVersionedRuntimeArchive(dir, entry, expected),
      /Unexpected runtime bytes/,
    );
    const second = unzipSync(
      createVersionedRuntimeArchive(dir, entry, {
        ...expected,
        "style.css": sha256(":root { color: blue; }"),
      }),
    );
    assert(!Object.hasOwn(second, namespace + "/sibling.mjs"));
    assert.notDeepEqual(second[entry], files[entry]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("release publication is limited to validated tags, manual main runs and explicit main marker updates", () => {
  const document = checkedYaml(
    readFileSync(resolve(root, ".github/workflows/release.yaml"), "utf8"),
    "release workflow",
  );
  assert(
    isObject(document) && isObject(document.on) && isObject(document.on.push),
  );
  assert.deepEqual(Object.keys(document.on).sort(), [
    "push",
    "workflow_dispatch",
  ]);
  assert(isObject(document.on.workflow_dispatch));
  assert(isObject(document.on.workflow_dispatch.inputs));
  assert(isObject(document.on.workflow_dispatch.inputs.version));
  assert.equal(document.on.workflow_dispatch.inputs.version.type, "string");
  assert.equal(document.on.workflow_dispatch.inputs.version.required, true);
  assert.deepEqual(document.on.push, {
    tags: ["v*.*.*"],
    branches: ["main"],
    paths: [".github/release-request.json"],
  });
  assert.deepEqual(document.permissions, { contents: "read" });
  assert(
    isObject(document.jobs) &&
      isObject(document.jobs.validate_package) &&
      isObject(document.jobs.publish),
  );
  assert(isObject(document.jobs.validate_native));
  assert.deepEqual(document.jobs.publish.needs, [
    "validate_package",
    "validate_native",
  ]);
  assert.deepEqual(document.jobs.publish.permissions, { contents: "write" });
  assert(isObject(document.jobs.publish_wiki));
  assert.deepEqual(document.jobs.publish_wiki.needs, [
    "validate_package",
    "publish",
  ]);
  assert.equal(
    document.jobs.publish_wiki.if,
    "needs.validate_package.outputs.publish_wiki == 'true'",
  );
  assert.deepEqual(document.jobs.publish_wiki.permissions, {
    contents: "write",
  });
  assert(isObject(document.concurrency));
  assert.equal(document.concurrency.group, "harborline-release");
  assert(
    Array.isArray(document.jobs.validate_package.steps) &&
      Array.isArray(document.jobs.publish.steps),
  );
  const validation = document.jobs.validate_package.steps
    .filter(isObject)
    .map((step) => step.run ?? "");
  // Native tests rebuild in their independent runner; the package lane itself
  // must finish all of its builds before checking and uploading the exact ZIP.
  const steps = document.jobs.validate_package.steps.filter(isObject);
  const checkIndex = steps.findIndex((step) => step.run === "npm run check");
  assert(Array.isArray(document.jobs.validate_native.steps));
  const nativeSteps = document.jobs.validate_native.steps.filter(isObject);
  const haIndex = nativeSteps.findIndex(
    (step) => step.run === "npm run test:ha:disposable",
  );
  assert(haIndex >= 0);
  assert(!steps.some((step) => step.run === "npm run test:ha:disposable"));
  assert.equal(document.jobs.validate_package.needs, undefined);
  assert.equal(document.jobs.validate_native.needs, undefined);
  const packageIndex = steps.findIndex((step) => step.id === "package");
  const verifyIndex = steps.findIndex(
    (step) => step.name === "Verify the validated archive is unchanged",
  );
  const uploadIndex = steps.findIndex(
    (step) =>
      typeof step.uses === "string" &&
      step.uses.startsWith("actions/upload-artifact@"),
  );
  assert(
    checkIndex >= 0 &&
      packageIndex > checkIndex &&
      verifyIndex === packageIndex + 1 &&
      uploadIndex === verifyIndex + 1,
    "Package build must precede exact ZIP validation, checksum and upload; the native gate runs independently",
  );
  assert(isObject(steps[uploadIndex].with));
  assert.equal(steps[uploadIndex].with.path, "release/harborline.zip");
  assert.equal(steps[uploadIndex].with["if-no-files-found"], "error");
  const publication = document.jobs.publish.steps
    .filter(isObject)
    .map((step) => step.run ?? "");
  assert(
    validation.some(
      (line) =>
        typeof line === "string" &&
        line.includes("git merge-base --is-ancestor"),
    ),
  );
  assert(
    validation.some(
      (line) =>
        typeof line === "string" &&
        line.includes("tests/portable-cards.ts --zip release/harborline.zip"),
    ),
  );
  assert(
    validation.some(
      (line) =>
        typeof line === "string" &&
        line.includes('[[ "$GITHUB_REF" == refs/heads/main ]]'),
    ),
  );
  assert(
    publication.some(
      (line) =>
        typeof line === "string" &&
        line.includes('"$existing" != "$RELEASE_COMMIT"'),
    ),
  );
  assert(
    publication.some(
      (line) =>
        typeof line === "string" &&
        line.includes("sha256sum --check") &&
        line.includes("--verify-tag"),
    ),
  );
});

test("a repository license, when present, is included verbatim in the validated ZIP", () => {
  const fixture = mkdtempSync(join(tmpdir(), "harborline-license-fixture-"));
  try {
    const out = join(fixture, "dist");
    mkdirSync(out);
    const notice = "Synthetic license fixture\n";
    const javascript = "export {};\n";
    assert.equal(includeRootLicense(fixture, out), undefined);
    writeFileSync(join(out, "harborline.js"), javascript);
    writeFileSync(join(fixture, "LICENSE"), notice);
    assert.equal(includeRootLicense(fixture, out), join(fixture, "LICENSE"));
    const archive = createRuntimeArchive(out, "harborline.js");
    assert.equal(
      verifyRuntimeArchive(archive, "harborline.js", {
        LICENSE: sha256(notice),
        "harborline.js": sha256(javascript),
      }),
      2,
    );
    assert.equal(
      Buffer.from(unzipSync(archive).LICENSE).toString("utf8"),
      notice,
    );
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
