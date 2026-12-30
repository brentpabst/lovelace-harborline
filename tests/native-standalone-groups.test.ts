import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { standaloneArtifacts } from "../scripts/package-card.ts";
import {
  expectedScreens,
  legacyArtifacts,
  sha256File,
  standaloneGroups,
  validateGroupProof,
  type GroupProof,
} from "./native-standalone-groups.ts";

test("six groups preserve every original standalone case and optional fixture exactly", () => {
  const all = standaloneGroups.flat();
  assert.equal(standaloneGroups.length, 6);
  assert.deepEqual(
    standaloneGroups.map((group) => group.length),
    [3, 4, 3, 3, 4, 4],
  );
  assert.deepEqual(
    all
      .filter((item) => !item.theme)
      .map((item) => item.card)
      .sort(),
    standaloneArtifacts.map((item) => item.tag).sort(),
  );
  assert.deepEqual(
    all
      .filter((item) => item.theme)
      .map((item) => item.card)
      .sort(),
    ["harborline-card", "harborline-header"],
  );
  assert.deepEqual(
    all.filter((item) => item.graph).map((item) => item.id),
    ["harborline-card-themed"],
  );
  assert.equal(new Set(all.map((item) => item.id)).size, 21);
  for (const scenario of all.filter(
    (item) => item.card === "harborline-card",
  )) {
    assert.equal(
      expectedScreens(scenario).filter((name) =>
        name.startsWith("native-shared-controls-"),
      ).length,
      6,
    );
  }
  assert.equal(
    new Set(all.flatMap(legacyArtifacts).map((item) => item.name)).size,
    8,
  );
  assert.equal(
    expectedScreens({
      id: "harborline-tv",
      card: "harborline-tv",
      theme: false,
      graph: false,
    }).length,
    12,
  );
});

test("standalone receipt rejects missing or duplicated scenarios, wrong source, archive, and screenshots", () => {
  const root = mkdtempSync(join(tmpdir(), "harborline-standalone-proof-"));
  const archiveRoot = join(root, "release");
  mkdirSync(archiveRoot);
  try {
    const cases = standaloneGroups[0].map((scenario) => {
      const archive = join(archiveRoot, scenario.card + ".zip");
      writeFileSync(archive, "fictional archive");
      const folder = join(root, scenario.id);
      mkdirSync(folder);
      const screens = Object.fromEntries(
        expectedScreens(scenario).map((name) => {
          const path = join(folder, name);
          writeFileSync(path, "fictional screenshot " + name);
          return [name, sha256File(path)];
        }),
      );
      return { ...scenario, archiveSha256: sha256File(archive), screens };
    });
    const digest = "sha256:" + "e".repeat(64);
    const proof: GroupProof = {
      group: 0,
      revision: "revision",
      imageId: digest,
      imageDigest: "ghcr.io/home-assistant/home-assistant@" + digest,
      cases,
    };
    const validate = (candidate: GroupProof) =>
      validateGroupProof(candidate, 0, "revision", root, archiveRoot);
    validate(proof);
    assert.throws(() => validate({ ...proof, revision: "wrong" }));
    assert.throws(() => validate({ ...proof, group: 1 }));
    assert.throws(() => validate({ ...proof, cases: cases.slice(0, 2) }));
    assert.throws(() =>
      validate({ ...proof, cases: [cases[0], cases[1], cases[1]] }),
    );
    assert.throws(() => validate({ ...proof, imageDigest: "mutable-tag" }));
    assert.throws(() =>
      validate({
        ...proof,
        cases: [{ ...cases[0], screens: {} }, ...cases.slice(1)],
      }),
    );
    assert.throws(() =>
      validate({
        ...proof,
        cases: [{ ...cases[0], archiveSha256: "wrong" }, ...cases.slice(1)],
      }),
    );
    const firstScreenshot = Object.keys(cases[0].screens)[0];
    writeFileSync(join(root, cases[0].id, firstScreenshot), "tampered");
    assert.throws(() => validate(proof));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
