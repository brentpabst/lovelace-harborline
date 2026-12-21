/** Package the compiled card tree for native Home Assistant Marketplace. */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { unzipSync, zipSync } from "fflate";
import { buildRelease, filesIn, relativePath, sha256 } from "./build.ts";
import {
  checkedYaml,
  isObject,
  root,
  runningAsScript,
} from "./release-model.ts";

export function marketplaceMetadata(value: unknown): {
  entry: string;
  archive: string;
} {
  assert(isObject(value), "hacs.json must be an object");
  assert.equal(
    value.filename,
    "harborline.js",
    "Marketplace filename must name the JavaScript entry",
  );
  assert(
    value.content_in_root !== true && !Object.hasOwn(value, "zip_release"),
    "Use the native Marketplace dashboard ZIP format, not integration ZIP settings",
  );
  const version =
    typeof value.homeassistant === "string" &&
    /^(\d{4})\.(\d{1,2})\.(\d+)$/.exec(value.homeassistant);
  assert(version, "Set a stable Home Assistant minimum version in hacs.json");
  const year = Number(version[1]);
  const month = Number(version[2]);
  assert(
    month >= 1 &&
      month <= 12 &&
      (year > 2026 || (year === 2026 && month >= 12)),
    "Marketplace dashboard ZIP installs require Home Assistant 2026.12 or later",
  );
  return { entry: "harborline.js", archive: "harborline.zip" };
}

export function createRuntimeArchive(dist: string, entry: string): Uint8Array {
  const entries = Object.fromEntries(
    filesIn(dist).map((file) => {
      const path = relativePath(dist, file);
      assert(
        path
          .split("/")
          .every((segment) =>
            /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/.test(segment),
          ),
        `Unsupported release path: ${path}`,
      );
      return [path, readFileSync(file)];
    }),
  );
  assert(Object.hasOwn(entries, entry), `Missing Marketplace entry: ${entry}`);
  // Use a fixed local wall-clock timestamp; ZIP stores local date fields, not a timezone.
  return zipSync(entries, { level: 9, mtime: new Date(2000, 0, 1, 12, 0, 0) });
}

export function verifyRuntimeArchive(
  bytes: Uint8Array,
  entry: string,
  expected: Record<string, string>,
): number {
  const unpacked = unzipSync(bytes);
  assert(
    Object.hasOwn(unpacked, entry),
    `The ZIP must contain ${entry} at its root`,
  );
  assert.deepEqual(
    Object.keys(unpacked).sort(),
    Object.keys(expected).sort(),
    "The ZIP must contain exactly the verified runtime tree",
  );
  for (const [path, digest] of Object.entries(expected)) {
    assert.equal(
      sha256(Buffer.from(unpacked[path])),
      digest,
      `Archive contains different bytes at ${path}`,
    );
  }
  return Object.keys(unpacked).length;
}

export async function packageRelease(outputRoot = root): Promise<string> {
  const manifestPath = resolve(root, "hacs.json");
  const source = readFileSync(manifestPath, "utf8");
  checkedYaml(source, "hacs.json");
  const { entry, archive } = marketplaceMetadata(JSON.parse(source));
  const compiled = await buildRelease(outputRoot);
  assert.equal(compiled.entry, entry);
  const bytes = createRuntimeArchive(join(outputRoot, "dist"), entry);
  const count = verifyRuntimeArchive(bytes, entry, compiled.sha256);
  writeFileSync(join(outputRoot, "release", archive), bytes);
  return `${archive}: ${count} files, ${bytes.length} bytes, SHA-256 ${sha256(Buffer.from(bytes))}`;
}

if (runningAsScript(import.meta.url)) console.log(await packageRelease());
