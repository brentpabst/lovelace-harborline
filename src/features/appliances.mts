import { editorCopy } from "../localization/editor-copy.mjs";
import {
  translate,
  resolveLocale,
  formatNumber,
  hourFormat,
} from "../localization/locale.mjs";
import type { TranslationKey } from "../localization/catalogs.mjs";
import {
  choice,
  device,
  entity,
  field,
  flag,
  form,
  normalizedEditor,
  section,
  text,
} from "../ui/editor-schema.mjs";
import {
  recorderHistoryGroups,
  recorderHistoryPath,
} from "../recorder-history.mjs";
import {
  attachHarborlineCardType,
  mobileLayoutReady,
  makeDrawerHeader,
  DrawerController,
  layoutDrawerBody,
  preserveDrawerPosition,
} from "../ui/drawers.mjs";
import {
  connect,
  createCardShell,
  makeCardHeader,
  mountCardShell,
  sharedStylesheet,
} from "../ui/chrome.mjs";
import { ChildCardHost } from "../ui/child-card-host.mjs";
import {
  vacuumControls,
  pressVacuumDock,
  type DockAction,
} from "./vacuum-controls.mjs";
import type { HomeAssistant } from "../types.js";
import {
  deviceForEntity,
  deviceEntityCandidates,
  describeDeviceRoles,
  resolveDeviceRoles,
  type DeviceRole,
} from "../device-entities.mjs";
import type {
  ApplianceConfig,
  ApplianceEntity,
  ApplianceStates,
  Kind,
  Mode,
  SheetAction,
  SheetControls,
} from "./appliance-types.js";
interface ApplianceHass extends Pick<
  HomeAssistant,
  "config" | "themes" | "locale" | "language"
> {
  states: ApplianceStates;
  callApi?(method: "GET", path: string): Promise<unknown>;
  callService(
    domain: "select" | "button",
    service: "select_option" | "press",
    data: { option?: string },
    target: { entity_id: string },
  ): Promise<unknown>;
}
interface FinishLookup {
  marker?: string;
  running: boolean;
  retryAt: number;
  work?: Promise<number>;
}
interface WaterLookup {
  start: number;
  value: string;
  work: Promise<void> | null;
  retryAt: number;
}
interface PhaseRecord {
  run?: string;
  seen: Set<string>;
  course?: string;
  last: string;
  queried?: boolean;
}
type Stage = [phase: string, label: string, icon: string];

const copyKeys: Readonly<Record<string, TranslationKey>> = {
  Washer: "appliance.washer",
  Dryer: "appliance.dryer",
  Dishwasher: "appliance.dishwasher",
  Vacuum: "appliance.vacuum",
  Off: "appliance.off",
  Unavailable: "appliance.unavailable",
  Done: "appliance.done",
  Paused: "appliance.paused",
  Idle: "appliance.idle",
  "Delayed start": "appliance.delayedStart",
  Running: "appliance.running",
  Sensing: "appliance.sensing",
  "Pre-Wash": "appliance.preWash",
  Cleaning: "appliance.cleaning",
  Rinsing: "appliance.rinsing",
  "Interim Rinse": "appliance.interimRinse",
  "Final Rinse": "appliance.finalRinse",
  Drying: "appliance.drying",
  Reactivating: "appliance.reactivating",
  Wash: "appliance.wash",
  Rinse: "appliance.rinse",
  Spin: "appliance.spin",
  Dry: "appliance.dry",
  Cool: "appliance.cool",
  Washing: "appliance.washing",
  Spinning: "appliance.spinning",
  Cooling: "appliance.cooling",
  Started: "appliance.started",
  Elapsed: "appliance.elapsed",
  Water: "appliance.water",
  "Spin speed": "appliance.spinSpeed",
  "Dry level": "appliance.dryLevel",
  Heat: "appliance.heat",
  Used: "appliance.used",
  "Est. start": "appliance.estStart",
  "Est. finish": "appliance.estFinish",
  "Awaiting washer": "appliance.awaitingWasher",
  "Not reported": "appliance.notReported",
  TurboWash: "appliance.turboWash",
  On: "appliance.on",
  "Pre-wash": "appliance.preWashSetting",
  Steam: "appliance.steam",
  Finishing: "appliance.finishing",
  Docked: "appliance.docked",
  Charging: "appliance.charging",
  "Returning to dock": "appliance.returningToDock",
  Error: "appliance.error",
  "Status unknown": "appliance.statusUnknown",
  "Cleaning time": "appliance.cleaningTime",
  "Area cleaned": "appliance.areaCleaned",
  "Mop attached": "appliance.mopAttached",
  "Emptying dustbin": "appliance.emptyingDustbin",
  "Washing mop": "appliance.washingMop",
  "Drying mop": "appliance.dryingMop",
  Suction: "appliance.suction",
  Station: "appliance.station",
  Battery: "appliance.battery",
  "Battery level": "appliance.batteryLevel",
  "Active map": "appliance.activeMap",
  "Mop attachment": "appliance.mopAttachment",
  Attached: "appliance.attached",
  "Not attached": "appliance.notAttached",
  "Water flow": "appliance.waterFlow",
  "Main brush life": "appliance.mainBrushLife",
  "Side brush life": "appliance.sideBrushLife",
  "Filter life": "appliance.filterLife",
  "Cleaning solution": "appliance.cleaningSolution",
  "Dust bag": "appliance.dustBag",
  "Mop life": "appliance.mopLife",
  "Unit care": "appliance.unitCare",
  "Start cycle": "appliance.startCycle",
  "Resume cycle": "appliance.resumeCycle",
  "Pause cycle": "appliance.pauseCycle",
  "Sending request…": "appliance.sendingRequest",
  "Cycle selection sent.": "appliance.cycleSelectionSent",
  "Request sent. Waiting for the appliance to update.":
    "appliance.requestSentWaitingForTheApplianceToUpdate",
  "Couldn’t send the request. Check the appliance and try again.":
    "appliance.couldnTSendTheRequestCheckTheApplianceAndTryAgain",
  "Last cycle finished": "appliance.lastCycleFinished",
  "Rinse aid": "appliance.rinseAid",
  PowerDisk: "appliance.powerdisk",
  "Cycle details": "appliance.cycleDetails",
  "Close appliance details": "appliance.closeApplianceDetails",
  Scheduled: "appliance.scheduled",
  "Cycle paused": "appliance.cyclePaused",
  "Cycle complete": "appliance.cycleComplete",
  "Time not available": "appliance.timeNotAvailable",
  Ready: "appliance.ready",
  "Waiting for the scheduled start": "appliance.waitingForTheScheduledStart",
  "Cycle progress": "appliance.cycleProgress",
  "Cycle stages": "appliance.cycleStages",
  Controls: "appliance.controls",
  Cycle: "appliance.cycle",
  "Read-only in Home Assistant": "appliance.readOnlyInHomeAssistant",
  "Controls locked during delayed start":
    "appliance.controlsLockedDuringDelayedStart",
  "Turn on the appliance to use remote controls":
    "appliance.turnOnTheApplianceToUseRemoteControls",
  "No remote controls available in this state":
    "appliance.noRemoteControlsAvailableInThisState",
  "View device history": "appliance.viewDeviceHistory",
  "Request sent. Waiting for the station to update.":
    "appliance.requestSentWaitingForTheStationToUpdate",
  "Station state could not be confirmed or request failed.":
    "appliance.stationStateCouldNotBeConfirmedOrRequestFailed",
  "Device details": "appliance.deviceDetails",
  "Cleaning controls": "appliance.cleaningControls",
  "Open in Home Assistant to access native controls.":
    "appliance.openInHomeAssistantToAccessNativeControls",
  "Dock maintenance": "appliance.dockMaintenance",
  "Empty dustbin": "appliance.emptyDustbin",
  "Wash mop": "appliance.washMop",
  "Dry mop": "appliance.dryMop",
  Cancel: "appliance.cancel",
  "Reported readings": "appliance.reportedReadings",
  "View in Home Assistant": "appliance.viewInHomeAssistant",
  Status: "appliance.status",
  "Estimated schedule": "appliance.estimatedSchedule",
  "Cycle settings": "appliance.cycleSettings",
  "Countdown resumes when the appliance does":
    "appliance.countdownResumesWhenTheApplianceDoes",
  "Waiting for an appliance update": "appliance.waitingForAnApplianceUpdate",
  "Estimated cycle time remaining": "appliance.estimatedCycleTimeRemaining",
};
/** Translate only an explicitly known Harborline label. Raw configured names,
 * map names, program options, service values and state tokens stay unchanged. */
export function applianceCopy(locale: string, copy: string): string {
  return Object.hasOwn(copyKeys, copy)
    ? translate(locale, copyKeys[copy])
    : copy;
}
type LocaleSource = Pick<HomeAssistant, "locale" | "language">;

const applianceNames = {
  washer: "Washer",
  dryer: "Dryer",
  dishwasher: "Dishwasher",
  vacuum: "Vacuum",
};
const applianceIcons = {
  washer: "mdi:washing-machine",
  dryer: "mdi:tumble-dryer",
  dishwasher: "mdi:dishwasher",
  vacuum: "mdi:robot-vacuum",
};
export function applianceDisplayConfig(
  config: ApplianceConfig,
): ApplianceConfig {
  return {
    ...config,
    title: config.title || applianceNames[config.kind],
    icon: config.icon || applianceIcons[config.kind],
  };
}
const dishwasherRoles = {
  // Miele core publishes these stable, translated role keys in its registry.
  // "start_time" is a duration; only "start" represents the timestamp.
  entity: {
    domains: ["sensor"],
    platforms: ["miele"],
    match: ({ entry, device }) =>
      entry?.translation_key === "status" &&
      device?.model?.toLowerCase() === "dishwasher",
  },
  phase_entity: mieleRole("program_phase"),
  program_entity: mieleRole("program_id"),
  start_entity: mieleRole("start", ["timestamp"]),
  end_entity: mieleRole("finish", ["timestamp"]),
  remaining_entity: mieleRole(
    "remaining_time",
    ["duration"],
    ["min", "h", "s"],
  ),
  elapsed_entity: mieleRole("elapsed_time", ["duration"], ["min", "h", "s"]),
  water_entity: mieleRole("water_consumption", ["water"], ["L", "gal"]),
  energy_entity: mieleRole("energy_consumption", ["energy"], ["kWh", "Wh"]),
  rinse_aid: mieleRole("rinse_aid_level", undefined, ["%"]),
  powerdisk: mieleRole("power_disk_level", undefined, ["%"]),
} satisfies Record<string, DeviceRole>;
function mieleRole(
  key: string,
  deviceClasses?: string[],
  units?: string[],
): DeviceRole {
  return {
    domains: ["sensor"],
    platforms: ["miele"],
    ...(deviceClasses ? { deviceClasses } : {}),
    ...(units ? { units } : {}),
    match: ({ entry }) => entry?.translation_key === key,
  };
}
// Stable entity registry translation keys from supported integrations; never
// match a renamed entity's ID or confuse a lifetime total with a current run.
const vacuumRole = (
  key: string,
  domain = "sensor",
  units?: string[],
  allowConfig = false,
): DeviceRole => ({
  domains: [domain],
  ...(units ? { units } : {}),
  ...(allowConfig ? { allowConfig: true } : {}),
  match: ({ entry }) => entry?.translation_key === key,
});
const vacuumRoles = {
  entity: { domains: ["vacuum"] },
  battery_entity: {
    domains: ["sensor"],
    deviceClasses: ["battery"],
    units: ["%"],
  },
  cleaning_duration_entity: vacuumRole("stats_time", "sensor", [
    "s",
    "min",
    "h",
  ]),
  area_entity: vacuumRole("stats_area", "sensor", ["m²", "ft²"]),
  station_entity: vacuumRole("station_state"),
  map_entity: vacuumRole("active_map", "select", undefined, true),
  mop_entity: vacuumRole("water_mop_attached", "binary_sensor"),
  water_flow_entity: vacuumRole("water_amount", "number", undefined, true),
  main_brush_entity: vacuumRole("lifespan_brush", "sensor", ["%"]),
  side_brush_entity: vacuumRole("lifespan_side_brush", "sensor", ["%"]),
  filter_entity: vacuumRole("lifespan_filter", "sensor", ["%"]),
  solution_entity: vacuumRole("lifespan_cleaning_solution", "sensor", ["%"]),
  dust_bag_entity: vacuumRole("lifespan_dust_bag", "sensor", ["%"]),
  round_mop_entity: vacuumRole("lifespan_round_mop", "sensor", ["%"]),
  unit_care_entity: vacuumRole("lifespan_unit_care", "sensor", ["%"]),
} satisfies Record<string, DeviceRole>;
const vacuumLabels = {
  entity: "Vacuum entity",
  battery_entity: "Battery",
  cleaning_duration_entity: "Cleaning time",
  area_entity: "Area cleaned",
  station_entity: "Station",
  map_entity: "Active map",
  mop_entity: "Mop attachment",
  water_flow_entity: "Water flow",
  main_brush_entity: "Main brush life",
  side_brush_entity: "Side brush life",
  filter_entity: "Filter life",
  solution_entity: "Cleaning solution",
  dust_bag_entity: "Dust bag",
  round_mop_entity: "Mop life",
  unit_care_entity: "Unit care",
};
function vacuumBinding(config: ApplianceConfig) {
  return {
    device: config.device,
    legacyAnchor: config.entity,
    roles: vacuumRoles,
    overrides: config,
  };
}
function resolveVacuumConfig(config: ApplianceConfig, hass?: HomeAssistant) {
  const binding = vacuumBinding(config);
  const resolved = resolveDeviceRoles(hass, binding);
  const result = { ...config };
  for (const key of Object.keys(vacuumRoles)) {
    if (resolved[key]) result[key] = resolved[key];
    else delete result[key];
  }
  // Preserve the uniquely compatible anchor even when unavailable: its status
  // must say unavailable, and its identity must not jump to a second device.
  if (!result.entity && config.device && !config.entity) {
    const candidates = deviceEntityCandidates(
      hass,
      config.device,
      vacuumRoles.entity,
    );
    if (candidates.length === 1) result.entity = candidates[0];
  }
  result.title ||= applianceNames.vacuum;
  result.icon ||= "mdi:robot-vacuum";
  delete result.controls;
  return result;
}
function laundryStatus(kind: "washer" | "dryer"): DeviceRole {
  // The legacy ThinQ aggregate provides cycle metadata as state attributes.
  // Independent counters and generic current-state enums are not aggregates.
  return {
    domains: ["sensor"],
    match: ({ state }) => {
      const attrs = state.attributes ?? {};
      const has = (key: string) => Object.hasOwn(attrs, key);
      const typeEvidence =
        kind === "washer"
          ? has("water_temp") || has("spin_speed")
          : has("dry_level") || has("temp_control");
      return (
        has("run_state") &&
        (has("current_course") || has("remain_time")) &&
        typeEvidence &&
        ["on", "off", "unknown", "unavailable"].includes(state.state)
      );
    },
  };
}

function applianceBinding(config: ApplianceConfig) {
  const roles: Record<string, DeviceRole> =
    config.kind === "vacuum"
      ? vacuumRoles
      : config.kind === "dishwasher"
        ? dishwasherRoles
        : { entity: laundryStatus(config.kind) };
  return {
    device: config.device,
    roles,
    overrides: { ...config, ...config.supplies },
  };
}

/** Legacy status anchors authorize only read-only Miele dishwasher consumables.
 * The registry device and status role must both be positively identified. */
function legacySupplyBinding(config: ApplianceConfig, hass?: HomeAssistant) {
  if (config.device || config.kind !== "dishwasher" || !config.entity) return;
  const device = deviceForEntity(hass, config.entity);
  const owner = device && hass?.devices?.[device];
  const entry = hass?.entities?.[config.entity];
  if (
    !device ||
    !owner ||
    owner.id !== device ||
    owner.model?.toLowerCase() !== "dishwasher" ||
    entry?.platform !== "miele" ||
    entry.translation_key !== "status" ||
    entry.disabled_by ||
    entry.hidden ||
    !config.entity.startsWith("sensor.")
  )
    return;
  return {
    device,
    roles: {
      rinse_aid: dishwasherRoles.rinse_aid,
      powerdisk: dishwasherRoles.powerdisk,
    },
    overrides: config.supplies,
  };
}

/** Device defaults are resolved transiently against the current HA registry.
 * Authored overrides remain authoritative and are never copied from inferred IDs. */
export function resolveApplianceConfig(
  config: ApplianceConfig,
  hass?: HomeAssistant,
): ApplianceConfig {
  if (config.kind === "vacuum") return resolveVacuumConfig(config, hass);
  if (!config.device) {
    const binding = legacySupplyBinding(config, hass);
    if (!binding) return config;
    const resolved = resolveDeviceRoles(hass, binding);
    const supplies = { ...config.supplies };
    for (const key of ["rinse_aid", "powerdisk"] as const) {
      if (!Object.hasOwn(supplies, key) && resolved[key])
        supplies[key] = resolved[key];
    }
    return Object.keys(supplies).length ? { ...config, supplies } : config;
  }
  const binding = applianceBinding(config);
  const resolved = resolveDeviceRoles(hass, binding);
  const result: ApplianceConfig = { ...config };
  for (const key of Object.keys(binding.roles)) {
    if (key === "rinse_aid" || key === "powerdisk") continue;
    if (resolved[key]) result[key] = resolved[key];
    else delete result[key];
  }
  if (config.kind === "dishwasher") {
    const supplies = { ...config.supplies };
    for (const key of ["rinse_aid", "powerdisk"] as const) {
      if (resolved[key]) supplies[key] = resolved[key];
      else delete supplies[key];
    }
    if (Object.keys(supplies).length) result.supplies = supplies;
    else delete result.supplies;
  }
  if (!result.title) result.title = applianceNames[result.kind];
  // No remote operation may combine evidence from separate/unknown devices.
  if (result.controls) {
    const ids = [
      result.entity,
      result.phase_entity,
      result.program_entity,
      result.completed_entity,
      ...Object.values(result.controls),
    ].filter(Boolean);
    if (
      !result.entity ||
      ids.some((id) => deviceForEntity(hass, id) !== result.device)
    )
      delete result.controls;
  }
  return result;
}

export function describeApplianceConfig(
  config: Record<string, unknown>,
  hass?: HomeAssistant,
) {
  if (config.kind === "vacuum")
    return describeDeviceRoles(
      hass,
      vacuumBinding(config as unknown as ApplianceConfig),
      vacuumLabels,
    );
  if (!["washer", "dryer", "dishwasher"].includes(String(config.kind)))
    return [];
  const c = config as unknown as ApplianceConfig;
  if (!c.device) {
    const binding = legacySupplyBinding(c, hass);
    return binding
      ? describeDeviceRoles(hass, binding, {
          rinse_aid: "Rinse aid",
          powerdisk: "PowerDisk",
        })
      : [];
  }
  const descriptions = describeDeviceRoles(hass, applianceBinding(c), {
    entity: "Status",
    phase_entity: "Phase",
    program_entity: "Program",
    start_entity: "Started",
    end_entity: "Estimated finish",
    remaining_entity: "Remaining",
    elapsed_entity: "Elapsed",
    water_entity: "Water used",
    energy_entity: "Energy used",
    rinse_aid: "Rinse aid",
    powerdisk: "PowerDisk",
  });
  if (c.controls && !resolveApplianceConfig(c, hass).controls)
    descriptions.push(
      editorCopy(
        resolveLocale(hass),
        "Remote controls need verified bindings on the selected device.",
      ),
    );
  return descriptions;
}

export function applianceEditorCommit({
  original,
  next,
}: {
  original: Record<string, unknown>;
  next: Record<string, unknown>;
}): Record<string, unknown> {
  if (
    original.device !== next.device ||
    original.kind !== next.kind ||
    (original.kind === "vacuum" && original.entity !== next.entity)
  ) {
    // Device/kind selection is not consent to move existing command bindings.
    const safe = { ...next };
    delete safe.controls;
    delete safe.vacuum_controls;
    if (original.kind === "vacuum" || next.kind === "vacuum") {
      for (const key of Object.keys(vacuumRoles)) {
        if (safe[key] === original[key]) delete safe[key];
      }
    }
    return safe;
  }
  return next;
}

const css = new URL("../styles/appliance-card.css", import.meta.url);
const detailsCss = new URL("../styles/appliance-drawer.css", import.meta.url);
export function lastProgramEnd(rows: unknown, start: number, end: number) {
  const recorded = recorderHistoryGroups(rows)[0] ?? [];
  const candidates = recorded
    .filter((r) => r.state === "program_ended")
    .map((r) => timestamp(r.last_changed || r.last_updated))
    .filter((t) => t > start + 1000 && t <= end);
  return candidates.length ? Math.max(...candidates) : NaN;
}
function findDishwasherFinish(
  hass: ApplianceHass,
  entity: string,
  dishwasherHistory: Map<string, FinishLookup>,
) {
  const state = hass.states[entity];
  if (
    !state ||
    !["off", "idle", "on"].includes(state.state) ||
    typeof hass.callApi !== "function"
  )
    return null;
  const now = Date.now(),
    start = now - 7 * 86400000;
  const marker = state.last_changed;
  const prior = dishwasherHistory.get(entity);
  if (
    prior &&
    prior.marker === marker &&
    (prior.running || prior.retryAt > now)
  )
    return prior.work;
  const item: FinishLookup = { marker, running: true, retryAt: Infinity };
  const url = recorderHistoryPath(start, [entity], {
    minimalResponse: "1",
    noAttributes: "1",
    end: now,
  });
  item.work = Promise.resolve()
    .then(() => hass.callApi("GET", url))
    .then((rows) => lastProgramEnd(rows, start, now))
    .catch(() => {
      item.retryAt = Date.now() + 60000;
      return NaN;
    })
    .finally(() => {
      item.running = false;
    });
  dishwasherHistory.set(entity, item);
  return item.work;
}
const known = new Set([
  "",
  "-",
  "unknown",
  "unavailable",
  "not_running",
  "no_program",
]);
const fine = (s: unknown) => s != null && !known.has(String(s).toLowerCase());
const readable = (s: unknown) =>
  String(s)
    .replace(/_/g, " ")
    .replace(/^./, (m) => m.toUpperCase());
const phaseNames: Partial<Record<string, string>> = {
  "detecting load level": "Sensing",
  "load sensing": "Sensing",
  pre_dishwash: "Pre-Wash",
  main_dishwash: "Cleaning",
  rinse: "Rinsing",
  interim_rinse: "Interim Rinse",
  final_rinse: "Final Rinse",
  drying: "Drying",
  reactivating: "Reactivating",
};
const stageSets: Partial<Record<Kind, string[]>> = {
  washer: ["Wash", "Rinse", "Spin"],
  dryer: ["Dry", "Cool"],
};
const stageIndexes: Partial<Record<string, number>> = {
  washing: 0,
  rinsing: 1,
  spinning: 2,
  drying: 0,
  cooling: 1,
};
const timestamp = (s: unknown) =>
  typeof s === "string" && s.includes("T") ? Date.parse(s) : NaN;
const waterSetting = (s: unknown) =>
  fine(s) &&
  !["not selected", "not available"].includes(String(s).toLowerCase())
    ? readable(s)
    : "";
export function priorWasherWater(response: unknown, start: number) {
  if (!Number.isFinite(start)) return "";
  const [rows = []] = recorderHistoryGroups(response);
  return (
    rows
      .filter(
        (row) =>
          row.state === "on" && timestamp(row.attributes?.start_time) === start,
      )
      .map((row) => ({
        value: waterSetting(row.attributes?.water_temp),
        time: timestamp(row.last_updated || row.last_changed),
      }))
      .filter((row) => row.value && row.time >= start - 1000)
      .sort((a, b) => b.time - a.time)[0]?.value || ""
  );
}
function recoverWasherWater(
  hass: ApplianceHass,
  entity: string,
  washerWaterCache: Map<string, WaterLookup>,
) {
  const machine = hass.states[entity],
    start = timestamp(machine?.attributes?.start_time),
    now = Date.now();
  if (
    machine?.state !== "on" ||
    String(machine.attributes?.run_state || "")
      .trim()
      .toLowerCase() === "delay set" ||
    !(start <= now && start > now - 86400000)
  )
    return null;
  let cached = washerWaterCache.get(entity);
  if (cached?.start !== start) {
    cached = { start, value: "", work: null, retryAt: 0 };
    washerWaterCache.set(entity, cached);
  }
  const current = waterSetting(machine.attributes.water_temp);
  if (current) {
    cached.value = current;
    return cached;
  }
  if (
    cached.value ||
    cached.work ||
    cached.retryAt > now ||
    typeof hass.callApi !== "function"
  )
    return cached;
  const path = recorderHistoryPath(start, [entity], { end: now });
  cached.work = Promise.resolve()
    .then(() => hass.callApi("GET", path))
    .then((rows) => {
      if (!cached.value) cached.value = priorWasherWater(rows, start);
    })
    .catch(() => {})
    .finally(() => {
      cached.work = null;
      cached.retryAt = Date.now() + 60000;
    });
  return cached;
}
const msOfDuration = (s: unknown) => {
  if (typeof s !== "string" || !/^\d+:\d{2}:\d{2}$/.test(s)) return NaN;
  return s.split(":").reduce((a, b) => 60 * a + Number(b), 0) * 1000;
};
const number = (s: unknown) =>
  fine(s) && Number.isFinite(Number(s)) ? Number(s) : NaN;
const fmt = (ms: number, locale = "en-US") => {
  const m = Math.max(1, Math.ceil(ms / 60000));
  return m >= 60
    ? translate(locale, "appliance.hoursMinutes", {
        hours: formatNumber(locale, Math.floor(m / 60)),
        minutes: formatNumber(locale, m % 60, {
          minimumIntegerDigits: 2,
          useGrouping: false,
        }),
      })
    : translate(locale, "appliance.minutes", {
        minutes: formatNumber(locale, m),
      });
};
// Fraction of the latest estimated running window that is still left.
export function countdownFraction(remaining: number, total: number) {
  return remaining > 0 &&
    Number.isFinite(total) &&
    total > 0 &&
    total <= 86400000
    ? Math.min(1000, Math.round((1000 * remaining) / total))
    : null;
}
export function applianceState(
  c: ApplianceConfig,
  states: ApplianceStates,
  now = Date.now(),
  waterFromCycle = "",
  recordedEnd = NaN,
  localeSource?: LocaleSource,
) {
  const locale = resolveLocale(localeSource);
  const get = (id?: string): ApplianceEntity => states[id] || {};
  const unit = get(c.entity),
    a = unit.attributes || {};
  const raw = String(unit.state || "unknown").toLowerCase();
  const phaseRaw = get(c.phase_entity).state ?? a.run_state;
  const phaseKey = String(phaseRaw || "").toLowerCase();
  const course = get(c.program_entity).state ?? a.current_course;
  const completionSensor = get(c.completed_entity);
  const completion = completionSensor.state ?? a.run_completed;
  const dishwasher = c.kind === "dishwasher";
  const isUnavailable = ["unknown", "unavailable", "not_connected"].includes(
    raw,
  );
  const delayed =
    c.kind === "washer" && raw === "on" && phaseKey.trim() === "delay set";
  const done =
    !isUnavailable &&
    (dishwasher
      ? raw === "program_ended" || (raw === "in_use" && phaseKey === "finished")
      : completion === "on" ||
        ["cycle finished", "finished"].includes(phaseKey));
  const paused = dishwasher
    ? raw === "pause"
    : ["pause", "paused", "stopped"].includes(phaseKey);
  const active =
    !isUnavailable &&
    !done &&
    !delayed &&
    (dishwasher
      ? ["in_use", "autocleaning"].includes(raw)
      : raw === "on" && fine(phaseRaw) && !paused);
  const phase =
    phaseNames[phaseKey] || (fine(phaseRaw) ? readable(phaseRaw) : "Running");
  const labels = {
    off: "Off",
    unavailable: "Unavailable",
    finished: "Done",
    paused: "Paused",
    idle: "Idle",
    delayed: "Delayed start",
    running: "Running",
  };
  const endedAt = dishwasher
    ? raw === "program_ended"
      ? timestamp(unit.last_changed)
      : phaseKey === "finished" && raw === "in_use"
        ? timestamp(get(c.phase_entity).last_changed)
        : recordedEnd
    : completionSensor.state === "on"
      ? timestamp(completionSensor.last_changed)
      : ["cycle finished", "finished"].includes(phaseKey) && raw !== "off"
        ? timestamp(get(c.phase_entity).last_changed)
        : NaN;
  const reportedStart = timestamp(
    dishwasher ? get(c.start_entity).state : a.start_time,
  );
  const hasFinish = Number.isFinite(endedAt) && endedAt <= now;
  const recentFinish =
    hasFinish && now - endedAt < 30 * 60000 && !(reportedStart > endedAt);
  const mode: Mode = isUnavailable
    ? "unavailable"
    : delayed
      ? "delayed"
      : paused
        ? "paused"
        : active
          ? "running"
          : recentFinish
            ? "finished"
            : raw === "off"
              ? "off"
              : "idle";
  const remaining = get(c.remaining_entity);
  const endPrimary = timestamp(
    dishwasher ? get(c.end_entity).state : a.end_time,
  );
  const anc = Date.parse(
    dishwasher ? remaining.last_changed : unit.last_updated,
  );
  const remainingUnit = remaining.attributes?.unit_of_measurement;
  const duration = dishwasher
    ? ["min", "h", "s"].includes(remainingUnit)
      ? number(remaining.state) *
        { min: 60000, h: 3600000, s: 1000 }[remainingUnit]
      : NaN
    : msOfDuration(a.remain_time);
  const end = Number.isFinite(endPrimary)
    ? endPrimary
    : duration > 0 && Number.isFinite(anc)
      ? anc + duration
      : NaN;
  const timeZone = c.time_zone;
  const clock = new Intl.DateTimeFormat(locale, {
    hour: "numeric",
    minute: "2-digit",
    ...hourFormat(localeSource),
    ...(timeZone ? { timeZone } : {}),
  });
  const hasEta =
    active && Number.isFinite(end) && end > now && end - now <= 21600000;
  const eta = hasEta ? fmt(end - now, locale) : "";
  const finish = hasEta ? clock.format(new Date(end)) : "";
  const flow =
    (active || paused) &&
    String(course).toLowerCase() === "normal" &&
    stageSets[c.kind] &&
    Number.isInteger(stageIndexes[phaseKey])
      ? { names: stageSets[c.kind], index: stageIndexes[phaseKey] }
      : null;
  const next = flow && active ? flow.names[flow.index + 1] || "" : "";
  const started = reportedStart;
  const elapsed = get(c.elapsed_entity);
  const elapsedUnit = elapsed.attributes?.unit_of_measurement;
  const elapsedMs = ["min", "h", "s"].includes(elapsedUnit)
    ? number(elapsed.state) * { min: 60000, h: 3600000, s: 1000 }[elapsedUnit]
    : NaN;
  const fromStart = started <= now ? end - started : NaN;
  const total =
    fromStart > 0
      ? fromStart
      : dishwasher
        ? elapsedMs >= 0 && duration > 0
          ? elapsedMs + duration
          : NaN
        : msOfDuration(a.initial_time);
  const progress = hasEta ? countdownFraction(end - now, total) : null;
  const runningDetails: { label: string; value: string }[] = [];
  const detail = (label: string, value: string) => {
    if (value) runningDetails.push({ label, value });
  };
  const setting = (s: unknown) =>
    fine(s) &&
    !["not selected", "not available"].includes(String(s).toLowerCase())
      ? readable(s)
      : "";
  if (active || paused) {
    const hasStarted = started > now - 86400000 && started <= now;
    if (hasStarted) detail("Started", clock.format(started));
    const pauseAt = timestamp(get(c.phase_entity).last_changed);
    const endElapsed = paused ? pauseAt : now;
    const runElapsed =
      dishwasher && elapsedMs >= 0
        ? elapsedMs
        : hasStarted && endElapsed >= started && endElapsed <= now
          ? endElapsed - started
          : NaN;
    if (runElapsed >= 0) {
      const elapsedMinutes = Math.floor(runElapsed / 60000);
      detail(
        "Elapsed",
        elapsedMinutes > 0
          ? fmt(elapsedMinutes * 60000, locale)
          : translate(locale, "appliance.minutes", { minutes: 0 }),
      );
    }
    if (c.kind === "washer") {
      detail("Water", setting(a.water_temp) || waterFromCycle);
      detail("Spin speed", setting(a.spin_speed));
    } else if (c.kind === "dryer") {
      detail("Dry level", setting(a.dry_level));
      detail("Heat", setting(a.temp_control));
    } else if (dishwasher) {
      const usage = (entity: string, units: string[], digits: number) => {
        const sensor = get(entity),
          unit = sensor.attributes?.unit_of_measurement;
        const value = number(sensor.state);
        return units.includes(unit) && value > 0
          ? formatNumber(locale, value, { maximumFractionDigits: digits }) +
              " " +
              unit
          : "";
      };
      const water = usage(c.water_entity, ["gal", "L"], 1);
      const energy = usage(c.energy_entity, ["kWh", "Wh"], 2);
      const used = [water, energy].filter(Boolean).join(" · ");
      if (used) detail("Used", used);
    }
  }
  const last = hasFinish && ["off", "idle", "finished"].includes(mode);
  const dateFormat = new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    ...(timeZone ? { timeZone } : {}),
  });
  const dateKey = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    ...(timeZone ? { timeZone } : {}),
  });
  const delayedCopy = "";
  if (delayed) {
    // LG's start_time marks setup, not the scheduled wash. Anchor the reserve
    // duration to its report timestamp, not the viewer's clock.
    const reserve = msOfDuration(a.reserve_time);
    const start =
      reserve > 0 && reserve <= 86400000 && Number.isFinite(anc)
        ? anc + reserve
        : NaN;
    const formatSchedule = (t: number) =>
      dateKey.format(t) === dateKey.format(now)
        ? clock.format(t)
        : translate(locale, "appliance.dateAt", {
            date: dateFormat.format(t),
            time: clock.format(t),
          });
    if (Number.isFinite(start) && start > now) {
      detail("Est. start", formatSchedule(start));
      const estimatedFinish =
        endPrimary > start && endPrimary - start <= 86400000
          ? endPrimary
          : duration > 0 && duration <= 86400000
            ? start + duration
            : NaN;
      if (Number.isFinite(estimatedFinish))
        detail("Est. finish", formatSchedule(estimatedFinish));
    } else {
      detail(
        "Est. start",
        Number.isFinite(start) ? "Awaiting washer" : "Not reported",
      );
    }
    detail("Water", setting(a.water_temp));
    detail("Spin speed", setting(a.spin_speed));
    if (a.turbo_wash === "on") detail("TurboWash", "On");
    if (a.pre_wash === "on") detail("Pre-wash", "On");
    if (a.steam === "on") detail("Steam", "On");
  }
  const finishedAt = last
    ? dateKey.format(endedAt) === dateKey.format(now)
      ? clock.format(endedAt)
      : translate(locale, "appliance.dateAt", {
          date: dateFormat.format(endedAt),
          time: clock.format(endedAt),
        })
    : "";
  return {
    next,
    finishedAt,
    delayedCopy,
    runningDetails,
    progress,
    mode,
    status: labels[mode],
    phase: active
      ? !eta && Number.isFinite(end) && end <= now
        ? "Finishing"
        : phase
      : labels[mode],
    course:
      fine(course) && mode !== "idle" && mode !== "unavailable"
        ? readable(course)
        : "",
    eta,
    finish,
    flow,
  };
}
const el = <K extends string>(
  type: K,
  cls?: string,
  content?: string,
): K extends keyof HTMLElementTagNameMap
  ? HTMLElementTagNameMap[K]
  : HTMLElement => {
  const n = document.createElement(type);
  if (cls) n.className = cls;
  if (content != null) n.textContent = content;
  return n as K extends keyof HTMLElementTagNameMap
    ? HTMLElementTagNameMap[K]
    : HTMLElement;
};
const knownRunning: Partial<Record<Kind, Set<string>>> = {
  washer: new Set([
    "detecting",
    "detecting load level",
    "load sensing",
    "sensing",
    "pre wash",
    "prewash",
    "pre-wash",
    "washing",
    "rinsing",
    "spinning",
    "soaking",
    "steam",
  ]),
  dryer: new Set(["detecting", "sensing", "drying", "cooling", "steam"]),
};
const lower = (s: unknown) =>
  String(s ?? "")
    .trim()
    .toLowerCase();
export function sheetControls(
  c: ApplianceConfig,
  v: { mode: Mode },
  states: ApplianceStates,
): SheetControls {
  const ids = c.controls,
    a = states[c.entity],
    p = lower(states[c.phase_entity]?.state ?? a?.attributes?.run_state);
  const domain = (id: unknown, d: string): id is string =>
    typeof id === "string" &&
    id.startsWith(d + ".") &&
    /^[a-z_]+\.[a-z0-9_]+$/.test(id);
  const available = (id?: string) =>
    domain(id, "select") &&
    states[id] &&
    !["unavailable", "unknown", ""].includes(lower(states[id].state));
  // Button 'unknown' is normal until first press, unlike 'unavailable'.
  const readyButton = (id?: string) =>
    domain(id, "button") &&
    !!states[id] &&
    !["", "unavailable"].includes(lower(states[id].state));
  if (
    !ids ||
    !knownRunning[c.kind] ||
    !domain(c.entity, "sensor") ||
    a?.state !== "on" ||
    ["delayed", "unavailable", "finished"].includes(v.mode) ||
    p === "delay set"
  )
    return {};
  if (v.mode === "running" && knownRunning[c.kind].has(p))
    return readyButton(ids.pause)
      ? { action: "Pause cycle", target: ids.pause }
      : {};
  const remote = ["on", "true"].includes(lower(a.attributes?.remote_start));
  if (!remote) return {};
  if (v.mode === "paused")
    return readyButton(ids.start)
      ? { action: "Resume cycle", target: ids.start }
      : {};
  // ThinQ exposes this selector only in the initial, remote-ready state.
  // Some devices describe that state as a generic phase rather than Idle.
  const selection = states[ids.course],
    options = selection?.attributes?.options;
  if (
    !knownRunning[c.kind].has(p) &&
    available(ids.course) &&
    Array.isArray(options) &&
    options.length &&
    options.includes(selection.state)
  ) {
    return {
      options,
      selected: selection.state,
      course: ids.course,
      ...(readyButton(ids.start)
        ? { action: "Start cycle", target: ids.start }
        : {}),
    };
  }
  if (v.mode === "idle" && readyButton(ids.start))
    return { action: "Start cycle", target: ids.start };
  return {};
}
const stageCatalog: Record<Kind, Stage[]> = {
  washer: [
    ["sensing", "Sensing", "mdi:scale"],
    ["washing", "Washing", "mdi:waves"],
    ["rinsing", "Rinsing", "mdi:water"],
    ["spinning", "Spinning", "mdi:fan"],
  ],
  dryer: [
    ["drying", "Drying", "mdi:hair-dryer"],
    ["cooling", "Cooling", "mdi:snowflake"],
  ],
  vacuum: [],
  dishwasher: [
    ["pre_dishwash", "Pre-Wash", "mdi:liquid-spot"],
    ["main_dishwash", "Cleaning", "mdi:waves"],
    ["rinse", "Rinsing", "mdi:water"],
    ["final_rinse", "Final Rinse", "mdi:silverware-clean"],
    ["drying", "Drying", "mdi:fan"],
  ],
};
const normalizePhase = (key: unknown) =>
  ({
    detecting: "sensing",
    "detecting load level": "sensing",
    "load sensing": "sensing",
    interim_rinse: "rinse",
    preparing: "sensing",
  })[lower(key)] || lower(key);
export function sheetTimeline(
  c: ApplianceConfig,
  v: { mode: Mode },
  phase?: string,
  observed = new Set<string>(),
  course = "",
) {
  if (!["running", "paused", "finished"].includes(v.mode)) return [];
  const key = v.mode === "finished" ? "done" : normalizePhase(phase);
  const nominal =
    c.kind === "dishwasher"
      ? lower(course) === "normal"
      : (c.kind === "washer"
          ? ["normal", "delicates", "speed wash"]
          : ["normal", "time dry", "bedding", "delicates"]
        ).includes(lower(course));
  let list = (stageCatalog[c.kind] || []).filter(
    ([k]) => k === key || observed.has(k) || (nominal && k !== "pre_dishwash"),
  );
  if (key !== "done" && !list.some(([k]) => k === key) && fine(key))
    list = [
      ...list.filter(([k]) => observed.has(k)),
      [key, phaseNames[key] || readable(phase), "mdi:progress-clock"],
    ];
  if (v.mode === "finished" && !observed.size && !course) list = [];
  list = [...list, ["done", "Done", "mdi:flag-checkered"]];
  const current = list.findIndex(([k]) => k === key);
  return list.map(([k, label, icon], i) => ({
    label,
    icon,
    active: i === current,
    done: i < current && (observed.has(k) || nominal),
  }));
}
const dialogButton = (id: string, label: string) => {
  const b = el("button", id, label);
  b.type = "button";
  b.dataset.focusKey = id;
  return b;
};
const modalIcon = (name: string, cls?: string) => {
  const icon = el("ha-icon", cls);
  icon.setAttribute("icon", name);
  icon.setAttribute("aria-hidden", "true");
  return icon;
};
let sheetCounter = 0;

// The card and drawer share the same read-only estimate and labels.
function cycleTimebar(
  view: ReturnType<typeof applianceState>,
  className: "cycle-countdown-bar" | "sheet-timebar",
  locale = "en-US",
) {
  if (view.progress === null) return null;
  const meter = el("div");
  meter.dataset.harborlinePattern = "countdown";
  const labels = el("div", "countdown-labels");
  const elapsed = view.runningDetails.find((fact) => fact.label === "Elapsed");
  if (elapsed)
    labels.append(
      el(
        "span",
        null,
        translate(locale, "appliance.elapsedValue", { value: elapsed.value }),
      ),
    );
  const remaining = el("span", "countdown-remaining");
  // On the cycle card the meter holds the single visible remaining-time
  // readout. The detail drawer keeps its established summary and meter labels.
  if (className === "cycle-countdown-bar") {
    remaining.append(
      el("strong", "countdown", view.eta),
      translate(locale, "appliance.leftSuffix"),
    );
  } else
    remaining.textContent = translate(locale, "appliance.remainingValue", {
      value: view.eta,
    });
  remaining.setAttribute("aria-hidden", "true"); // conveyed by the progress value
  labels.append(remaining);
  const bar = el("progress", className);
  bar.dataset.harborlinePattern = "progress";
  bar.max = 1000;
  bar.value = view.progress;
  bar.setAttribute(
    "aria-label",
    applianceCopy(locale, "Estimated cycle time remaining"),
  );
  bar.setAttribute(
    "aria-valuetext",
    translate(locale, "appliance.remainingValue", { value: view.eta }),
  );
  meter.append(labels, bar);
  return meter;
}

/** Only reported vacuum state and measurements; no guessed stages, ETA, or
 * cycle completion. An available sensor is never a proxy for vacuum status. */
export function vacuumPresentation(
  c: ApplianceConfig,
  h: ApplianceStates,
  units?: Record<string, string>,
  locale = "en-US",
) {
  const machine = h[c.entity];
  const raw = lower(machine?.state);
  const status =
    {
      cleaning: "Cleaning",
      docked: "Docked",
      charging: "Charging",
      paused: "Paused",
      returning: "Returning to dock",
      idle: "Idle",
      error: "Error",
      unknown: "Status unknown",
      unavailable: "Unavailable",
    }[raw] || "Status unknown";
  const validValue = (id?: string) => {
    const state = h[id];
    return fine(state?.state) ? state.state.trim() : "";
  };
  const measure = (id?: string) => {
    const state = h[id];
    const value = number(validValue(id));
    return Number.isFinite(value) && value >= 0
      ? { value, unit: state.attributes?.unit_of_measurement }
      : undefined;
  };
  const pct = (id?: string) => {
    const m = measure(id);
    return m?.unit === "%" && m.value <= 100 ? m.value : undefined;
  };
  const batteryReading = pct(c.battery_entity);
  const batteryAttr = machine?.attributes?.battery_level;
  const battery = c.battery_entity
    ? batteryReading
    : typeof batteryAttr === "number" &&
        Number.isFinite(batteryAttr) &&
        batteryAttr >= 0 &&
        batteryAttr <= 100 &&
        !["unknown", "unavailable", ""].includes(raw)
      ? batteryAttr
      : undefined;
  const duration = measure(c.cleaning_duration_entity);
  const durationMultipliers = { s: 1 / 60, min: 1, h: 60 };
  const durationMinutes =
    duration && Object.hasOwn(durationMultipliers, duration.unit ?? "")
      ? duration.value * durationMultipliers[duration.unit]
      : undefined;
  const area = measure(c.area_entity);
  let areaValue = area?.value;
  let areaUnit = area?.unit;
  const target =
    units?.area ??
    (units?.length === "mi" || units?.length === "ft"
      ? "ft²"
      : units?.length === "km" || units?.length === "m"
        ? "m²"
        : undefined);
  if (areaUnit === "m²" && target === "ft²") {
    areaValue *= 10.7639104167;
    areaUnit = "ft²";
  } else if (areaUnit === "ft²" && target === "m²") {
    areaValue /= 10.7639104167;
    areaUnit = "m²";
  }
  const metrics: { label: string; value: string }[] = [];
  const formatted = (n: number) =>
    formatNumber(locale, n, { maximumFractionDigits: 0 });
  // The integration may retain a previous job's counters when idle or docked.
  // Only call the figures cycle telemetry while actively cleaning/paused/returning.
  if (["cleaning", "paused", "returning"].includes(raw)) {
    if (durationMinutes !== undefined)
      metrics.push({
        label: "Cleaning time",
        value: translate(locale, "appliance.minutes", {
          minutes: formatted(durationMinutes),
        }),
      });
    if (areaValue !== undefined && ["m²", "ft²"].includes(areaUnit))
      metrics.push({
        label: "Area cleaned",
        value: formatted(areaValue) + " " + areaUnit,
      });
  }
  const map = validValue(c.map_entity);
  const mop = validValue(c.mop_entity);
  const caption = [
    map,
    mop === "on" ? applianceCopy(locale, "Mop attached") : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const suction =
    !["unknown", "unavailable", ""].includes(raw) &&
    fine(machine?.attributes?.fan_speed)
      ? readable(machine.attributes.fan_speed)
      : "";
  const station = validValue(c.station_entity);
  const stationStatus = station
    ? {
        emptying_dustbin: "Emptying dustbin",
        washing_mop: "Washing mop",
        drying_mop: "Drying mop",
      }[station] || readable(station)
    : "";
  const context = [
    ...(suction ? [{ label: "Suction", value: suction }] : []),
    ...(stationStatus
      ? [{ label: "Station", value: applianceCopy(locale, stationStatus) }]
      : []),
  ];
  const details = [...metrics, ...context];
  if (battery !== undefined)
    details.push({
      label: "Battery",
      value: formatNumber(locale, battery / 100, {
        style: "percent",
        maximumFractionDigits: 0,
      }),
    });
  if (map) details.push({ label: "Active map", value: map });
  if (["on", "off"].includes(mop))
    details.push({
      label: "Mop attachment",
      value: applianceCopy(locale, mop === "on" ? "Attached" : "Not attached"),
    });
  const water = measure(c.water_flow_entity);
  if (water)
    details.push({
      label: "Water flow",
      value: formatted(water.value) + (water.unit ? " " + water.unit : ""),
    });
  for (const key of [
    "main_brush_entity",
    "side_brush_entity",
    "filter_entity",
    "solution_entity",
    "dust_bag_entity",
    "round_mop_entity",
    "unit_care_entity",
  ] as const) {
    const value = pct(c[key]);
    if (value !== undefined)
      details.push({
        label: vacuumLabels[key],
        value: formatNumber(locale, value / 100, {
          style: "percent",
          maximumFractionDigits: 0,
        }),
      });
  }
  return {
    status: applianceCopy(locale, status),
    raw,
    battery,
    caption,
    metrics,
    context,
    details,
  };
}

class HarborlineApplianceCycleCard extends HTMLElement {
  declare root: HTMLElement;
  declare cssLink: HTMLLinkElement;
  declare config: ApplianceConfig;
  private authoredConfig?: ApplianceConfig;
  private vacuumTile?: ChildCardHost;
  private dockConfirm?: DockAction;
  private dockLockUntil = 0;
  declare _hass: ApplianceHass;
  declare ticker: ReturnType<typeof setInterval>;
  declare sheet: HTMLDialogElement | null;
  declare sheetTitleId: string;
  declare sheetSig: string | null;
  declare sheetToast: string;
  declare sheetBusy: boolean;
  declare sheetLockUntil: number;
  declare sheetLockMode: Mode;
  declare sig: string;
  declare latest: ReturnType<typeof applianceState>;
  declare runPhases: PhaseRecord | null;
  declare recordedEnd: number;
  private waterRequest?: Promise<void>;
  private finishRequest?: Promise<number>;
  private readonly washerWater = new Map<string, WaterLookup>();
  private readonly dishwasherHistory = new Map<string, FinishLookup>();

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    connect(this, this.shadowRoot);
    this.root = createCardShell({
      className: "cycle-card",
      headerDensity: "roomy",
    });
    this.cssLink = el("link");
    this.cssLink.rel = "stylesheet";
    this.cssLink.href = css.href;
    const detailsLink = el("link");
    detailsLink.rel = "stylesheet";
    detailsLink.href = detailsCss.href;
    this.shadowRoot.append(
      this.cssLink,
      sharedStylesheet(),
      detailsLink,
      this.root,
    );
  }
  static getConfigForm(config: Record<string, unknown> = {}) {
    const deviceFirst = typeof config.device === "string" && !!config.device;
    const selectedKind = config.kind;
    const dishwasher = selectedKind === "dishwasher";
    const vacuum = selectedKind === "vacuum";
    const kindKnown = ["washer", "dryer", "dishwasher", "vacuum"].includes(
      String(selectedKind),
    );
    const phaseFields = [
      entity("phase_entity", ["sensor"]),
      entity("program_entity", ["sensor", "select"]),
    ];
    const timingFields = [
      entity("start_entity", ["sensor", "input_datetime"]),
      entity("remaining_entity", ["sensor"]),
      entity("end_entity", ["sensor", "input_datetime"]),
      entity("elapsed_entity", ["sensor"]),
      entity("water_entity", ["sensor"]),
      entity("energy_entity", ["sensor"]),
    ];
    return form(
      [
        choice(
          "kind",
          [
            { value: "washer", label: "Washer" },
            { value: "dryer", label: "Dryer" },
            { value: "dishwasher", label: "Dishwasher" },
            { value: "vacuum", label: "Vacuum" },
          ],
          true,
        ),
        device("device", [
          {
            domain: vacuum
              ? "vacuum"
              : kindKnown
                ? "sensor"
                : ["sensor", "vacuum"],
            ...(dishwasher ? { integration: "miele" } : {}),
          },
        ]),
        entity(
          "entity",
          vacuum ? ["vacuum"] : kindKnown ? ["sensor"] : ["sensor", "vacuum"],
          !deviceFirst && kindKnown,
        ),
        ...(kindKnown
          ? [
              section(
                "display",
                "Display overrides",
                [text("title"), field("icon", { icon: {} })],
                true,
              ),
            ]
          : []),
        ...(vacuum
          ? [
              section(
                "vacuum_telemetry",
                "Optional cleaning telemetry",
                Object.entries(vacuumRoles)
                  .filter(([key]) =>
                    [
                      "battery_entity",
                      "cleaning_duration_entity",
                      "area_entity",
                      "map_entity",
                      "mop_entity",
                      "water_flow_entity",
                    ].includes(key),
                  )
                  .map(([key, role]) => entity(key, [...role.domains])),
                true,
              ),
              section(
                "vacuum_maintenance",
                "Optional dock and maintenance telemetry",
                Object.entries(vacuumRoles)
                  .filter(
                    ([key]) =>
                      ![
                        "entity",
                        "battery_entity",
                        "cleaning_duration_entity",
                        "area_entity",
                        "map_entity",
                        "mop_entity",
                        "water_flow_entity",
                      ].includes(key),
                  )
                  .map(([key, role]) => entity(key, [...role.domains])),
                true,
              ),
              section("vacuum_controls", "Optional vacuum controls", [
                flag("cleaning"),
                entity("empty_dustbin", ["button"]),
                entity("wash_mop", ["button"]),
                entity("dry_mop", ["button"]),
              ]),
            ]
          : kindKnown
            ? [
                section(
                  "cycle_mapping",
                  "Optional cycle overrides",
                  [
                    ...phaseFields,
                    ...(!dishwasher
                      ? [
                          entity("completed_entity", [
                            "binary_sensor",
                            "sensor",
                          ]),
                        ]
                      : []),
                    ...(dishwasher ? timingFields : []),
                    field("time_zone", { timezone: {} }),
                  ],
                  true,
                ),
              ]
            : []),
        ...(dishwasher
          ? [
              section("supplies", "Dishwasher supplies", [
                entity("rinse_aid", ["sensor"]),
                entity("powerdisk", ["sensor"]),
              ]),
            ]
          : []),
        ...(kindKnown && !vacuum && !dishwasher
          ? [
              section("controls", "Optional remote controls", [
                entity("course", ["select"]),
                entity("start", ["button"]),
                entity("pause", ["button"]),
              ]),
            ]
          : []),
      ],
      {
        kind: "Appliance type",
        device: "Appliance device (or choose a status entity)",
        title: "Title override",
        icon: "Icon override",
        phase_entity: "Cycle phase",
        program_entity: "Program or course",
        completed_entity: "Cycle completed",
        start_entity: "Start timestamp",
        end_entity: "Estimated finish timestamp",
        remaining_entity: "Remaining duration",
        elapsed_entity: "Elapsed duration",
        water_entity: "Water used",
        energy_entity: "Energy used",
        time_zone: "Time zone override",
        ...(vacuum ? vacuumLabels : {}),
        entity: vacuum
          ? deviceFirst
            ? "Vacuum entity override (optional)"
            : "Vacuum entity (or choose a device)"
          : deviceFirst
            ? "Status entity override (optional)"
            : "Status entity (or choose a device)",
        cleaning: "Enable native cleaning controls",
        course: "Cycle selector",
        start: "Start or resume button",
        pause: "Pause button",
        powerdisk: "PowerDisk",
      },
      {
        device: dishwasher
          ? "Choose a Miele dishwasher for automatic discovery. For another integration, use explicit compatible sensor mappings."
          : "Choose one compatible device for automatic discovery; only unique, compatible readings are used. Explicit mappings take priority.",
        entity: deviceFirst
          ? "Only set an override when the device assignment is missing or unsuitable."
          : vacuum
            ? "Choose the vacuum entity if you are not using a device."
            : dishwasher
              ? "Choose a status sensor. Explicit phase and timing mappings may be necessary for a non-Miele integration."
              : "Choose the appliance cycle aggregate sensor if you are not using a device. Additional mappings are optional.",
        title: "Leave blank for the appliance kind name.",
        icon: "Leave blank for the standard appliance icon.",
        time_zone: "Leave blank to use the viewer’s local time zone.",
        phase_entity: "Optional reported phase, not an estimated stage.",
        program_entity: "Optional reported program or course.",
        completed_entity: "Optional completion sensor for the Done state.",
        water_entity:
          "Optional cycle water consumption in the sensor’s configured unit.",
        energy_entity:
          "Optional cycle energy consumption in the sensor’s configured unit.",
        course:
          "Explicit optional remote selection; use only a compatible select entity.",
        start:
          "Optional explicit remote command. Existing availability, capability and confirmation checks still apply. With a device selected, all command bindings must belong to it.",
        pause: "Optional explicit remote command. No button is inferred.",
        cleaning:
          "Opt in to native supported vacuum controls. A verified device is required.",
        empty_dustbin:
          "Explicit same-device station button; docked and idle only, with confirmation.",
        wash_mop:
          "Explicit same-device station button; docked and idle only, with confirmation.",
        dry_mop:
          "Explicit same-device station button; docked and idle only, with confirmation.",
        ...(vacuum
          ? {
              battery_entity:
                "Battery sensor in percent; no cycle progress inferred.",
              cleaning_duration_entity:
                "Current cleaning duration measurement, not lifetime total or estimate.",
              area_entity:
                "Current cleaned area, not total lifetime area. Uses Home Assistant’s unit system when available.",
              station_entity: "Optional docking station status sensor.",
              map_entity:
                "Optional active-map selection, read-only; not a current room.",
              mop_entity:
                "Optional binary attachment state; not a cleaning mode.",
              water_flow_entity: "Optional reported water setting, read-only.",
              ...Object.fromEntries(
                Object.keys(vacuumRoles)
                  .filter(
                    (key) =>
                      key.endsWith("_entity") &&
                      ![
                        "battery_entity",
                        "cleaning_duration_entity",
                        "area_entity",
                        "station_entity",
                        "map_entity",
                        "mop_entity",
                        "water_flow_entity",
                      ].includes(key),
                  )
                  .map((key) => [
                    key,
                    "Optional percentage reading for the named consumable or maintenance item, read-only.",
                  ]),
              ),
            }
          : {}),
      },
    );
  }
  static getDeviceEditorOptions() {
    return { commit: applianceEditorCommit, describe: describeApplianceConfig };
  }
  static getConfigElement() {
    return normalizedEditor(
      (config) => this.getConfigForm(config),
      [],
      this.getDeviceEditorOptions(),
    );
  }
  setConfig(c: ApplianceConfig) {
    if (
      (!c.entity && !c.device) ||
      !["washer", "dryer", "dishwasher", "vacuum"].includes(c.kind)
    )
      throw Error("Choose an appliance kind and a device or status entity.");
    this.authoredConfig = structuredClone(c);
    this.refreshBindings();
    this.paint();
  }
  private refreshBindings() {
    if (!this.authoredConfig) return;
    const c = applianceDisplayConfig(
      resolveApplianceConfig(
        this.authoredConfig,
        this._hass as unknown as HomeAssistant,
      ),
    );
    if (!this.authoredConfig.title)
      c.title = applianceCopy(this.locale, applianceNames[c.kind]);
    if (JSON.stringify(c) === JSON.stringify(this.config)) return;
    if (this.config) {
      if (
        c.kind !== this.config.kind ||
        c.device !== this.config.device ||
        (c.entity && this.config.entity && c.entity !== this.config.entity)
      )
        this.sheet?.close();
      this.washerWater.clear();
      this.dishwasherHistory.clear();
      this.waterRequest = undefined;
      this.finishRequest = undefined;
      this.recordedEnd = NaN;
      this.runPhases = null;
      this.sheetToast = "";
      this.sheetLockUntil = 0;
    }
    this.sig = "";
    this.config = c;
  }
  private get locale() {
    return resolveLocale(this._hass);
  }
  private copy(copy: string) {
    return applianceCopy(this.locale, copy);
  }
  private phaseCopy(copy: string) {
    if (this.config?.kind === "dishwasher") {
      if (copy === "Pre-Wash")
        return translate(this.locale, "appliance.preDishwash");
      if (copy === "Rinsing")
        return translate(this.locale, "appliance.dishwasherRinsing");
    }
    return this.copy(copy);
  }
  private factValue(label: string, value: string) {
    // These status/settings values were supplied by Harborline, not a user
    // or integration. Leave unknown and all other arbitrary data as authored.
    return ["Est. start", "TurboWash", "Pre-wash", "Steam"].includes(label)
      ? this.copy(value)
      : value;
  }
  set hass(h: ApplianceHass) {
    this._hass = h;
    this.refreshBindings();
    this.paint();
  }
  connectedCallback() {
    attachHarborlineCardType(this.shadowRoot);
    this.ticker = setInterval(() => {
      if (!document.hidden) this.paint();
    }, 15000);
    this.paint();
  }
  disconnectedCallback() {
    clearInterval(this.ticker);
    this.sheet?.close();
  }
  getCardSize() {
    return 4;
  }
  getGridOptions() {
    return { columns: 12, rows: "auto" };
  }
  openDetails() {
    if (!this.config?.entity || !this._hass) return;
    if (this.sheet?.open) return;
    const dlg = el("dialog", "harborline-appliance-sheet");
    const titleId = "harborline-appliance-heading-" + ++sheetCounter;
    dlg.setAttribute("aria-labelledby", titleId);
    const controller = new DrawerController(dlg, {
      backdrop: "surface",
      onClose: () => {
        dlg.remove();
        if (this.sheet !== dlg) return;
        this.sheet = null;
        this.sheetSig = null;
        this.sheetToast = "";
        this.vacuumTile?.clear();
        this.vacuumTile = undefined;
        this.dockConfirm = undefined;
        return this.root.querySelector("button");
      },
    });
    this.shadowRoot.append(dlg);
    if (!getComputedStyle(dlg).getPropertyValue("--sheet-surface").trim()) {
      dlg.remove();
      this.openHistory();
      return;
    }
    this.sheet = dlg;
    this.sheetTitleId = titleId;
    this.sheetSig = null;
    if (this.config.kind === "vacuum") this.updateVacuumSheet();
    else this.updateSheet(this.latest);
    void controller.open({
      focus: dlg.querySelector<HTMLElement>(".close-sheet"),
      waitForStyles: false,
    });
  }
  openHistory() {
    const id = this.config.entity;
    this.sheet?.close();
    if (!id) return;
    this.dispatchEvent(
      new CustomEvent("hass-more-info", {
        bubbles: true,
        composed: true,
        detail: { entityId: id },
      }),
    );
  }
  phaseInfo(v: { mode: Mode }) {
    const c = this.config,
      h = this._hass.states,
      unit = h[c.entity],
      a = unit?.attributes || {};
    const phase = h[c.phase_entity]?.state ?? a.run_state;
    const program = h[c.program_entity]?.state ?? a.current_course;
    const run =
      c.kind === "dishwasher" ? h[c.start_entity]?.state : a.start_time;
    if (v.mode === "delayed") this.runPhases = null;
    if (["running", "paused"].includes(v.mode)) {
      if (!this.runPhases || this.runPhases.run !== run) {
        this.runPhases = { run, seen: new Set(), course: program, last: "" };
      }
      if (fine(program)) this.runPhases.course = program;
      if (v.mode === "running" && fine(phase)) {
        this.runPhases.last = phase;
        this.runPhases.seen.add(normalizePhase(phase));
        const previous = normalizePhase(a.pre_state);
        if (stageCatalog[c.kind].some(([k]) => k === previous))
          this.runPhases.seen.add(previous);
      }
    }
    // When opened on a running Miele load, recover only that run's actual phases.
    const t = timestamp(run);
    if (
      this.sheet &&
      c.kind === "dishwasher" &&
      v.mode === "running" &&
      this.runPhases &&
      this.runPhases.run === run &&
      !!c.phase_entity &&
      !this.runPhases.queried &&
      t < Date.now() &&
      t > Date.now() - 86400000 &&
      typeof this._hass.callApi === "function"
    ) {
      const record = this.runPhases;
      record.queried = true;
      const path = recorderHistoryPath(t, [c.phase_entity], {
        minimalResponse: "1",
        noAttributes: "1",
        includeStartTimeState: "0",
      });
      Promise.resolve()
        .then(() => this._hass.callApi("GET", path))
        .then((rows) => {
          if (this.runPhases !== record) return;
          for (const row of recorderHistoryGroups(rows)[0] ?? []) {
            if (timestamp(row.last_changed || row.last_updated) >= t)
              record.seen.add(normalizePhase(row.state));
          }
          this.updateSheet(this.latest);
        })
        .catch(() => {});
    }
    const record = this.runPhases;
    return {
      phase: v.mode === "paused" ? record?.last || a.pre_state : phase,
      course: fine(program) ? program : record?.course,
      seen: record?.seen,
    };
  }
  async sendSheetAction(action: "course" | SheetAction, value?: string) {
    if (this.sheetBusy || !this.sheet?.open) return;
    const h = this._hass,
      c = this.authoredConfig
        ? resolveApplianceConfig(
            this.authoredConfig,
            h as unknown as HomeAssistant,
          )
        : this.config;
    const current = applianceState(
      c,
      h.states,
      Date.now(),
      "",
      this.recordedEnd,
    );
    if (Date.now() < this.sheetLockUntil && current.mode === this.sheetLockMode)
      return;
    const allowed = sheetControls(c, current, h.states);
    if (
      action === "course"
        ? !allowed.course || !allowed.options?.includes(value)
        : !allowed.target || allowed.action !== action
    )
      return;
    this.sheetBusy = true;
    this.sheetToast = "Sending request…";
    this.updateSheet(this.latest);
    const target = action === "course" ? allowed.course : allowed.target;
    const commandConfig = this.config;
    try {
      if (action === "course")
        await h.callService(
          "select",
          "select_option",
          { option: value },
          { entity_id: target },
        );
      else await h.callService("button", "press", {}, { entity_id: target });
      if (commandConfig !== this.config) {
        this.sheetBusy = false;
        this.updateSheet(this.latest);
        return;
      }
      this.sheetToast =
        action === "course"
          ? "Cycle selection sent."
          : "Request sent. Waiting for the appliance to update.";
    } catch {
      if (commandConfig !== this.config) {
        this.sheetBusy = false;
        this.updateSheet(this.latest);
        return;
      }
      this.sheetToast =
        "Couldn’t send the request. Check the appliance and try again.";
    }
    this.sheetBusy = false;
    if (action !== "course" && this.sheetToast.startsWith("Request sent")) {
      this.sheetLockUntil = Date.now() + 10000;
      this.sheetLockMode = current.mode;
    }
    this.updateSheet(this.latest);
    setTimeout(() => this.updateSheet(this.latest), 10025);
  }
  updateSheet(v: ReturnType<typeof applianceState>) {
    if (!this.sheet || !v || !this._hass) return;
    const c = this.config,
      h = this._hass.states,
      dlg = this.sheet;
    const controls = sheetControls(c, v, h);
    if (controls.course && v.mode === "running")
      v = {
        ...v,
        mode: "idle",
        status: "Idle",
        eta: "",
        progress: null,
        runningDetails: [],
      };
    const context = this.phaseInfo(v);
    const steps = sheetTimeline(
      c,
      v,
      context.phase,
      context.seen,
      context.course,
    );
    const lock =
      this.sheetBusy ||
      (Date.now() < this.sheetLockUntil && v.mode === this.sheetLockMode);
    const extras = v.runningDetails.filter(
      (fact) => v.progress === null || fact.label !== "Elapsed",
    );
    if (v.finishedAt)
      extras.push({ label: "Last cycle finished", value: v.finishedAt });
    if (c.kind === "dishwasher") {
      for (const [id, label] of [
        [c.supplies?.rinse_aid, "Rinse aid"],
        [c.supplies?.powerdisk, "PowerDisk"],
      ]) {
        if (typeof id !== "string" || !/^sensor\.[a-z0-9_]+$/.test(id))
          continue;
        const s = h[id],
          n = number(s?.state);
        if (
          s?.attributes?.unit_of_measurement === "%" &&
          Number.isFinite(n) &&
          n >= 0 &&
          n <= 100
        )
          extras.push({
            label,
            value: formatNumber(this.locale, n / 100, {
              style: "percent",
              maximumFractionDigits: 1,
            }),
          });
      }
    }
    if (
      c.kind === "washer" &&
      v.mode === "running" &&
      h[c.entity]?.attributes?.turbo_wash === "on"
    )
      extras.push({ label: "TurboWash", value: "On" });
    const dark = this._hass.themes?.darkMode;
    if (typeof dark === "boolean")
      dlg.dataset.palette = dark ? "dark" : "light";
    dlg.dataset.kind = c.kind;
    const sig = JSON.stringify([
      v,
      steps,
      controls,
      lock,
      extras,
      this.sheetToast,
      this.locale,
      c.title,
    ]);
    if (sig === this.sheetSig) return;
    const focusedElement = this.shadowRoot.activeElement;
    const focused =
      focusedElement && dlg.contains(focusedElement)
        ? (focusedElement as HTMLElement).dataset.focusKey
        : null;
    // Don't close a native cycle menu during a state refresh.
    if (
      focused === "cycle-picker" &&
      window.CSS?.supports("selector(:open)") &&
      dlg.querySelector("select")?.matches(":open") &&
      controls.course &&
      !lock
    )
      return;
    this.sheetSig = sig;
    const content = el("div", "sheet-layout");
    content.dataset.harborlineDrawerBody = "";
    const header = el("header", "sheet-head"),
      title = el("h2", null, c.title);
    title.id = this.sheetTitleId;
    const caption = el("p", null, this.copy("Cycle details")),
      device = modalIcon(c.icon, "sheet-device");
    const close = dialogButton("close-sheet", "×");
    close.setAttribute("aria-label", this.copy("Close appliance details"));
    close.onclick = () => dlg.close();
    makeDrawerHeader(header, device, title, caption, close);
    const summary = el("section", "sheet-summary");
    const active = steps.findIndex((s) => s.active),
      count = steps.length - 1;
    const numbered =
      (c.kind === "washer" ? count === 4 : c.kind === "dryer" && count === 2) &&
      active >= 0 &&
      active < count &&
      v.mode === "running";
    const phase = v.mode === "running" ? v.phase : this.copy(v.status);
    if (!["off", "idle", "unavailable"].includes(v.mode))
      summary.append(
        el(
          "div",
          "sheet-status",
          this.phaseCopy(phase) +
            (numbered && phase !== "Finishing"
              ? ` ${active + 1}/${count}`
              : ""),
        ),
      );
    const main = v.eta
      ? translate(this.locale, "appliance.leftValue", { value: v.eta })
      : v.mode === "delayed"
        ? v.course || this.copy("Scheduled")
        : v.mode === "paused"
          ? context.course && fine(context.course)
            ? readable(context.course)
            : this.copy("Cycle paused")
          : v.mode === "finished"
            ? this.copy("Cycle complete")
            : v.mode === "running"
              ? this.copy("Time not available")
              : controls.course || controls.target
                ? this.copy("Ready")
                : this.copy(v.status);
    summary.append(el("div", "sheet-countdown", main));
    if (v.mode === "delayed")
      summary.append(
        el(
          "div",
          "sheet-caption",
          this.copy("Waiting for the scheduled start"),
        ),
      );
    else if (v.course && !["paused", "finished"].includes(v.mode))
      summary.append(el("div", "sheet-caption", v.course));
    const meter = cycleTimebar(v, "sheet-timebar", this.locale);
    if (meter) summary.append(meter);
    content.append(summary);
    if (steps.length) {
      const timeline = el("section", "sheet-section");
      timeline.append(el("h3", null, this.copy("Cycle progress")));
      const list = el("ol", "sheet-timeline");
      list.setAttribute("aria-label", this.copy("Cycle stages"));
      for (const step of steps) {
        const li = el(
          "li",
          step.active ? "is-current" : step.done ? "is-done" : "",
        );
        if (step.active) li.setAttribute("aria-current", "step");
        if (step.done)
          li.setAttribute(
            "aria-label",
            translate(this.locale, "appliance.phaseComplete", {
              phase: this.phaseCopy(step.label),
            }),
          );
        const badge = el("span", "step-icon");
        badge.append(modalIcon(step.done ? "mdi:check" : step.icon));
        li.append(badge, el("span", "step-label", this.phaseCopy(step.label)));
        list.append(li);
      }
      timeline.append(list);
      content.append(timeline);
    }
    const control = el("section", "sheet-section");
    control.append(el("h3", null, this.copy("Controls")));
    const row = el("div", "sheet-controls");
    if (controls.course) {
      const label = el("label", "sheet-picker");
      label.append(el("span", null, this.copy("Cycle")));
      const select = el("select");
      select.setAttribute("aria-label", this.copy("Cycle"));
      select.dataset.focusKey = "cycle-picker";
      select.disabled = !!lock;
      for (const o of controls.options) {
        const item = el("option", null, o);
        item.value = o;
        select.append(item);
      }
      select.value = controls.selected;
      select.onchange = (e) =>
        this.sendSheetAction("course", (e.target as HTMLSelectElement).value);
      label.append(select);
      row.append(label);
    }
    if (controls.target) {
      const button = dialogButton("sheet-action", this.copy(controls.action));
      button.disabled = !!lock;
      button.onclick = () => this.sendSheetAction(controls.action);
      row.append(button);
    }
    if (!row.childElementCount)
      row.append(
        el(
          "p",
          "sheet-unavailable",
          c.kind === "dishwasher"
            ? this.copy("Read-only in Home Assistant")
            : v.mode === "delayed"
              ? this.copy("Controls locked during delayed start")
              : v.mode === "off"
                ? this.copy("Turn on the appliance to use remote controls")
                : this.copy("No remote controls available in this state"),
        ),
      );
    control.append(row);
    if (this.sheetToast) {
      const msg = el("p", "sheet-note", this.copy(this.sheetToast));
      msg.setAttribute("role", "status");
      control.append(msg);
    }
    // Real controls belong immediately after the cycle summary, above the
    // timeline. Read-only and locked-state notices remain with progress.
    if (controls.course || controls.target)
      content.insertBefore(control, summary.nextSibling);
    else content.append(control);
    if (extras.length) {
      const details = el("section", "sheet-section");
      details.append(el("h3", null, this.copy("Cycle details")));
      const facts = el("dl", "sheet-facts");
      facts.dataset.harborlinePattern = "metric-list";
      for (const { label, value } of extras) {
        const fact = el("div", label === "Last cycle finished" ? "wide" : "");
        fact.append(
          el("dt", null, this.copy(label)),
          el("dd", null, this.factValue(label, value)),
        );
        facts.append(fact);
      }
      details.append(facts);
      content.append(details);
    }
    const history = dialogButton(
      "sheet-history",
      this.copy("View device history"),
    );
    history.append(el("span", null, "›"));
    history.onclick = () => this.openHistory();
    content.append(history);
    preserveDrawerPosition(dlg, () => {
      dlg.replaceChildren(header, content);
      layoutDrawerBody(dlg);
    });
    if (focused)
      dlg
        .querySelector<HTMLElement>(`[data-focus-key="${focused}"]`)
        ?.focus({ preventScroll: true });
  }
  private vacuumFacts(
    items: { label: string; value: string }[],
    className: string,
  ) {
    const facts = el("dl", className);
    facts.dataset.harborlinePattern = "metric-list";
    for (const { label, value } of items) {
      const cell = el("div");
      cell.append(
        el("dt", null, this.copy(label)),
        el("dd", null, this.factValue(label, value)),
      );
      facts.append(cell);
    }
    return facts;
  }
  private paintVacuum() {
    const c = this.config;
    const v = vacuumPresentation(
      c,
      this._hass.states,
      this._hass.config?.unit_system,
      this.locale,
    );
    if (this.sheet) this.updateVacuumSheet();
    const sig = JSON.stringify([c.title, c.icon, c.entity, v, this.locale]);
    if (this.sig === sig) return;
    this.sig = sig;
    this.root.setAttribute("aria-label", c.title);
    this.root.dataset.kind = c.kind;
    this.root.dataset.mode =
      v.raw === "cleaning" ? "running" : v.raw || "unavailable";
    const head = makeCardHeader({
      title: c.title,
      icon: c.icon,
      detailsLabel: translate(this.locale, "appliance.openDetails", {
        title: c.title,
      }),
      onDetails: c.entity ? () => this.openDetails() : undefined,
    });
    const body = el("div", "body vacuum-body");
    const left = el("div", "status");
    left.append(el("div", "phase", v.status));
    if (v.caption) left.append(el("p", "harborline-card-caption", v.caption));
    body.append(left);
    if (v.battery !== undefined) {
      const gauge = el("div", "vacuum-battery");
      gauge.append(
        el(
          "div",
          null,
          translate(this.locale, "appliance.batteryValue", {
            value: formatNumber(this.locale, v.battery / 100, {
              style: "percent",
              maximumFractionDigits: 0,
            }),
          }),
        ),
      );
      const meter = el("progress");
      meter.max = 100;
      meter.value = v.battery;
      meter.setAttribute("aria-label", this.copy("Battery level"));
      gauge.append(meter);
      body.append(gauge);
    }
    const foot = el("div", "foot vacuum-foot");
    if (v.metrics.length)
      foot.append(this.vacuumFacts(v.metrics, "vacuum-metrics"));
    if (v.context.length)
      foot.append(this.vacuumFacts(v.context, "cycle-facts vacuum-context"));
    const focus = this.shadowRoot.activeElement?.classList.contains(
      "card-surface__trigger",
    );
    const open = head?.querySelector("button");
    mountCardShell(this.root, {
      header: head,
      content: foot.childElementCount ? [body, foot] : [body],
      activation: open ? "card" : "button",
    });
    if (focus) open?.focus({ preventScroll: true });
  }
  private async confirmDockAction(action: DockAction) {
    if (
      !this.sheet?.open ||
      this.sheetBusy ||
      Date.now() < this.dockLockUntil ||
      this.dockConfirm?.entity !== action.entity
    )
      return;
    this.sheetBusy = true;
    this.updateVacuumSheet();
    const dlg = this.sheet;
    const sent = await pressVacuumDock(
      () => {
        if (
          this.sheet !== dlg ||
          !dlg.open ||
          this.dockConfirm?.entity !== action.entity ||
          !this._hass ||
          !this.authoredConfig
        )
          return;
        const hass = this._hass as unknown as HomeAssistant;
        return {
          config: resolveApplianceConfig(this.authoredConfig, hass),
          hass,
        };
      },
      action,
      true,
    );
    this.sheetBusy = false;
    if (sent) {
      this.dockLockUntil = Date.now() + 10000;
      setTimeout(() => this.updateVacuumSheet(), 10025);
    }
    this.dockConfirm = undefined;
    this.sheetToast = sent
      ? "Request sent. Waiting for the station to update."
      : "Station state could not be confirmed or request failed.";
    this.updateVacuumSheet();
  }
  private updateVacuumSheet() {
    if (!this.sheet || !this._hass || this.config.kind !== "vacuum") return;
    const c = this.config,
      dlg = this.sheet;
    const v = vacuumPresentation(
      c,
      this._hass.states,
      this._hass.config?.unit_system,
      this.locale,
    );
    const dark = this._hass.themes?.darkMode;
    if (typeof dark === "boolean")
      dlg.dataset.palette = dark ? "dark" : "light";
    dlg.dataset.kind = c.kind;
    const hass = this._hass as unknown as HomeAssistant;
    const controls = vacuumControls(c, hass);
    if (
      this.dockConfirm &&
      !controls.dock.some((a) => a.entity === this.dockConfirm?.entity)
    )
      this.dockConfirm = undefined;
    if (this.vacuumTile) this.vacuumTile.hass = hass;
    const sig = JSON.stringify([
      v,
      controls,
      this.dockConfirm,
      this.sheetBusy,
      Date.now() < this.dockLockUntil,
      this.sheetToast,
      this.locale,
      c.title,
    ]);
    if (this.sheetSig === sig) return;
    this.vacuumTile?.clear();
    this.vacuumTile = undefined;
    this.sheetSig = sig;
    const content = el("div", "sheet-layout");
    content.dataset.harborlineDrawerBody = "";
    const header = el("header", "sheet-head");
    const title = el("h2", null, c.title);
    title.id = this.sheetTitleId;
    const close = dialogButton("close-sheet", "×");
    close.setAttribute("aria-label", this.copy("Close appliance details"));
    close.onclick = () => dlg.close();
    makeDrawerHeader(
      header,
      modalIcon(c.icon, "sheet-device"),
      title,
      el("p", null, this.copy("Device details")),
      close,
    );
    const summary = el("section", "sheet-summary");
    summary.append(el("div", "sheet-countdown", v.status));
    content.append(summary);
    if (controls.features.length) {
      const group = el("section", "sheet-section");
      const tile = el("div");
      group.append(el("h3", null, this.copy("Cleaning controls")), tile);
      content.append(group);
      this.vacuumTile = new ChildCardHost(tile, ["tile"]);
      this.vacuumTile.hass = hass;
      void this.vacuumTile
        .setConfig({
          type: "tile",
          entity: c.entity,
          name: c.title,
          features: controls.features,
          tap_action: { action: "none" },
          icon_tap_action: { action: "none" },
        })
        .then((result) => {
          if (result === "unavailable" && tile.isConnected)
            tile.append(
              el(
                "p",
                "sheet-note",
                this.copy("Open in Home Assistant to access native controls."),
              ),
            );
        });
    }
    if (controls.dock.length) {
      const group = el("section", "sheet-section");
      const row = el("div", "sheet-controls");
      group.append(el("h3", null, this.copy("Dock maintenance")), row);
      for (const action of controls.dock) {
        const button = dialogButton(
          "sheet-action",
          this.dockConfirm?.entity === action.entity
            ? translate(
                this.locale,
                {
                  empty_dustbin: "appliance.confirmEmpty",
                  wash_mop: "appliance.confirmWash",
                  dry_mop: "appliance.confirmDry",
                }[action.key] as TranslationKey,
              )
            : this.copy(action.label),
        );
        button.dataset.focusKey = action.key;
        button.disabled = !!this.sheetBusy || Date.now() < this.dockLockUntil;
        button.onclick = () => {
          if (this.dockConfirm?.entity !== action.entity) {
            this.dockConfirm = action;
            this.updateVacuumSheet();
            return;
          }
          void this.confirmDockAction(action);
        };
        row.append(button);
      }
      if (this.dockConfirm) {
        const cancel = dialogButton("sheet-history", this.copy("Cancel"));
        cancel.onclick = () => {
          this.dockConfirm = undefined;
          this.updateVacuumSheet();
        };
        group.append(cancel);
      }
      content.append(group);
    } else this.dockConfirm = undefined;
    if (this.sheetToast) {
      const message = el("p", "sheet-note", this.copy(this.sheetToast));
      message.setAttribute("role", "status");
      content.append(message);
    }
    if (v.details.length) {
      const section = el("section", "sheet-section");
      section.append(
        el("h3", null, this.copy("Reported readings")),
        this.vacuumFacts(v.details, "sheet-facts"),
      );
      content.append(section);
    }
    // Native more-info remains available independently of the opt-in controls.
    const history = dialogButton(
      "sheet-history",
      this.copy("View in Home Assistant"),
    );
    history.append(el("span", null, "›"));
    history.onclick = () => this.openHistory();
    content.append(history);
    const focused = this.shadowRoot.activeElement;
    const restore =
      focused instanceof HTMLElement && focused.dataset.focusKey
        ? '[data-focus-key="' + focused.dataset.focusKey + '"]'
        : focused === dlg.querySelector(".close-sheet")
          ? ".close-sheet"
          : focused === dlg.querySelector(".sheet-history")
            ? ".sheet-history"
            : "";
    preserveDrawerPosition(dlg, () => {
      dlg.replaceChildren(header, content);
      layoutDrawerBody(dlg);
    });
    if (restore)
      dlg.querySelector<HTMLElement>(restore)?.focus({ preventScroll: true });
  }

  paint() {
    if (!this.config || !this._hass) return;
    if (!this.isConnected && matchMedia("(max-width:700px)").matches) return;
    const gate = mobileLayoutReady;
    if (gate && !gate(this.shadowRoot, () => this.paint())) return;
    const c = this.config;
    if (c.kind === "vacuum") return this.paintVacuum();
    const water =
      c.kind === "washer"
        ? recoverWasherWater(this._hass, c.entity, this.washerWater)
        : null;
    if (water?.work && this.waterRequest !== water.work) {
      this.waterRequest = water.work;
      water.work.then(() => {
        if (this.waterRequest === water.work) this.paint();
      });
    }
    if (c.kind === "dishwasher") {
      const work = findDishwasherFinish(
        this._hass,
        c.entity,
        this.dishwasherHistory,
      );
      if (work && this.finishRequest !== work) {
        this.finishRequest = work;
        work.then((t) => {
          if (this.finishRequest === work) {
            if (Number.isFinite(t)) this.recordedEnd = t;
            this.paint();
          }
        });
      }
      const state = this._hass.states[c.entity];
      if (state?.state === "program_ended")
        this.recordedEnd = timestamp(state.last_changed);
    }
    const v = applianceState(
      { ...c, time_zone: c.time_zone || this._hass.config?.time_zone },
      this._hass.states,
      Date.now(),
      water?.value,
      this.recordedEnd,
      this._hass,
    );
    this.latest = v;
    if (this.sheet) this.updateSheet(v);
    else this.phaseInfo(v);
    const sig = JSON.stringify([v, this.locale, c.title, c.icon]);
    if (this.sig === sig) return;
    this.sig = sig;
    this.root.setAttribute("aria-label", c.title);
    this.root.dataset.kind = c.kind;
    this.root.dataset.mode = v.mode;
    const head = makeCardHeader({
      title: c.title,
      icon: c.icon,
      detailsLabel: translate(this.locale, "appliance.openDetails", {
        title: c.title,
      }),
      onDetails: c.entity ? () => this.openDetails() : undefined,
    });
    const open = head?.querySelector("button");
    const body = el("div", "body");
    const left = el("div", "status");
    const quiet = ["off", "idle", "finished"].includes(v.mode);
    if (!quiet)
      left.append(el("div", "eyebrow", v.course || this.copy("Status")));
    left.append(el("div", "phase", this.phaseCopy(v.phase)));
    if (quiet) {
      left.dataset.harborlineCardReadout = "";
      if (v.finishedAt)
        left.append(
          el(
            "p",
            "harborline-card-caption",
            translate(this.locale, "appliance.finishedAt", {
              value: v.finishedAt,
            }),
          ),
        );
    }
    if (v.next)
      left.append(
        el(
          "div",
          "next-stage",
          translate(this.locale, "appliance.next", {
            value: this.copy(v.next),
          }),
        ),
      );
    body.append(left);
    if (v.eta) {
      const time = el("div", "time");
      // Without a usable total, retain the estimate in the status row.
      // Otherwise the progress label presents the same estimate once.
      if (v.progress === null) time.append(el("div", "countdown", v.eta));
      time.append(
        el(
          "div",
          "finish",
          translate(this.locale, "appliance.estimated", { value: v.finish }),
        ),
      );
      body.append(time);
    }
    const foot = el("div", "foot");
    const meter = cycleTimebar(v, "cycle-countdown-bar", this.locale);
    if (meter) foot.append(meter);
    const facts = el("dl", "cycle-facts");
    facts.dataset.harborlinePattern = "metric-list";
    const delayedSettings =
      v.mode === "delayed"
        ? el("dl", "cycle-facts cycle-facts-settings")
        : null;
    if (delayedSettings) {
      facts.setAttribute("aria-label", this.copy("Estimated schedule"));
      delayedSettings.dataset.harborlinePattern = "metric-list";
      delayedSettings.setAttribute("aria-label", this.copy("Cycle settings"));
    }
    for (const { label, value } of v.runningDetails) {
      if (meter && label === "Elapsed") continue;
      const pair = el("div", "cycle-fact");
      pair.append(
        el("dt", null, this.copy(label)),
        el("dd", null, this.factValue(label, value)),
      );
      // Scheduled times and cycle settings use distinct rows. Keep a single
      // shared metric list for every other cycle mode.
      const destination =
        delayedSettings && label !== "Est. start" && label !== "Est. finish"
          ? delayedSettings
          : facts;
      destination.append(pair);
    }
    if (facts.childElementCount) foot.append(facts);
    if (delayedSettings?.childElementCount) foot.append(delayedSettings);
    if (v.flow) {
      const track = el("ol", "track");
      track.setAttribute("aria-label", this.copy("Cycle stages"));
      v.flow.names.forEach((s, i) => {
        const step = el(
          "li",
          i < v.flow.index ? "complete" : i === v.flow.index ? "active" : "",
          this.copy(s),
        );
        if (i === v.flow.index) step.setAttribute("aria-current", "step");
        if (i < v.flow.index)
          step.setAttribute(
            "aria-label",
            translate(this.locale, "appliance.phaseComplete", {
              phase: this.copy(s),
            }),
          );
        track.append(step);
      });
      foot.append(track);
    } else {
      const copy =
        v.delayedCopy ||
        (v.finishedAt && !quiet
          ? translate(this.locale, "appliance.finishedAt", {
              value: v.finishedAt,
            })
          : v.mode === "paused"
            ? this.copy("Countdown resumes when the appliance does")
            : v.mode === "unavailable"
              ? this.copy("Waiting for an appliance update")
              : "");
      if (copy) foot.append(el("div", "hint", copy));
    }
    const focus = this.shadowRoot.activeElement?.classList.contains(
      "card-surface__trigger",
    );
    mountCardShell(this.root, {
      header: head,
      content: [body, foot],
      activation: open ? "card" : "button",
    });
    if (focus) open?.focus({ preventScroll: true });
  }
}
const tag = "harborline-appliances";
if (!customElements.get(tag)) {
  customElements.define(tag, HarborlineApplianceCycleCard);
}
window.customCards ??= [];
if (!window.customCards.some((card) => card.type === tag)) {
  window.customCards.push({
    type: tag,
    name: "Harborline Appliances",
    description: "Appliance status and a detail sheet with supported controls.",
  });
}
