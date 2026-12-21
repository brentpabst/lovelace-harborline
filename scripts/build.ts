/** Compile the public runtime and copy only known release inputs. No instance access. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import { format } from "prettier";
import ts from "typescript";
import {
  checkedYaml,
  checkoutDemo,
  prettyJson,
  resolveExample,
  root,
  runningAsScript,
} from "./release-model.ts";

type BuildManifest = {
  version: string;
  entry: string;
  sha256: Record<string, string>;
};
const entry = "harborline.js";
const sourceRoot = resolve(root, "src");

export function filesIn(directory: string): string[] {
  const files: string[] = [];
  for (const item of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, item.name);
    if (item.isDirectory()) files.push(...filesIn(path));
    else {
      assert(item.isFile(), `Unexpected non-file release input: ${path}`);
      files.push(path);
    }
  }
  return files.sort();
}
export const sha256 = (bytes: string | Buffer) =>
  createHash("sha256").update(bytes).digest("hex");
export const relativePath = (directory: string, path: string) =>
  relative(directory, path).split(sep).join("/");

function compileRuntime(outDir: string): void {
  const configPath = resolve(root, "tsconfig.runtime.json");
  const config = ts.readConfigFile(configPath, ts.sys.readFile);
  const parsed = ts.parseJsonConfigFileContent(
    config.config ?? {},
    ts.sys,
    root,
    { outDir },
    configPath,
  );
  const program = ts.createProgram(parsed.fileNames, parsed.options);
  const errors = [
    ...(config.error ? [config.error] : []),
    ...parsed.errors,
    ...ts.getPreEmitDiagnostics(program),
  ];
  const emitted = errors.length === 0 ? program.emit() : undefined;
  if (emitted) errors.push(...emitted.diagnostics);
  if (errors.length > 0) {
    throw Error(
      ts.formatDiagnosticsWithColorAndContext(errors, {
        getCurrentDirectory: () => root,
        getCanonicalFileName: (file) => file,
        getNewLine: () => "\n",
      }),
    );
  }
  assert(
    emitted && !emitted.emitSkipped,
    "The runtime compiler did not emit JavaScript",
  );
}

/** Carry the repository's own notice, without fetching or bundling third-party assets. */
export function includeRootLicense(
  project: string,
  outDir: string,
): string | undefined {
  const license = resolve(project, "LICENSE");
  if (!existsSync(license)) return;
  assert(
    lstatSync(license).isFile(),
    "The root LICENSE must be a regular file",
  );
  cpSync(license, join(outDir, "LICENSE"));
  return license;
}

function buildVersion(license?: string): string {
  const digest = createHash("sha256");
  const inputs = [
    ...filesIn(sourceRoot),
    ...filesIn(resolve(root, "themes")),
    ...filesIn(resolve(root, "dashboards")),
    ...filesIn(resolve(root, "scripts")),
    ...["tsconfig.runtime.json", "package-lock.json", ".prettierrc.json"].map(
      (file) => resolve(root, file),
    ),
    ...(license ? [license] : []),
  ].sort();
  for (const path of inputs) {
    digest.update(relativePath(root, path) + "\0");
    digest.update(readFileSync(path));
    digest.update("\0");
  }
  return `r-${digest.digest("hex").slice(0, 12)}`;
}

export async function buildRelease(outputRoot = root): Promise<BuildManifest> {
  const staging = mkdtempSync(join(tmpdir(), "harborline-build-"));
  const dist = join(staging, "dist");
  const release = join(staging, "release");
  try {
    // Validate authored inputs before removing a previously working build.
    const dashboard = resolveExample(checkoutDemo());
    const theme = readFileSync(resolve(root, "themes", "harborline.yaml"));
    checkedYaml(theme.toString("utf8"), "Harborline theme");
    compileRuntime(dist);

    // Shadow-scoped feature styles are authored as CSS and embedded in browser output only.
    for (const path of filesIn(dist)) {
      if (![".mjs", ".js"].includes(extname(path))) continue;
      const js = readFileSync(path, "utf8").replace(
        /__HARBORLINE_CSS__([\w.-]+\.css)__/g,
        (_, file: string) =>
          "data:text/css;base64," +
          readFileSync(join(sourceRoot, "styles", "extracted", file)).toString(
            "base64",
          ),
      );
      assert(
        !js.includes("__HARBORLINE_CSS__"),
        `Unresolved CSS placeholder in ${path}`,
      );
      // Use Prettier defaults before hashing; the extension selects the parser.
      writeFileSync(path, await format(js, { filepath: path }));
    }
    for (const file of filesIn(sourceRoot)) {
      const path = relativePath(sourceRoot, file);
      if (
        path.endsWith(".ts") ||
        path.endsWith(".mts") ||
        path.startsWith("styles/extracted/")
      )
        continue;
      assert(
        extname(path) === ".css",
        `Unexpected uncompiled source file: ${path}`,
      );
      const target = join(dist, path);
      mkdirSync(dirname(target), { recursive: true });
      cpSync(file, target);
    }
    const license = includeRootLicense(root, dist);
    const checksums = Object.fromEntries(
      filesIn(dist).map((file) => [
        relativePath(dist, file),
        sha256(readFileSync(file)),
      ]),
    );
    assert(
      Object.hasOwn(checksums, entry),
      "Missing Marketplace browser entry",
    );
    const manifest: BuildManifest = {
      version: buildVersion(license),
      entry,
      sha256: checksums,
    };
    mkdirSync(release);
    writeFileSync(
      join(release, "harborline.example.yaml"),
      prettyJson(dashboard),
    );
    writeFileSync(join(release, "harborline.yaml"), theme);
    writeFileSync(join(release, "build-manifest.json"), prettyJson(manifest));

    // Staged paths are complete and verified. No stale compiled files survive a rebuild.
    for (const directory of [dist, release]) {
      const target = resolve(outputRoot, relative(staging, directory));
      rmSync(target, { recursive: true, force: true });
      cpSync(directory, target, { recursive: true });
    }
    return manifest;
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

if (runningAsScript(import.meta.url))
  console.log((await buildRelease()).version);
