/** A single clean build produces the suite and every independently installable archive. */
import { buildRelease } from "./build.ts";
import { packageCompiledRelease } from "./package-release.ts";
import { packageStandaloneFromBuild } from "./package-card.ts";
import { root, runningAsScript } from "./release-model.ts";

export async function packageTestArtifacts(directory = root) {
  const manifest = await buildRelease(directory);
  const suite = packageCompiledRelease(directory, manifest);
  const standalone = packageStandaloneFromBuild(directory, manifest);
  return { suite, standalone };
}

if (runningAsScript(import.meta.url)) {
  const { suite, standalone } = await packageTestArtifacts();
  console.log(suite);
  for (const item of standalone)
    console.log(item.output + ": " + item.count + " files");
}
