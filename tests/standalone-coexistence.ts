/** Compare separately installed card modules with the same-build suite. */
import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { unzipSync } from "fflate";
import { chromium } from "playwright";
import { standaloneArtifacts } from "../scripts/package-card.ts";
import { createVersionedRuntimeArchive } from "../scripts/package-release.ts";

const archives = new Map<string, ReturnType<typeof unzipSync>>();
const manifest = JSON.parse(
  await readFile("release/build-manifest.json", "utf8"),
) as { sha256: Record<string, string> };
archives.set(
  "suite",
  unzipSync(
    createVersionedRuntimeArchive("dist", "harborline.js", manifest.sha256),
  ),
);
for (const [index, artifact] of standaloneArtifacts.entries()) {
  archives.set(
    String(index),
    unzipSync(await readFile("release/" + artifact.file)),
  );
}
const server = createServer((request, response) => {
  const { pathname } = new URL(request.url ?? "/", "http://localhost");
  if (pathname === "/") {
    response.setHeader("Content-Type", "text/html");
    response.end(
      "<!doctype html><meta charset=utf-8><title>Harborline resources</title>",
    );
    return;
  }
  if (pathname === "/favicon.ico") {
    response.writeHead(204).end();
    return;
  }
  const [folder, ...parts] = pathname.slice(1).split("/");
  const path = parts.join("/");
  const archive = archives.get(folder);
  if (!archive || !Object.hasOwn(archive, path)) {
    response.writeHead(404).end();
    return;
  }
  response.setHeader(
    "Content-Type",
    path.endsWith(".css") ? "text/css" : "text/javascript",
  );
  response.end(archive[path]);
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert(address && typeof address === "object");
const origin = "http://127.0.0.1:" + address.port;
const entries = standaloneArtifacts.map(({ entry, tag }, index) => ({
  url: `/${index}/${entry}`,
  tag,
}));
const suite = { url: "/suite/harborline.js" };
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.HARBORLINE_CHROMIUM,
  });
  for (const [label, resources] of [
    ["all individual archives", entries],
    ["individual archives, then suite", [...entries, suite]],
    ["suite, then individual archives", [suite, ...[...entries].reverse()]],
    ["suite only after reload", [suite]],
    ["single resource after reload", [entries[0]]],
  ] as const) {
    const page = await browser.newPage();
    try {
      const problems: string[] = [];
      page.on("pageerror", (error) => problems.push(error.message));
      page.on("response", (response) => {
        if (response.status() >= 400)
          problems.push(response.status() + " " + response.url());
      });
      await page.route("**/*", (route) => {
        const url = route.request().url();
        if (new URL(url).origin === origin) return route.continue();
        problems.push("Unexpected off-host request: " + url);
        return route.abort();
      });
      await page.goto(origin);
      const result = await page.evaluate(
        async ({ resources, tags }) => {
          const seen = new Map<string, CustomElementConstructor>();
          for (const { url } of resources) {
            await import(url);
            for (const tag of tags) {
              const constructor = customElements.get(tag);
              if (!constructor) continue;
              const previous = seen.get(tag);
              if (previous && previous !== constructor)
                throw new Error(tag + " was replaced");
              seen.set(tag, constructor);
            }
          }
          const metadata =
            (window as Window & { customCards?: { type: string }[] })
              .customCards ?? [];
          return {
            registered: tags.filter((tag) => customElements.get(tag)),
            picks: tags.map(
              (tag) =>
                [
                  tag,
                  metadata.filter(({ type }) => type === tag).length,
                ] as const,
            ),
          };
        },
        { resources, tags: entries.map(({ tag }) => tag) },
      );
      const registered =
        label === "single resource after reload"
          ? [entries[0].tag]
          : entries.map(({ tag }) => tag);
      assert.deepEqual(result.registered, registered, label);
      for (const [tag, count] of result.picks) {
        assert.ok(count <= 1, `${label}: duplicate picker entry for ${tag}`);
      }
      assert.deepEqual(problems, [], label);
      console.log("PASS standalone resource coexistence:", label);
    } finally {
      await page.close();
    }
  }
} finally {
  await browser?.close();
  server.close();
}
