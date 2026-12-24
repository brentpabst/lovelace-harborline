/** Device-independent configuration and state used by the appliance card. */
export type Kind = "washer" | "dryer" | "dishwasher" | "vacuum";
export type Mode =
  | "off"
  | "unavailable"
  | "finished"
  | "paused"
  | "idle"
  | "delayed"
  | "running";
type Controls = { course?: string; start?: string; pause?: string };
export interface ApplianceConfig {
  kind: Kind;
  device?: string;
  entity?: string;
  title?: string;
  icon?: string;
  phase_entity?: string;
  program_entity?: string;
  completed_entity?: string;
  start_entity?: string;
  remaining_entity?: string;
  end_entity?: string;
  elapsed_entity?: string;
  water_entity?: string;
  energy_entity?: string;
  time_zone?: string;
  controls?: Controls;
  vacuum_controls?: {
    cleaning?: boolean;
    empty_dustbin?: string;
    wash_mop?: string;
    dry_mop?: string;
  };
  supplies?: { rinse_aid?: string; powerdisk?: string };
  battery_entity?: string;
  cleaning_duration_entity?: string;
  area_entity?: string;
  station_entity?: string;
  map_entity?: string;
  mop_entity?: string;
  water_flow_entity?: string;
  main_brush_entity?: string;
  side_brush_entity?: string;
  filter_entity?: string;
  solution_entity?: string;
  dust_bag_entity?: string;
  round_mop_entity?: string;
  unit_care_entity?: string;
}
interface ApplianceAttributes {
  run_state?: string;
  current_course?: string;
  run_completed?: string;
  start_time?: string;
  end_time?: string;
  remain_time?: string;
  initial_time?: string;
  reserve_time?: string;
  water_temp?: string;
  spin_speed?: string;
  dry_level?: string;
  temp_control?: string;
  pre_wash?: string;
  turbo_wash?: string;
  steam?: string;
  pre_state?: string;
  remote_start?: string | boolean;
  unit_of_measurement?: string;
  options?: unknown;
  battery_level?: number;
  fan_speed?: string;
}
export interface ApplianceEntity {
  state?: string;
  attributes?: ApplianceAttributes;
  last_changed?: string;
  last_updated?: string;
}
export type ApplianceStates = Record<string, ApplianceEntity | undefined>;
export type SheetAction = "Start cycle" | "Resume cycle" | "Pause cycle";
export interface SheetControls {
  action?: SheetAction;
  target?: string;
  course?: string;
  selected?: string;
  options?: string[];
}
