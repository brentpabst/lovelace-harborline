import type { HomeAssistant, EntityState } from "../types.js";
import { deviceForEntity } from "../device-entities.mjs";
import { supportedFeaturesMask } from "../ha-supported-features.mjs";
import type { ApplianceConfig } from "./appliance-types.js";

const labels = {
  empty_dustbin: "Empty dustbin",
  wash_mop: "Wash mop",
  dry_mop: "Dry mop",
} as const;
export type DockAction = {
  key: keyof typeof labels;
  label: string;
  entity: string;
};
type Feature = { type: string; commands?: string[]; fan_speeds?: string[] };
const statesAllowed = [
  "cleaning",
  "docked",
  "idle",
  "paused",
  "returning",
  "error",
];
function bound(
  hass: HomeAssistant,
  id: string | undefined,
  owner: string | undefined,
  domain: string,
) {
  if (
    typeof id !== "string" ||
    !owner ||
    !id.startsWith(domain + ".") ||
    deviceForEntity(hass, id) !== owner
  )
    return false;
  const entry = hass.entities?.[id];
  return Boolean(
    entry && !entry.disabled_by && !entry.hidden && hass.states[id],
  );
}
export function vacuumControls(config: ApplianceConfig, hass: HomeAssistant) {
  const features: Feature[] = [];
  const dock: DockAction[] = [];
  const controls = config.vacuum_controls;
  const id = config.entity;
  const owner = deviceForEntity(hass, id);
  if (
    config.kind !== "vacuum" ||
    !controls ||
    !id ||
    !bound(hass, id, owner, "vacuum") ||
    (config.device && owner !== config.device)
  )
    return { features, dock };
  const state = hass.states[id]!;
  if (!statesAllowed.includes(state.state)) return { features, dock };
  const mask = supportedFeaturesMask(state.attributes?.supported_features);
  const supports = (bit: number) =>
    mask !== undefined &&
    Number.isSafeInteger(bit) &&
    bit > 0 &&
    (mask & bit) === bit;
  if (controls.cleaning === true) {
    const commands: string[] = [];
    if (
      supports(8192) ||
      (supports(4) && supports(4096) && state.state === "cleaning")
    )
      commands.push("start_pause");
    if (supports(16)) commands.push("return_home");
    if (commands.length) features.push({ type: "vacuum-commands", commands });
    const speeds: unknown = state.attributes?.fan_speed_list;
    if (
      supports(32) &&
      Array.isArray(speeds) &&
      speeds.length &&
      speeds.every((s) => typeof s === "string" && s.trim())
    )
      features.push({ type: "vacuum-fan-speed", fan_speeds: speeds });
  }
  if (
    state.state !== "docked" ||
    !bound(hass, config.station_entity, owner, "sensor") ||
    hass.states[config.station_entity!]?.state !== "idle" ||
    hass.entities?.[config.station_entity!]?.translation_key !== "station_state"
  )
    return { features, dock };
  for (const key of Object.keys(labels) as Array<keyof typeof labels>) {
    const entity = controls[key];
    if (
      !entity ||
      !bound(hass, entity, owner, "button") ||
      hass.states[entity]?.state === "unavailable"
    )
      continue;
    if (hass.entities?.[entity]?.translation_key !== "station_action_" + key)
      continue;
    // A button has no state before its first press; HA reports unknown then.
    if (
      (hass.states[entity]?.state !== "unknown" &&
        !Number.isFinite(Date.parse(hass.states[entity]?.state ?? ""))) ||
      Object.values(controls).filter((v) => v === entity).length !== 1
    )
      continue;
    dock.push({ key, label: labels[key], entity });
  }
  return { features, dock };
}

/** Check current frontend identity and query actual server states after explicit
 * confirmation. A stale/missing response never authorizes a command. */
export async function pressVacuumDock(
  current: () => { config: ApplianceConfig; hass: HomeAssistant } | undefined,
  action: DockAction,
  confirmed: boolean,
) {
  if (!confirmed) return false;
  const initial = current();
  if (
    !initial ||
    !initial.hass.callApi ||
    !vacuumControls(initial.config, initial.hass).dock.some(
      (a) => a.key === action.key && a.entity === action.entity,
    )
  )
    return false;
  const ids = [
    initial.config.entity!,
    initial.config.station_entity!,
    action.entity,
  ];
  const api = initial.hass.callApi.bind(initial.hass);
  try {
    const fresh = await Promise.all(
      ids.map((id) => api("GET", "states/" + id) as Promise<EntityState>),
    );
    const latest = current();
    if (
      !latest ||
      latest.config.entity !== ids[0] ||
      latest.config.station_entity !== ids[1] ||
      !latest.hass.callService ||
      !vacuumControls(latest.config, latest.hass).dock.some(
        (a) => a.key === action.key && a.entity === action.entity,
      )
    )
      return false;
    if (
      fresh.some(
        (s, i) =>
          !s ||
          (s.entity_id && s.entity_id !== ids[i]) ||
          typeof s.state !== "string",
      )
    )
      return false;
    const verified = {
      ...latest.hass,
      states: {
        ...latest.hass.states,
        ...Object.fromEntries(ids.map((id, i) => [id, fresh[i]])),
      },
    };
    if (
      !vacuumControls(latest.config, verified).dock.some(
        (a) => a.key === action.key && a.entity === action.entity,
      )
    )
      return false;
    await latest.hass.callService(
      "button",
      "press",
      {},
      { entity_id: action.entity },
    );
    return true;
  } catch {
    return false;
  }
}
