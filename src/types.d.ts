/** Small structural types for the public Home Assistant APIs Harborline uses. */
import type { DeviceEntityEntry, DeviceEntry } from "./device-entities.mjs";

export interface EntityState {
  state: string;
  // Integration-defined keys stay loosely typed here until runtime strict migration completes.
  // Narrow at use sites via ha-attributes.mts (see docs/strict-typescript-migration.md).
  attributes: Record<string, any>;
  entity_id?: string;
  last_changed?: string;
  last_updated?: string;
  last_reported?: string;
}

export type EntityStates = Record<string, EntityState | undefined>;

export interface HomeAssistant {
  states: EntityStates;
  entities?: Record<string, DeviceEntityEntry | undefined>;
  devices?: Record<string, DeviceEntry | undefined>;
  themes?: { darkMode?: boolean };
  config?: { time_zone?: string; unit_system?: Record<string, string> };
  locale?: { language?: string; time_format?: string; first_weekday?: string };
  language?: string;
  user?: { name?: string; is_admin?: boolean };
  callWS?<T = any>(message: Record<string, unknown>): Promise<T>;
  callApi?<T = any>(
    method: string,
    path: string,
    parameters?: object,
  ): Promise<T>;
  callService?<T = any>(
    domain: string,
    service: string,
    data?: object,
    target?: { entity_id?: string | string[]; area_id?: string | string[] },
  ): Promise<T>;
}

export interface LovelaceCard<
  Config = Record<string, unknown>,
> extends HTMLElement {
  hass?: HomeAssistant;
  setConfig(config: Config): void;
  getCardSize?(): number;
  getGridOptions?(): { columns: number | string; rows: number | string };
}
