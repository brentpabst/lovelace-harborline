import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { posix, resolve } from "node:path";
import ts from "typescript";
import {
  standaloneArtifacts,
  weatherBrowserArtifacts,
} from "../scripts/package-card.ts";

// All unconditional imports and re-exports must be included in the actual
// standalone source manifest. A complete bundle succeeding says nothing about
// whether a single-card ZIP contains its newly extracted helper modules.
test("standalone card manifests contain each compiled static module dependency", () => {
  for (const artifact of standaloneArtifacts) {
    const files = new Set<string>(artifact.files);
    if (weatherBrowserArtifacts.some(({ tag }) => tag === artifact.tag))
      files.add("weather-reading.mjs");
    for (const file of files) {
      if (!file.endsWith(".mjs")) continue;
      const source = ts.createSourceFile(
        file,
        readFileSync(resolve("dist", file), "utf8"),
        ts.ScriptTarget.ESNext,
      );
      for (const node of source.statements) {
        if (!ts.isImportDeclaration(node) && !ts.isExportDeclaration(node))
          continue;
        const specifier = node.moduleSpecifier;
        if (
          !specifier ||
          !ts.isStringLiteral(specifier) ||
          !specifier.text.startsWith(".")
        )
          continue;
        const dependency = posix.normalize(
          posix.join(posix.dirname(file), specifier.text),
        );
        assert(
          files.has(dependency),
          `${artifact.file}: ${file} requires ${dependency}`,
        );
      }
    }
  }
});
