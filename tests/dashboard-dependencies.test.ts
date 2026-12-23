import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path: string) =>
  JSON.parse(readFileSync(new URL("../" + path, import.meta.url), "utf8"));

test("third-party dashboard resources are opt-in, not suite or demo requirements", () => {
  const {
    schemaVersion,
    requiredDashboardResources,
    optionalDashboardResources,
  } = read("dependencies.json");
  assert.equal(schemaVersion, 1);
  assert.deepEqual(requiredDashboardResources, []);
  assert.equal(Object.hasOwn(read("hacs.json"), "dependencies"), false);
  const ids = new Set<string>();
  const configurations = new Set<string>();
  for (const resource of optionalDashboardResources) {
    assert.match(
      resource.repository,
      /^https:\/\/github\.com\/[\w-]+\/[\w-]+$/,
    );
    assert(!ids.has(resource.id), resource.id);
    ids.add(resource.id);
    assert(!configurations.has(resource.configuration), resource.configuration);
    configurations.add(resource.configuration);
    assert(resource.usage && resource.installation && resource.fallback);
  }
  assert.deepEqual([...ids].sort(), [
    "calendar-card-pro",
    "card-mod",
    "mini-graph-card",
    "mushroom",
    "stack-in-card",
    "weather-radar-card",
  ]);
  const mushroom = optionalDashboardResources.find(
    (resource: { id: string }) => resource.id === "mushroom",
  );
  assert.equal(mushroom.configuration, "custom:mushroom-entity-card");
  assert.deepEqual(mushroom.compatibleSlots, [
    { card: "custom:harborline-header", slot: "status" },
  ]);
  const radar = optionalDashboardResources.find(
    (resource: { id: string }) => resource.id === "weather-radar-card",
  );
  assert.equal(Object.hasOwn(radar, "compatibleSlots"), false);
  const inspect = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(inspect);
    if (!value || typeof value !== "object") return;
    const node = value as Record<string, unknown>;
    if (typeof node.type === "string" && node.type.startsWith("custom:"))
      assert.match(
        node.type,
        /^custom:(?:harborline-|calendar-card-pro$)/,
        "Demo needs no other cards",
      );
    assert(!Object.hasOwn(node, "card_mod"), "Demo needs no Card Mod");
    Object.values(node).forEach(inspect);
  };
  inspect(read("dashboards/harborline.example.json"));
});
