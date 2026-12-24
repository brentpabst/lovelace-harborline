import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { access, mkdir, readdir, rename, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { image } from "./ha-fixtures.ts";
import {
  expectedScreens,
  graphSha256,
  sha256File,
  standaloneGroups,
  themeRevision,
  type GroupProof,
} from "./native-standalone-groups.ts";

const id = Number(process.argv[2]);
assert(
  Number.isInteger(id) && standaloneGroups[id],
  "Unknown native standalone group",
);
const cases = standaloneGroups[id];
const git = (args: string[]) =>
  execFileSync("git", args, { encoding: "utf8" }).trim();
const docker = (args: string[]) =>
  execFileSync("docker", args, { encoding: "utf8", timeout: 600_000 }).trim();
// Same local-only protection as the disposable fixture before accessing Docker.
const endpoint = docker(
  [
    "context",
    "inspect",
    process.env.DOCKER_CONTEXT || "",
    "--format",
    "{{.Endpoints.docker.Host}}",
  ].filter(Boolean),
);
assert(
  /^(unix:\/\/|npipe:\/\/)/.test(endpoint) &&
    (!process.env.DOCKER_HOST ||
      /^(unix:\/\/|npipe:\/\/)/.test(process.env.DOCKER_HOST)) &&
    !process.env.DOCKER_CONTEXT?.includes("ssh"),
  "Use a local Docker socket only",
);
assert(docker(["version", "--format", "{{.Server.Version}}"]));
if (cases.some((item) => item.theme))
  assert.equal(
    git(["-C", ".local/proof-theme", "rev-parse", "HEAD"]),
    themeRevision,
  );
const graph = cases.some((item) => item.graph)
  ? process.env.HARBORLINE_TEST_MINI_GRAPH_MODULE
  : undefined;
if (cases.some((item) => item.graph)) {
  assert(graph, "Missing exact graph fixture");
  assert.equal(sha256File(graph), graphSha256);
}
const started = Date.now();
docker(["pull", image]); // one cold pull per group
const imageId = docker(["image", "inspect", "--format", "{{.Id}}", image]);
const imageDigests = JSON.parse(
  docker(["image", "inspect", "--format", "{{json .RepoDigests}}", image]),
) as string[];
const imageDigest = imageDigests.find((digest) =>
  /^ghcr\.io\/home-assistant\/home-assistant@sha256:[a-f0-9]{64}$/.test(digest),
);
assert(imageDigest, "Missing immutable HA manifest digest");
assert.match(imageId, /^sha256:[a-f0-9]{64}$/);
console.log(
  "Native group image pull and verify seconds:",
  (Date.now() - started) / 1000,
  imageDigest,
);
await mkdir(resolve(".local"), { recursive: true });
const output = resolve(".local/native-standalone-group");
await mkdir(output); // fail closed on stale proof
const render = resolve(".local/render-proof");
const completed: GroupProof["cases"] = [];
const failures: string[] = [];
for (const item of cases) {
  console.log("Native isolated scenario", item.id);
  // Each subprocess creates fresh HA config/network/port and Chromium context
  // and destroys only its own random fixture. No registry/DOM reuse.
  const env = { ...process.env };
  for (const key of [
    "HARBORLINE_NATIVE_SUITE",
    "HARBORLINE_NATIVE_LAYOUT",
    "HARBORLINE_HEADER_PROOF",
    "HARBORLINE_DISPOSABLE_PROFILE",
    "HARBORLINE_WIKI_ARTIFACTS",
    "HARBORLINE_TEST_MINI_GRAPH_MODULE",
    "HARBORLINE_TEST_MUSHROOM_MODULE",
  ])
    delete env[key];
  env.HARBORLINE_STANDALONE = item.card;
  env.HARBORLINE_VERIFY_THEME = item.theme ? "1" : "0";
  env.HARBORLINE_WIKI_THEME_ROOT = ".local/proof-theme";
  env.HARBORLINE_STANDALONE_IMAGE_ID = imageId;
  if (item.graph) env.HARBORLINE_TEST_MINI_GRAPH_MODULE = graph;
  // The hosted checkout is fresh. Never delete prior local render evidence.
  await access(render).then(
    () => {
      throw Error("Existing render-proof directory; use a fresh test checkout");
    },
    (error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
    },
  );
  const scenarioStart = Date.now();
  const result = spawnSync(process.execPath, ["tests/ha-disposable.ts"], {
    env,
    stdio: "inherit",
    timeout: 600_000,
  });
  const path = resolve(output, item.id);
  // Keep any produced synthetic diagnostics even if a case failed.
  await rename(render, path).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
  });
  if (result.status !== 0 || result.error || result.signal) {
    failures.push(item.id);
    continue; // still run every independent case in the group
  }
  const names = await readdir(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
    return [];
  });
  assert.deepEqual(names.sort(), expectedScreens(item));
  const screens = Object.fromEntries(
    names.map((name) => [name, sha256File(resolve(path, name))]),
  );
  completed.push({
    ...item,
    archiveSha256: sha256File(resolve("release", item.card + ".zip")),
    screens,
  });
  console.log(
    "Native isolated scenario passed seconds:",
    item.id,
    (Date.now() - scenarioStart) / 1000,
  );
}
assert.deepEqual(failures, [], "One or more isolated standalone cases failed");
await writeFile(
  resolve(output, "receipt.json"),
  JSON.stringify(
    {
      group: id,
      revision: git(["rev-parse", "HEAD"]),
      imageId,
      imageDigest,
      cases: completed,
    } satisfies GroupProof,
    null,
    2,
  ),
);
