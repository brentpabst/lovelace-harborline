import assert from "node:assert/strict";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
  readdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { test } from "node:test";
import { packageCompiledRelease } from "../scripts/package-release.ts";
import {
  deviceDiscoveryFiles,
  packageStandaloneFromBuild,
  standaloneArtifacts,
} from "../scripts/package-card.ts";
import type { BuildManifest } from "../scripts/build.ts";

test("standalone archives that ship device-entities include the full device discovery bundle", () => {
  for (const artifact of standaloneArtifacts) {
    const files = new Set(artifact.files);
    if (!files.has("device-entities.mjs")) continue;
    for (const required of deviceDiscoveryFiles) {
      assert.ok(
        files.has(required),
        `${artifact.file} is missing compiled dependency ${required}`,
      );
    }
  }
});

test("one verified compiled tree produces the full bundle and all standalone archives, rejecting altered bytes", () => {
  const dir = mkdtempSync(resolve(tmpdir(), "harborline-one-build-"));
  try {
    const manifest = JSON.parse(
      readFileSync("release/build-manifest.json", "utf8"),
    ) as BuildManifest;
    cpSync("dist", resolve(dir, "dist"), { recursive: true });
    mkdirSync(resolve(dir, "release"));
    packageCompiledRelease(dir, manifest);
    const artifacts = packageStandaloneFromBuild(dir, manifest);
    assert.equal(artifacts.length, standaloneArtifacts.length);
    assert.equal(
      readdirSync(resolve(dir, "release")).filter((name) =>
        name.endsWith(".zip"),
      ).length,
      standaloneArtifacts.length + 1,
    );
    assert.equal(artifacts.length, 19);
    const changed = resolve(dir, "dist/styles/theme.css");
    writeFileSync(changed, "/* changed by fixture */");
    assert.throws(() => packageCompiledRelease(dir, manifest));
    assert.throws(() => packageStandaloneFromBuild(dir, manifest));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
