import assert from "node:assert/strict";

/** The unqualified local/release command preserves its original behavior. */
export function resolvePortableEngineSuite(
  selection?: string,
  legacyWebKit?: string,
  wikiArtifacts?: string,
) {
  if (selection !== undefined) {
    assert(
      ["chromium", "webkit", "all"].includes(selection),
      "Invalid portable engine suite: " + selection,
    );
    assert.notEqual(
      legacyWebKit,
      "1",
      "Explicit engine selection cannot be combined with the legacy WebKit switch",
    );
  }
  const chromium = selection !== "webkit";
  const webkit =
    selection === "webkit" ||
    selection === "all" ||
    (selection === undefined && legacyWebKit === "1");
  assert(chromium || webkit, "Portable suite selected no engines");
  assert(
    !wikiArtifacts || chromium,
    "Wiki illustration capture requires the Chromium suite",
  );
  return { chromium, webkit };
}

export const portableWebKitCases = [
  "scoreboard",
  "climate",
  "rain",
  "vacuum",
] as const;
type PortableWebKitCase = (typeof portableWebKitCases)[number];

/** The same four targeted browser checks are mandatory in every WebKit run. */
export async function runPortableWebKitCases(
  checks: Record<PortableWebKitCase, () => Promise<void>>,
) {
  assert.deepEqual(Object.keys(checks).sort(), [...portableWebKitCases].sort());
  const completed: PortableWebKitCase[] = [];
  for (const name of portableWebKitCases) {
    await checks[name]();
    completed.push(name);
    console.log("PASS portable WebKit", name);
  }
  assert.deepEqual(completed, [...portableWebKitCases]);
  console.log("PASS portable WebKit exact coverage", completed.join(", "));
}
