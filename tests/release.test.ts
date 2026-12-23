import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import { test } from "node:test";
import { check } from "prettier";
import ts from "typescript";
import {
  buildRelease,
  filesIn,
  relativePath,
  sha256,
} from "../scripts/build.ts";
import { makeDemo } from "../scripts/make-demo.ts";
import {
  checkedYaml,
  checkoutDemo,
  isObject,
  prettyJson,
  resolveExample,
  root,
} from "../scripts/release-model.ts";

test("the authored demo reproduces the same four unique views with one placement per responsive feature", () => {
  const definition = checkoutDemo();
  assert.deepEqual(definition, makeDemo());
  assert.equal(
    readFileSync(resolve(root, "dashboards/harborline.example.json"), "utf8"),
    prettyJson(makeDemo()),
  );
  const dashboard = resolveExample(definition);
  assert(Array.isArray(dashboard.views));
  assert.deepEqual(
    dashboard.views.map((view) => {
      assert(isObject(view));
      return view.path;
    }),
    ["home", "security", "weather", "appliances"],
  );
  assert(!JSON.stringify(dashboard).includes("$binding"));
  assert.match(JSON.stringify(dashboard), /max-width: 700px/);
  assert.match(JSON.stringify(dashboard), /min-width: 701px/);
  const content = JSON.stringify(dashboard);
  for (const marker of [
    '"show_rain_indicator":true',
    '"presentation":"wind"',
    '"kind":"washer"',
    '"presentation":"auto"',
  ]) {
    assert.equal(content.split(marker).length - 1, 1, marker);
  }
});

test("the validator rejects repeated YAML keys and broken bindings", () => {
  assert.throws(
    () => checkedYaml("Harborline:\n  radius: 20\n  radius: 21\n", "fixture"),
    /unique/,
  );
  assert.throws(
    () =>
      resolveExample({
        dashboard: { views: [{ $binding: "unknown" }] },
        bindings: {},
      }),
    /Missing demo binding/,
  );
  assert.throws(
    () =>
      resolveExample({
        dashboard: { views: [{ $binding: "sample" }, { $binding: "sample" }] },
        bindings: { sample: { type: "tile" } },
      }),
    /placed once/,
  );
});

test("public source, fixtures, and generated assets do not retain private bindings or legacy source", () => {
  const domains =
    "sensor|binary_sensor|camera|calendar|weather|alarm_control_panel|lock|cover|climate|person|device_tracker|button|select|switch|event|sun|zone";
  const stateIds = new RegExp(`["']((?:${domains})\\.[a-z0-9_]+)["']`, "g");
  const providers = new Set(["www.espn.com", "a.espncdn.com"]);
  for (const folder of ["src", "dashboards", "examples", "dist"]) {
    for (const file of filesIn(resolve(root, folder))) {
      const source = readFileSync(file, "utf8");
      for (const [url] of source.matchAll(/https?:\/\/[A-Za-z0-9./:-]+/g)) {
        const host = new URL(url).hostname;
        assert(
          (folder === "src" || folder === "dist") && providers.has(host),
          `${file}: unapproved host ${host}`,
        );
      }
      assert.doesNotMatch(
        source,
        /-----BEGIN [A-Z ]*PRIVATE KEY-----|ghp_[A-Za-z0-9]{30,}|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{15,}\./,
        file,
      );
      for (const [, id] of source.matchAll(stateIds)) {
        assert(
          /\.harborline_example(?:_|$)/.test(id) || id === "sun.sun",
          `${file}: non-demo ID ${id}`,
        );
      }
      if (folder === "src") {
        assert(
          ![".mjs", ".js", ".py"].includes(extname(file)),
          `${file}: uncompiled runtime source`,
        );
        assert.doesNotMatch(source, /navy-|@ts-nocheck/, file);
      }
      if (folder === "dist") {
        assert(
          ![".ts", ".mts", ".map", ".py"].includes(extname(file)),
          `${file}: dev file in HACS assets`,
        );
      }
    }
  }
});

test("JavaScript and offline release regenerate byte-for-byte", async () => {
  const staging = mkdtempSync(join(tmpdir(), "harborline-test-"));
  try {
    const first = join(staging, "first");
    const second = join(staging, "second");
    const a = await buildRelease(first);
    const b = await buildRelease(second);
    assert.deepEqual(a, b);
    assert.equal(a.entry, "harborline.js");
    assert.deepEqual(
      Object.keys(a.sha256),
      filesIn(join(first, "dist")).map((file) =>
        relativePath(join(first, "dist"), file),
      ),
    );
    const involved = filesIn(first);
    assert.deepEqual(
      involved.map((file) => relativePath(first, file)),
      filesIn(second).map((file) => relativePath(second, file)),
    );
    for (const path of involved) {
      const name = relativePath(first, path);
      const raw = readFileSync(path);
      assert.deepEqual(raw, readFileSync(join(second, name)), name);
      assert.deepEqual(raw, readFileSync(join(root, name)), name);
      if (name.startsWith("dist/"))
        assert.equal(sha256(raw), a.sha256[name.slice(5)]);
    }
    assert(!involved.some((path) => path.endsWith("/harborline.yaml")));
    assert.deepEqual(
      checkedYaml(
        readFileSync(join(first, "release/harborline.example.yaml"), "utf8"),
        "release example",
      ),
      resolveExample(checkoutDemo()),
    );
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
});

test("every extracted style has a runtime owner and retired duplicate shells stay absent", () => {
  const source = resolve(root, "src");
  const extracted = filesIn(resolve(source, "styles/extracted"))
    .filter((file) => file.endsWith(".css"))
    .map((file) => basename(file))
    .sort();
  const markers = new Set(
    filesIn(source)
      .filter((file) => /\.(?:m)?ts$/.test(file))
      .flatMap((file) =>
        Array.from(
          readFileSync(file, "utf8").matchAll(
            /__HARBORLINE_CSS__([a-z0-9-]+\.css)__/g,
          ),
          (match) => match[1],
        ),
      ),
  );
  assert.deepEqual([...markers].sort(), extracted);
  assert(!markers.has("station-weather-01.css"));
  assert(!markers.has("security-entry-02.css"));
  assert(markers.has("security-entry-01.css"));
});

test("Marketplace entry and its literal module imports ship as Prettier-formatted browser JavaScript", async () => {
  const dist = resolve(root, "dist");
  assert(statSync(join(dist, "harborline.js")).isFile());
  for (const path of filesIn(dist).filter((file) => file.endsWith(".css"))) {
    const css = readFileSync(path, "utf8");
    for (const [, spec] of css.matchAll(
      /@import\s+url\(["']?((?:\.\.?\/)[^"')]+)["']?\)/g,
    )) {
      const target = resolve(dirname(path), spec);
      assert(
        target.startsWith(dist + "/") || target.startsWith(dist + "\\"),
        `${path}: CSS import leaves dist`,
      );
      assert(
        statSync(target).isFile(),
        `${path}: unshipped stylesheet ${spec}`,
      );
    }
  }
  for (const path of filesIn(dist).filter((file) =>
    [".mjs", ".js"].includes(extname(file)),
  )) {
    const source = readFileSync(path, "utf8");
    assert(!source.includes("__HARBORLINE_CSS__"));
    assert(
      await check(source, { filepath: path }),
      `${path}: generated JavaScript differs from default Prettier`,
    );
    execFileSync(process.execPath, ["--check", path]);
    const ast = ts.createSourceFile(
      path,
      source,
      ts.ScriptTarget.ES2022,
      true,
      ts.ScriptKind.JS,
    );
    function verify(spec: string): void {
      assert(
        spec.startsWith("./") || spec.startsWith("../"),
        `${path}: unexpected runtime import ${spec}`,
      );
      const target = resolve(dirname(path), spec);
      assert(
        target.startsWith(dist + "/") || target.startsWith(dist + "\\"),
        `${path}: import leaves dist`,
      );
      assert(statSync(target).isFile(), `${path}: unshipped module ${spec}`);
    }
    function visit(node: ts.Node): void {
      if (
        (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
        node.moduleSpecifier &&
        ts.isStringLiteral(node.moduleSpecifier)
      )
        verify(node.moduleSpecifier.text);
      if (
        ts.isCallExpression(node) &&
        node.expression.kind === ts.SyntaxKind.ImportKeyword &&
        node.arguments[0] &&
        ts.isStringLiteral(node.arguments[0])
      )
        verify(node.arguments[0].text);
      ts.forEachChild(node, visit);
    }
    visit(ast);
  }
});
