/** Shared security role metadata and editor description without timeline registration. */
import {
  describeDeviceRoles,
  type DeviceCandidate,
  type DeviceRole,
} from "../device-entities.mjs";
import type { HomeAssistant } from "../types.js";

export const smartActivityTypes = Object.freeze({
  person: "person",
  vehicle: "vehicle",
  car: "vehicle",
  animal: "animal",
  pet: "animal",
  package: "package",
});
const eventTypes =
  (known: string[]) =>
  ({ state }: DeviceCandidate) => {
    const types = state.attributes.event_types;
    return (
      Array.isArray(types) &&
      types.length > 0 &&
      types.every((type) => typeof type === "string" && known.includes(type))
    );
  };
export const activityDeviceRoles: Record<string, DeviceRole> = {
  alarm: { domains: ["alarm_control_panel"] },
  lock: { domains: ["lock"] },
  garage: { domains: ["cover"], deviceClasses: ["garage"] },
  door: {
    domains: ["binary_sensor"],
    deviceClasses: ["door", "opening", "garage_door"],
  },
  window: { domains: ["binary_sensor"], deviceClasses: ["window"] },
  smart: {
    domains: ["event"],
    match: eventTypes(Object.keys(smartActivityTypes)),
  },
  motion: {
    domains: ["event", "binary_sensor"],
    match: (candidate) =>
      candidate.entity.startsWith("binary_sensor.")
        ? candidate.state.attributes.device_class === "motion"
        : eventTypes(["motion"])(candidate),
  },
  doorbell: {
    domains: ["event", "binary_sensor"],
    match: (candidate) =>
      candidate.entity.startsWith("binary_sensor.")
        ? candidate.state.attributes.device_class === "doorbell"
        : eventTypes(["ring"])(candidate),
  },
  package: { domains: ["event"], match: eventTypes(["package"]) },
};

export function describeActivityDevices(
  items: unknown,
  hass?: HomeAssistant,
): string[] {
  if (!Array.isArray(items)) return [];
  return items.flatMap((row, index) =>
    row?.device &&
    typeof row.role === "string" &&
    Object.hasOwn(activityDeviceRoles, row.role)
      ? describeDeviceRoles(
          hass,
          {
            device: row.device,
            roles: { entity: activityDeviceRoles[row.role] },
            overrides: { entity: row.entity },
          },
          { entity: row.role + " " + (index + 1) },
        )
      : [],
  );
}
export function describeActivitySlot(
  config: unknown,
  hass?: HomeAssistant,
): string[] {
  if (
    !config ||
    typeof config !== "object" ||
    !("type" in config) ||
    config.type !== "custom:harborline-security-timeline" ||
    !("sources" in config)
  )
    return [];
  return describeActivityDevices(config.sources, hass);
}
