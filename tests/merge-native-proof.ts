/** Combine successful independent shard outputs without accepting stale/missing gallery proof. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { cp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { wikiCards, wikiImageKey } from "../scripts/wiki-catalog.ts";
import { assertPngDimensions } from "../scripts/png-dimensions.ts";
import { nativeProfiles, nativeShards, isDeviceShard } from "./native-suite.ts";
import { verifyDeviceProof } from "./device-editor-proof.ts";
import { verifyEditorFormProof } from "./editor-form-cases.ts";

type Metric = { view: string; width: number; palette: string };
const metricKey = ({ view, width, palette }: Metric) =>
  `${view}:${width}:${palette}`;
export function verifyNativeMetrics(metrics: Metric[]) {
  const expected = ["home", "weather", "appliances"].flatMap((view) =>
    nativeProfiles("all", false).map(([width, palette]) =>
      metricKey({ view, width, palette }),
    ),
  );
  assert.deepEqual(
    metrics.map(metricKey).sort(),
    expected.sort(),
    "Every native theme measurement must be present exactly once",
  );
}

export async function mergeNativeProof(
  input: string,
  output: string,
  revisions: { cards: string; runtime: string; theme: string },
) {
  const render = resolve(output, "render-proof");
  await mkdir(render, { recursive: true });
  const metrics: Metric[] = [];
  const seen = new Set<string>();
  for (const shard of nativeShards) {
    const folder = resolve(input, "native-proof-" + shard, "render-proof");
    const names = await readdir(folder);
    const pngs = names.filter((name) => name.endsWith(".png"));
    if (isDeviceShard(shard)) {
      verifyDeviceProof(
        shard,
        JSON.parse(
          await readFile(resolve(folder, "device-editor-results.json"), "utf8"),
        ),
      );
    } else if (shard !== "gallery")
      assert(pngs.length, "Missing native render proof: " + shard);
    if (shard === "editors")
      verifyEditorFormProof(
        2,
        JSON.parse(
          await readFile(resolve(folder, "editor-form-results.json"), "utf8"),
        ),
        names,
      );
    for (const name of pngs) {
      assert(!seen.has(name), "Duplicate native render: " + name);
      seen.add(name);
      await cp(resolve(folder, name), resolve(render, name));
    }
    if (shard === "phone-tablet" || shard === "desktop") {
      const rows = JSON.parse(
        await readFile(resolve(folder, "header-theme-metrics.json"), "utf8"),
      ) as Metric[];
      assert(
        Array.isArray(rows) && rows.length,
        "Missing native theme metrics: " + shard,
      );
      metrics.push(...rows);
    }
  }
  verifyNativeMetrics(metrics);
  await writeFile(
    resolve(render, "header-theme-metrics.json"),
    JSON.stringify(metrics, null, 2) + "\n",
  );
  const gallery = resolve(
    input,
    "native-proof-gallery",
    "wiki-native-artifacts",
  );
  const manifest = JSON.parse(
    await readFile(resolve(gallery, "illustration-manifest.json"), "utf8"),
  ) as {
    cardsRevision: string;
    runtimeTree: string;
    themeRevision: string;
    captureEnvironment: string;
    fontAssets: Record<string, string>;
    captures: {
      file: string;
      hash: string;
      width: number;
      height: number;
      loadedFonts: { status: string }[][];
    }[];
  };
  assert.equal(manifest.cardsRevision, revisions.cards);
  assert.equal(manifest.runtimeTree, revisions.runtime);
  assert.equal(manifest.themeRevision, revisions.theme);
  assert.equal(manifest.captureEnvironment, "disposable-home-assistant");
  assert.equal(Object.keys(manifest.fontAssets).length, 6);
  const expected = wikiCards
    .flatMap((card) =>
      card.examples.flatMap((example) =>
        ["light", "dark"].map(
          (palette) =>
            wikiImageKey(card.tag, example.label) + "-" + palette + ".png",
        ),
      ),
    )
    .sort();
  assert.deepEqual(
    manifest.captures.map((c) => c.file).sort(),
    expected,
    "Missing or duplicate native gallery capture",
  );
  assert.deepEqual(
    (await readdir(resolve(gallery, "images"))).sort(),
    expected,
    "Missing or extra gallery files",
  );
  for (const capture of manifest.captures) {
    const png = await readFile(resolve(gallery, "images", capture.file));
    assert.equal(
      createHash("sha256").update(png).digest("hex"),
      capture.hash,
      capture.file,
    );
    assertPngDimensions(png, capture, capture.file);
    assert(
      capture.loadedFonts.length === 5 &&
        capture.loadedFonts.every((faces) =>
          faces.some((face) => face.status === "loaded"),
        ),
      capture.file + " font proof",
    );
  }
  await cp(gallery, resolve(output, "wiki-native-artifacts"), {
    recursive: true,
  });
}

if (process.argv[1]?.endsWith("merge-native-proof.ts")) {
  const input = process.argv[2],
    output = process.argv[3],
    theme = process.env.EXPECTED_THEME_REVISION;
  assert(input && output && theme);
  const git = (rev: string) =>
    execFileSync("git", ["rev-parse", rev], { encoding: "utf8" }).trim();
  await mergeNativeProof(input, output, {
    cards: git("HEAD"),
    runtime: git("HEAD:src"),
    theme,
  });
}
