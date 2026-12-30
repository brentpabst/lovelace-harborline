/** Resolve defaults from Home Assistant's display registries, not entity ID names.
 * No registry requests are needed: HA's existing frontend subscription is the
 * same one used by the native device picker and does not require admin access.
 */
<<<<<<< HEAD
import {
  entityAttributeNumber,
  entityAttributeString,
} from "./ha-attributes.mjs";
=======
import { featureMaskIncludesAll } from "./ha-supported-features.mjs";
>>>>>>> 7d876ef3d42a46eec1a21897c2c65772f6054ad4980218a8eff422aace0cb861
import { isEntityId } from "./entity-id.mjs";
import type { EntityState, HomeAssistant } from "./types.js";
import { resolveLocale } from "./localization/locale.mjs";
import { editorCopy, editorRoleCopy } from "./localization/editor-copy.mjs";

export type DeviceEntry = {
  id: string;
  name?: string | null;
  identifiers?: readonly (readonly [string, string])[];
  config_entries?: readonly string[];
  name_by_user?: string | null;
  model?: string | null;
  manufacturer?: string | null;
  entry_type?: "service" | null;
  disabled_by?: string | null;
};

export type DeviceEntityEntry = {
  entity_id: string;
  device_id?: string | null;
  platform?: string;
  translation_key?: string;
  original_name?: string | null;
  hidden?: boolean;
  disabled_by?: string | null;
  entity_category?: "config" | "diagnostic" | null;
};

export type DeviceCandidate = {
  entity: string;
  entry: DeviceEntityEntry | undefined;
  state: EntityState;
  device?: DeviceEntry;
};

export type DeviceRole = {
  domains: readonly string[];
  deviceClasses?: readonly string[];
  units?: readonly string[];
  platforms?: readonly string[];
  requiredFeatures?: number;
  /** Read-only configuration value, never a command target. */
  allowConfig?: boolean;
  match?: (candidate: DeviceCandidate) => boolean;
};

type RoleMap = Record<string, DeviceRole>;
type RoleKey<R> = Extract<keyof R, string>;
export type DeviceBindings<R extends RoleMap> = {
  device?: unknown;
  legacyAnchor?: unknown;
  roles: R;
  overrides?: Partial<Record<RoleKey<R>, unknown>>;
};

export type DeviceRoleResolution =
  | { status: "explicit" | "discovered"; entity: string }
  | {
      status:
        | "no-device"
        | "invalid-override"
        | "registry-unavailable"
        | "missing"
        | "unavailable"
        | "ambiguous";
      entity?: never;
    };

const deviceId = (value: unknown): value is string =>
  typeof value === "string" && !!value.trim() && value === value.trim();

const fromOwn = <V,>(record: Record<string, V> | undefined, key: string) =>
  record && Object.hasOwn(record, key) ? record[key] : undefined;

const listed = (choices: readonly string[] | undefined, value: unknown) =>
  !choices || (typeof value === "string" && choices.includes(value));

const compatibleDomain = (
  entity: unknown,
  role: DeviceRole,
): entity is string =>
  isEntityId(entity) && role.domains.includes(entity.split(".", 1)[0]);

const available = (state: EntityState) =>
  state.state !== "unavailable" && state.state !== "unknown";

export function deviceForEntity(
  hass: HomeAssistant | undefined,
  entity: unknown,
): string | undefined {
  if (!isEntityId(entity)) return;
  const entry = fromOwn(hass?.entities, entity);
  if (entry?.entity_id !== entity || !deviceId(entry.device_id)) return;
  const device = fromOwn(hass?.devices, entry.device_id);
  if (device?.disabled_by) return;
  return entry.device_id;
}

function qualifies(candidate: DeviceCandidate, role: DeviceRole): boolean {
  const { entity, entry, state } = candidate;
  const supportedFeatures = entityAttributeNumber(state, "supported_features");
  return (
    compatibleDomain(entity, role) &&
    !entry?.hidden &&
    !entry?.disabled_by &&
    (entry?.entity_category !== "config" || role.allowConfig === true) &&
    listed(role.platforms, entry?.platform) &&
    listed(role.deviceClasses, entityAttributeString(state, "device_class")) &&
    listed(role.units, entityAttributeString(state, "unit_of_measurement")) &&
    (role.requiredFeatures === undefined ||
<<<<<<< HEAD
      (supportedFeatures !== undefined &&
        (supportedFeatures & role.requiredFeatures) ===
          role.requiredFeatures)) &&
=======
      featureMaskIncludesAll(
        attributes.supported_features,
        role.requiredFeatures,
      )) &&
>>>>>>> 7d876ef3d42a46eec1a21897c2c65772f6054ad4980218a8eff422aace0cb861
    (!role.match || role.match(candidate))
  );
}

function candidatesFor(
  hass: HomeAssistant | undefined,
  device: unknown,
): DeviceCandidate[] {
  const registry = hass?.entities;
  if (!registry || !deviceId(device)) return [];
  const owner = fromOwn(hass?.devices, device);
  if (owner?.disabled_by) return [];
  return Object.entries(registry).flatMap(([entity, entry]) => {
    if (entry?.entity_id !== entity || entry.device_id !== device) return [];
    const state = fromOwn(hass?.states, entity);
    return state ? [{ entity, entry, state, device: owner }] : [];
  });
}

/** Include compatible offline candidates in ambiguity checks. An outage must not
 * make a different entity the default simply because it still reports data. */
export function deviceEntityCandidates(
  hass: HomeAssistant | undefined,
  device: unknown,
  role: DeviceRole,
): string[] {
  return candidatesFor(hass, device)
    .filter((candidate) => qualifies(candidate, role))
    .map(({ entity }) => entity);
}

function roleResolution(
  hass: HomeAssistant | undefined,
  device: unknown,
  role: DeviceRole,
  override: unknown,
  legacyAnchor: unknown,
  candidates: readonly DeviceCandidate[],
): DeviceRoleResolution {
  if (override !== undefined && override !== null && override !== "")
    return compatibleDomain(override, role)
      ? { status: "explicit", entity: override }
      : { status: "invalid-override" };

  if (
    device !== undefined &&
    device !== null &&
    device !== "" &&
    !deviceId(device)
  )
    return { status: "missing" };

  if (!deviceId(device) && isEntityId(legacyAnchor)) {
    // Preserve the explicitly selected anchor's own compatible reading.
    // This never permits the anchor to introduce guessed siblings.
    const state = fromOwn(hass?.states, legacyAnchor);
    const entry = fromOwn(hass?.entities, legacyAnchor);
    const owner = entry?.device_id
      ? fromOwn(hass?.devices, entry.device_id)
      : undefined;
    if (
      state &&
      !owner?.disabled_by &&
      qualifies({ entity: legacyAnchor, entry, state, device: owner }, role)
    )
      return available(state)
        ? { status: "discovered", entity: legacyAnchor }
        : { status: "unavailable" };
  }
  const assigned = deviceId(device)
    ? device
    : deviceForEntity(hass, legacyAnchor);
  if (!assigned)
    return isEntityId(legacyAnchor)
      ? { status: hass?.entities ? "missing" : "registry-unavailable" }
      : { status: "no-device" };
  if (!hass?.entities) return { status: "registry-unavailable" };
  const matches = candidates.filter((candidate) => qualifies(candidate, role));
  if (matches.length > 1) return { status: "ambiguous" };
  const candidate = matches[0];
  if (!candidate) return { status: "missing" };
  return available(candidate.state)
    ? { status: "discovered", entity: candidate.entity }
    : { status: "unavailable" };
}

export function discoverDeviceRoles<R extends RoleMap>(
  hass: HomeAssistant | undefined,
  bindings: DeviceBindings<R>,
): Record<RoleKey<R>, DeviceRoleResolution> {
  const candidates = candidatesFor(
    hass,
    deviceId(bindings.device)
      ? bindings.device
      : deviceForEntity(hass, bindings.legacyAnchor),
  );
  return Object.fromEntries(
    Object.entries(bindings.roles).map(([role, criteria]) => [
      role,
      roleResolution(
        hass,
        bindings.device,
        criteria,
        bindings.overrides?.[role as RoleKey<R>],
        bindings.legacyAnchor,
        candidates,
      ),
    ]),
  ) as Record<RoleKey<R>, DeviceRoleResolution>;
}

export function resolveDeviceRoles<R extends RoleMap>(
  hass: HomeAssistant | undefined,
  bindings: DeviceBindings<R>,
): Partial<Record<RoleKey<R>, string>> {
  const resolved = discoverDeviceRoles(hass, bindings);
  return Object.fromEntries(
    Object.entries(resolved).flatMap(([role, result]) => {
      const entity = (result as DeviceRoleResolution).entity;
      return entity ? [[role, entity]] : [];
    }),
  ) as Partial<Record<RoleKey<R>, string>>;
}

/** A readable native editor preview; these inferred values are never saved. */
export function describeDeviceRoles<R extends RoleMap>(
  hass: HomeAssistant | undefined,
  bindings: DeviceBindings<R>,
  labels: Partial<Record<RoleKey<R>, string>> = {},
  literalLabels = false,
): string[] {
  if (!deviceId(bindings.device)) return [];
  return describeResolvedDeviceRoles(
    hass,
    discoverDeviceRoles(hass, bindings),
    labels,
    literalLabels,
  );
}

/** Format any resolved typed roles without changing their runtime precedence. */
export function describeResolvedDeviceRoles<K extends string>(
  hass: HomeAssistant | undefined,
  results: Record<K, DeviceRoleResolution>,
  labels: Partial<Record<K, string>> = {},
  literalLabels = false,
): string[] {
  const locale = resolveLocale(hass);
  const labelFor = (role: K) => {
    const label = labels[role] ?? role.replace(/_/g, " ");
    return literalLabels && labels[role] !== undefined
      ? label
      : editorRoleCopy(locale, label);
  };
  const roles = Object.keys(results) as K[];
  const descriptions = roles.flatMap((role) => {
    const result = results[role];
    if (!result.entity) return [];
    const state = fromOwn(hass?.states, result.entity);
    const display = entityAttributeString(state, "friendly_name");
    return [
      labelFor(role) +
        ": " +
        (display ? display : result.entity) +
        editorCopy(
          locale,
          result.status === "explicit" ? " (override)" : " (from device)",
        ),
    ];
  });
  const ambiguous = roles.filter(
    (role) => results[role].status === "ambiguous",
  );
  if (ambiguous.length)
    descriptions.push(
      editorCopy(locale, "Multiple matches: ") +
        ambiguous.map(labelFor).join(", ") +
        editorCopy(
          locale,
          ". Select an explicit entity in the editor to choose.",
        ),
    );
  else if (
    roles.some((role) => results[role].status === "registry-unavailable")
  )
    descriptions.push(
      editorCopy(
        locale,
        "Device assignments are waiting for Home Assistant’s registry.",
      ),
    );
  else if (!descriptions.length)
    descriptions.push(
      editorCopy(
        locale,
        "No compatible available entities on this device. You can choose an explicit entity.",
      ),
    );
  return descriptions;
}
