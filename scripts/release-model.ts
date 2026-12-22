import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseDocument } from "yaml";

export const root = fileURLToPath(new URL("../", import.meta.url));
export type JsonObject = { [key: string]: JsonValue };
export type JsonValue =
  null | boolean | number | string | JsonValue[] | JsonObject;
export type Demo = {
  bindings: Record<string, JsonObject>;
  dashboard: { title: string; views: JsonObject[] };
};

export const prettyJson = (value: unknown) =>
  JSON.stringify(value, null, 2) + "\n";
export const isObject = (value: unknown): value is JsonObject =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export function checkedYaml(source: string, label: string): unknown {
  const document = parseDocument(source, { strict: true, uniqueKeys: true });
  assert.deepEqual(
    document.errors.map((error) => error.message),
    [],
    label,
  );
  return document.toJS({ maxAliasCount: 50 });
}

export function checkoutDemo(): unknown {
  const path = resolve(root, "dashboards/harborline.example.json");
  const source = readFileSync(path, "utf8");
  checkedYaml(source, path);
  return JSON.parse(source);
}

export function resolveExample(
  config: unknown,
  assetPrefix = "/hacsfiles/lovelace-harborline/assets",
): JsonObject {
  assert(isObject(config), "Demo must be an object");
  const { bindings, dashboard } = config;
  assert(isObject(bindings), "Demo bindings must be an object");
  const checkedBindings: JsonObject = bindings;
  assert(
    isObject(dashboard) && Array.isArray(dashboard.views),
    "Demo must define views",
  );
  const placements = new Map<string, number>();

  function resolveValue(
    value: JsonValue,
    active = new Set<string>(),
  ): JsonValue {
    if (Array.isArray(value))
      return value.map((item) => resolveValue(item, active));
    if (typeof value === "string")
      return value.replaceAll("__HARBORLINE_ASSETS__", assetPrefix);
    if (!isObject(value)) return value;
    if (Object.hasOwn(value, "$binding")) {
      assert(
        Object.keys(value).every((key) =>
          ["$binding", "visibility", "grid_options"].includes(key),
        ),
        "Binding has unsupported placement keys",
      );
      const binding = value.$binding;
      assert(
        typeof binding === "string" &&
          Object.hasOwn(checkedBindings, binding) &&
          isObject(checkedBindings[binding]),
        `Missing demo binding: ${binding}`,
      );
      assert(!active.has(binding), `Circular demo binding: ${binding}`);
      placements.set(binding, (placements.get(binding) ?? 0) + 1);
      const nested = new Set([...active, binding]);
      const card = resolveValue(checkedBindings[binding], nested);
      assert(isObject(card), `Binding did not resolve to a card: ${binding}`);
      return {
        ...card,
        ...Object.fromEntries(
          Object.entries(value)
            .filter(([key]) => key !== "$binding")
            .map(([key, item]) => [key, resolveValue(item, nested)]),
        ),
      };
    }
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        resolveValue(item, active),
      ]),
    );
  }

  const result = resolveValue(dashboard);
  assert(isObject(result), "Resolved dashboard must be an object");
  for (const key of Object.keys(bindings)) {
    assert.equal(placements.get(key), 1, `Binding ${key} must be placed once`);
  }
  return result;
}

export function runningAsScript(moduleUrl: string): boolean {
  return (
    process.argv[1] !== undefined &&
    fileURLToPath(moduleUrl) === resolve(process.argv[1])
  );
}
