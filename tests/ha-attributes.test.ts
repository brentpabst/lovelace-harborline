import assert from "node:assert/strict";
import { test } from "node:test";
const built = (file: string) =>
  new URL("../dist/" + file, import.meta.url).href;
const {
  attributeFiniteNumber,
  attributeRecord,
  attributeString,
  availableEntityAttribute,
  entityAttributeNumber,
  entityAttributeString,
  isAttributeRecord,
} = await import(built("ha-attributes.mjs"));
import type { EntityState } from "../src/types.js";

const entity = (
  state: string,
  attributes: Record<string, unknown> = {},
): EntityState => ({
  state,
  attributes,
});

test("isAttributeRecord rejects non-objects and arrays", () => {
  assert.equal(isAttributeRecord(null), false);
  assert.equal(isAttributeRecord("on"), false);
  assert.equal(isAttributeRecord([]), false);
  assert.equal(isAttributeRecord({ device_class: "temperature" }), true);
});

test("attributeRecord and scalar narrowers ignore invalid shapes", () => {
  assert.equal(attributeRecord(undefined), undefined);
  assert.equal(attributeString(12), undefined);
  assert.equal(attributeString(" mph "), " mph ");
  assert.equal(attributeFiniteNumber("12"), undefined);
  assert.equal(attributeFiniteNumber(Number.NaN), undefined);
  assert.equal(attributeFiniteNumber(42), 42);
});

test("availableEntityAttribute is undefined for missing and unavailable entities", () => {
  assert.equal(availableEntityAttribute(undefined, "device_class"), undefined);
  assert.equal(
    availableEntityAttribute(entity("unavailable"), "device_class"),
    undefined,
  );
  assert.equal(
    availableEntityAttribute(entity("unknown"), "device_class"),
    undefined,
  );
  assert.equal(
    availableEntityAttribute(
      entity("12.3", { unit_of_measurement: "°C" }),
      "unit_of_measurement",
    ),
    "°C",
  );
});

test("entityAttribute helpers compose narrowing for role matching fields", () => {
  const candidate = entity("idle", {
    device_class: "temperature",
    unit_of_measurement: "°F",
    supported_features: 3,
  });
  assert.equal(entityAttributeString(candidate, "device_class"), "temperature");
  assert.equal(entityAttributeString(candidate, "missing"), undefined);
  assert.equal(entityAttributeNumber(candidate, "supported_features"), 3);
  assert.equal(entityAttributeNumber(candidate, "device_class"), undefined);
});

test("entityAttributeValue still reads attributes when state is unavailable", () => {
  const offline = entity("unavailable", { device_class: "wind_speed" });
  assert.equal(entityAttributeString(offline, "device_class"), "wind_speed");
  assert.equal(availableEntityAttribute(offline, "device_class"), undefined);
});

test("entity attribute reads ignore inherited prototype properties", () => {
  const attributes = Object.create({
    friendly_name: "inherited",
    supported_features: 8,
  }) as Record<string, unknown>;
  attributes.device_class = "own";
  const inheritedOnly = entity("on", attributes);
  assert.equal(entityAttributeString(inheritedOnly, "device_class"), "own");
  assert.equal(
    entityAttributeString(inheritedOnly, "friendly_name"),
    undefined,
  );
  assert.equal(
    entityAttributeNumber(inheritedOnly, "supported_features"),
    undefined,
  );
});

test("entity attribute reads reject malformed attribute bags", () => {
  assert.equal(
    entityAttributeString(
      { state: "on", attributes: null as unknown as Record<string, unknown> },
      "device_class",
    ),
    undefined,
  );
  assert.equal(
    entityAttributeString(
      {
        state: "on",
        attributes: "not-an-object" as unknown as Record<string, unknown>,
      },
      "device_class",
    ),
    undefined,
  );
});
