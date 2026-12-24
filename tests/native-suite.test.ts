import assert from "node:assert/strict";
import { test } from "node:test";
import { verifyNativeMetrics } from "./merge-native-proof.ts";
import {
  nativeProfiles,
  nativeShards,
  nativeSuite,
  runsBrowser,
  runsEditors,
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
  assert(runsEditors("all") && runsGallery("all") && runsBrowser("all"));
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
