import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  standaloneGroups,
  legacyArtifacts,
  validateGroupProof,
  type GroupProof,
} from "./native-standalone-groups.ts";

const root = resolve(process.argv[2] ?? "");
const output = resolve(process.argv[3] ?? "");
assert(process.argv[2] && process.argv[3]);
const revision = execFileSync("git", ["rev-parse", "HEAD"], {
  encoding: "utf8",
}).trim();
const dirs = await readdir(root);
assert.deepEqual(
  dirs.sort(),
  standaloneGroups.map((_, i) => "native-standalone-group-" + i).sort(),
);
await mkdir(resolve(output, ".."), { recursive: true });
await mkdir(output);
const receipts: GroupProof[] = [];
for (const [index, group] of standaloneGroups.entries()) {
  const source = resolve(root, "native-standalone-group-" + index);
  const proof = JSON.parse(
    await readFile(resolve(source, "receipt.json"), "utf8"),
  ) as GroupProof;
  validateGroupProof(proof, index, revision, source);
  receipts.push(proof);
  for (const scenario of group) {
    for (const artifact of legacyArtifacts(scenario)) {
      const folder = resolve(output, artifact.name);
      await mkdir(folder);
      for (const name of Object.keys(
        proof.cases.find((item) => item.id === scenario.id)!.screens,
      ).filter((name) => name.startsWith(artifact.prefix)))
        await cp(resolve(source, scenario.id, name), resolve(folder, name));
    }
  }
}
assert.equal(
  new Set(receipts.map((proof) => proof.imageId)).size,
  1,
  "HA image differs between groups",
);
assert.equal(
  new Set(receipts.map((proof) => proof.imageDigest)).size,
  1,
  "HA manifest differs between groups",
);
await writeFile(
  resolve(output, "receipts.json"),
  JSON.stringify(receipts, null, 2),
);
console.log(
  "All 18 original standalone cases passed in independent HA instances on the exact same image",
);
