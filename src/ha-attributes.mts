/** Narrow integration-defined Home Assistant entity attributes at read time. */
import type { EntityState } from "./types.js";

export function isAttributeRecord(
  value: unknown,
): value is Readonly<Record<string, unknown>> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function attributeRecord(
  attributes: unknown,
): Readonly<Record<string, unknown>> | undefined {
  return isAttributeRecord(attributes) ? attributes : undefined;
}

export function entityAttributeValue(
  entity: EntityState | undefined,
  name: string,
): unknown {
  if (!entity) return undefined;
  const record = attributeRecord(entity.attributes);
  if (!record || !Object.hasOwn(record, name)) return undefined;
  return record[name];
}

/** Ignore attributes when the entity state is missing, unknown, or unavailable. */
export function availableEntityAttribute(
  entity: EntityState | undefined,
  name: string,
): unknown {
  if (!entity || entity.state === "unavailable" || entity.state === "unknown")
    return undefined;
  return entityAttributeValue(entity, name);
}

export function attributeString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

export function attributeFiniteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

export function entityAttributeString(
  entity: EntityState | undefined,
  name: string,
): string | undefined {
  return attributeString(entityAttributeValue(entity, name));
}

export function entityAttributeNumber(
  entity: EntityState | undefined,
  name: string,
): number | undefined {
  return attributeFiniteNumber(entityAttributeValue(entity, name));
}
