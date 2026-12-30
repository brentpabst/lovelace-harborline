/** One fresh HA process, config directory, browser and loopback network per original standalone case. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

type Scenario = { id: string; card: string; theme: boolean; graph: boolean };
const card = (tag: string, theme = false, graph = false): Scenario => ({
  id: tag + (theme ? "-themed" : ""),
  card: tag,
  theme,
  graph,
});
// Balanced by actual post-image-pull case durations in PR #217. Every group
// repeats the original independent HA process, never the same browser registry.
export const standaloneGroups = [
  [
    card("harborline-card", true, true),
    card("harborline-security-entry"),
    card("harborline-appliances"),
  ],
  [
    card("harborline-card"),
    card("harborline-weather-rain"),
    card("harborline-team-scoreboard"),
    card("harborline-tv"),
  ],
  [
    card("harborline-header", true),
    card("harborline-security-cameras"),
    card("harborline-security-alarm"),
  ],
  [
    card("harborline-header"),
    card("harborline-security-summary"),
    card("harborline-weather"),
  ],
  [
    card("harborline-weather-history"),
    card("harborline-moon"),
    card("harborline-security-timeline"),
    card("harborline-climate"),
  ],
  [
    card("harborline-weather-forecast"),
    card("harborline-weather-details"),
    card("harborline-air-quality"),
    card("harborline-weather-alerts"),
  ],
] as const;
export const themeRevision =
  "e2f13f6efe33196dba3fa448073d24bd0afc3d540d1ba12bae84a00a812696db";
export const graphSha256 =
  "4d8b986f3cd693c0f7771d2f5574008bc39c45ecb450aec067906150be2dfabd";
const screens = [390, 800, 1366].flatMap((width) =>
  ["dark", "light"].map((palette) => width + "-" + palette + ".png"),
);
const tvReceiptWidths = [390, 1366] as const;
const tvReceiptVariants = ["playing", "minimal", "drawer"] as const;
export function expectedScreens(scenario: Scenario) {
  if (scenario.card === "harborline-tv") {
    return tvReceiptWidths
      .flatMap((width) =>
        ["dark", "light"].flatMap((palette) =>
          tvReceiptVariants.map(
            (variant) => `tv-${variant}-${width}-${palette}.png`,
          ),
        ),
      )
      .sort();
  }
  return scenario.card === "harborline-card"
    ? [
        "configurable-drawer-",
        "embedded-card-",
        "native-shared-controls-",
        "station-camera-",
      ]
        .flatMap((prefix) => screens.map((screen) => prefix + screen))
        .sort()
    : scenario.card === "harborline-header"
      ? screens.map((screen) => "configurable-drawer-" + screen).sort()
      : [];
}
export function legacyArtifacts(scenario: Scenario) {
  const theme = scenario.theme ? "harborline" : "stock";
  return [
    ...(scenario.card === "harborline-card"
      ? [
          {
            name:
              "embedded-card-" +
              (scenario.graph ? "graph-harborline" : "absent-stock"),
            prefix: "embedded-card-",
          },
          {
            name: "station-camera-placeholder-" + theme,
            prefix: "station-camera-",
          },
        ]
      : []),
    ...(["harborline-card", "harborline-header"].includes(scenario.card)
      ? [
          {
            name: "configurable-drawer-" + scenario.card + "-" + theme,
            prefix: "configurable-drawer-",
          },
        ]
      : []),
  ];
}
export function sha256File(path: string) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}
type CaseProof = Scenario & {
  archiveSha256: string;
  screens: Record<string, string>;
};
export type GroupProof = {
  group: number;
  revision: string;
  imageId: string;
  imageDigest: string;
  cases: CaseProof[];
};
export function validateGroupProof(
  proof: GroupProof,
  group: number,
  revision: string,
  root: string,
  archiveRoot = "release",
) {
  const cases = standaloneGroups[group];
  assert(cases, "Unknown standalone group");
  assert.equal(proof.group, group);
  assert.equal(proof.revision, revision);
  assert.match(proof.imageId, /^sha256:[a-f0-9]{64}$/);
  assert.match(
    proof.imageDigest,
    /^ghcr\.io\/home-assistant\/home-assistant@sha256:[a-f0-9]{64}$/,
  );
  assert.deepEqual(
    proof.cases.map(({ id, card, theme, graph }) => ({
      id,
      card,
      theme,
      graph,
    })),
    cases,
  );
  for (const item of proof.cases) {
    assert.equal(
      item.archiveSha256,
      sha256File(resolve(archiveRoot, item.card + ".zip")),
    );
    assert.deepEqual(Object.keys(item.screens).sort(), expectedScreens(item));
    let screenNames: string[];
    try {
      screenNames = readdirSync(resolve(root, item.id));
    } catch (error) {
      assert.equal((error as NodeJS.ErrnoException).code, "ENOENT");
      screenNames = [];
    }
    assert.deepEqual(
      screenNames.sort(),
      expectedScreens(item),
      "Unexpected or missing screenshot files",
    );
    for (const [name, sha] of Object.entries(item.screens)) {
      assert.match(sha, /^[a-f0-9]{64}$/);
      assert.equal(
        sha256File(resolve(root, item.id, name)),
        sha,
        "Screenshot mismatch: " + name,
      );
    }
  }
}
