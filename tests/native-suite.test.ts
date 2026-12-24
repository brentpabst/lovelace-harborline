import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, mkdir, writeFile, rm, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mergeDemoProof } from "./merge-demo-proof.ts";
import {
  editorFormCases,
  expectedEditorFormProof,
} from "./editor-form-cases.ts";
import { deviceEditorCases } from "./device-editor-cases.ts";
import { verifyDeviceProof } from "./device-editor-proof.ts";
import { verifyNativeMetrics } from "./merge-native-proof.ts";
import {
  nativeProfiles,
  nativeShards,
  nativeSuite,
  runsBrowser,
  runsEditors,
  deviceShards,
  demoShards,
  runsDevices,
  selectDeviceCases,
  runsGallery,
} from "./native-suite.ts";

test("native shards partition the complete default width and palette matrix without omissions or duplicates", () => {
  for (const composition of [true, false]) {
    const all = nativeProfiles("all", composition).map(String).sort();
    const partitions = nativeShards
      .flatMap((suite) => nativeProfiles(suite, composition))
      .map(String)
      .sort();
    assert.deepEqual(partitions, all);
    assert.equal(new Set(partitions).size, all.length);
    assert.equal(all.length, composition ? 10 : 6);
  }
  assert.deepEqual(nativeShards.filter(runsEditors), ["editors"]);
  assert.deepEqual(nativeShards.filter(runsGallery), ["gallery"]);
  assert.deepEqual(nativeShards.filter(runsBrowser), [
    "phone-tablet",
    "desktop",
    "gallery",
  ]);
  assert(
    runsEditors("all") &&
      runsGallery("all") &&
      runsBrowser("all") &&
      runsDevices("all"),
  );
  assert.deepEqual(nativeShards.filter(runsDevices), [...deviceShards]);
  assert.deepEqual(demoShards.filter(runsDevices), [...deviceShards]);
  assert.deepEqual(demoShards.filter(runsEditors), ["editors"]);
  assert.deepEqual(demoShards.filter(runsBrowser), ["dashboard"]);
  assert.deepEqual(
    nativeProfiles("dashboard", false),
    nativeProfiles("all", false),
  );

  assert.equal(nativeSuite(undefined), "all");
  assert.throws(() => nativeSuite("unknown"));
});

test("merged native metrics reject missing or duplicate widths and themes", () => {
  const rows = ["home", "weather", "appliances"].flatMap((view) =>
    nativeProfiles("all", false).map(([width, palette]) => ({
      view,
      width,
      palette,
    })),
  );
  verifyNativeMetrics(rows);
  assert.throws(() => verifyNativeMetrics(rows.slice(1)));
  assert.throws(() => verifyNativeMetrics([...rows, rows[0]]));
  assert.throws(() =>
    verifyNativeMetrics([...rows.slice(1), { ...rows[0], palette: "wrong" }]),
  );
});

test("device editor shards retain original global indexes, variants and palettes exactly once", () => {
  const all = selectDeviceCases("all", deviceEditorCases);
  assert.equal(all.length, 24);
  const partitions = deviceShards
    .flatMap((suite) => {
      const selected = selectDeviceCases(suite, deviceEditorCases);
      assert.equal(selected.length, 12);
      const proof = { suite, completed: selected.map(({ index }) => index) };
      verifyDeviceProof(suite, proof);
      assert.throws(() =>
        verifyDeviceProof(suite, {
          ...proof,
          completed: proof.completed.slice(1),
        }),
      );
      assert.throws(() =>
        verifyDeviceProof(suite, {
          ...proof,
          completed: [...proof.completed, proof.completed[0]],
        }),
      );
      assert.throws(() => verifyDeviceProof(suite, { ...proof, suite: "all" }));
      return selected;
    })
    .sort((a, b) => a.index - b.index);
  assert.deepEqual(partitions, all);
  assert.throws(() => selectDeviceCases("editors", deviceEditorCases));
});

test("demo aggregation requires complete device proof, both render groups and themed metrics", async () => {
  const root = await mkdtemp(join(tmpdir(), "harborline-demo-proof-"));
  try {
    const input = join(root, "proof");
    const output = join(root, "result");
    const folder = (suite: string) =>
      join(input, "demo-proof-harborline-" + suite);
    for (const suite of demoShards)
      await mkdir(folder(suite), { recursive: true });
    await writeFile(join(folder("dashboard"), "dashboard.png"), "fixture");
    const editorFiles = editorFormCases().map(
      ({ index }) => "editor-" + index + ".png",
    );
    for (const file of editorFiles)
      await writeFile(join(folder("editors"), file), "fixture");
    await writeFile(
      join(folder("editors"), "editor-form-results.json"),
      JSON.stringify(expectedEditorFormProof(2)),
    );
    const metrics = ["home", "weather", "appliances"].flatMap((view) =>
      nativeProfiles("all", false).map(([width, palette]) => ({
        view,
        width,
        palette,
      })),
    );
    await writeFile(
      join(folder("dashboard"), "header-theme-metrics.json"),
      JSON.stringify(metrics),
    );
    for (const suite of deviceShards)
      await writeFile(
        join(folder(suite), "device-editor-results.json"),
        JSON.stringify({
          suite,
          completed: selectDeviceCases(suite, deviceEditorCases).map(
            ({ index }) => index,
          ),
        }),
      );
    await mergeDemoProof(input, output, "harborline");
    assert.deepEqual((await readdir(output)).sort(), [
      ...["dashboard.png", ...editorFiles, "header-theme-metrics.json"].sort(),
    ]);
    await writeFile(
      join(folder("device-odd"), "device-editor-results.json"),
      JSON.stringify({ suite: "device-odd", completed: [1] }),
    );
    await assert.rejects(
      mergeDemoProof(input, output, "harborline"),
      /Incomplete or mismatched device editor proof/,
    );
    await rm(join(folder("editors"), editorFiles[0]));
    await assert.rejects(
      mergeDemoProof(input, output, "harborline"),
      /Incomplete or duplicated editor form screenshots/,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
