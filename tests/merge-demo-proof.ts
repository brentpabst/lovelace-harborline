/** Combine screenshots and verify every device shard completed under the same workflow. */
import assert from "node:assert/strict";
import { cp, mkdir, readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { demoShards, isDeviceShard } from "./native-suite.ts";
import { verifyDeviceProof } from "./device-editor-proof.ts";
import { verifyEditorFormProof } from "./editor-form-cases.ts";
import { verifyNativeMetrics } from "./merge-native-proof.ts";

export async function mergeDemoProof(
  input: string,
  output: string,
  theme: string,
) {
  assert(theme === "stock" || theme === "harborline");
  const seen = new Set<string>();
  await mkdir(output, { recursive: true });
  for (const suite of demoShards) {
    const folder = resolve(input, `demo-proof-${theme}-${suite}`);
    const names = await readdir(folder);
    if (isDeviceShard(suite)) {
      verifyDeviceProof(
        suite,
        JSON.parse(
          await readFile(resolve(folder, "device-editor-results.json"), "utf8"),
        ),
      );
      continue;
    }
    const pngs = names.filter((name) => name.endsWith(".png"));
    assert(pngs.length, "Missing demo screenshots: " + suite);
    if (suite === "editors")
      verifyEditorFormProof(
        2,
        JSON.parse(
          await readFile(resolve(folder, "editor-form-results.json"), "utf8"),
        ),
        names,
      );
    if (suite === "dashboard" && theme === "harborline") {
      const name = "header-theme-metrics.json";
      verifyNativeMetrics(
        JSON.parse(await readFile(resolve(folder, name), "utf8")),
      );
      await cp(resolve(folder, name), resolve(output, name));
    }
    for (const name of pngs) {
      assert(!seen.has(name), "Duplicate demo render: " + name);
      seen.add(name);
      await cp(resolve(folder, name), resolve(output, name));
    }
  }
}
if (process.argv[1]?.endsWith("merge-demo-proof.ts")) {
  const [input, output, theme] = process.argv.slice(2);
  assert(input && output && theme);
  await mergeDemoProof(input, output, theme);
}
