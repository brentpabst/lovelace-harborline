// Checks configuration syntax only: entity existence/availability is feature-specific.
const ENTITY_ID = /^[a-z0-9_]+\.[a-z0-9_]+$/;

export function isEntityId(id: unknown, domain?: string): id is string {
  return (
    typeof id === "string" &&
    ENTITY_ID.test(id) &&
    (!domain || id.startsWith(domain + "."))
  );
}
