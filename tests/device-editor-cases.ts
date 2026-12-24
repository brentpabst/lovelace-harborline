import type { DeviceFixtureGroup } from "./ha-device-fixture.ts";
import { applianceDeviceEditorCases } from "./ha-appliance-device-editor.ts";
import { securityDeviceEditorCases } from "./ha-security-device-editor.ts";
import { weatherDeviceEditorCases } from "./ha-weather-device-editor.ts";

type Config = Record<string, unknown>;
type Choice = { field: string; label: string; value: string };
export type DeviceEditorCase = {
  tag: string;
  group: DeviceFixtureGroup;
  deviceField?: string;
  devicePath?: readonly string[];
  deviceConfigPath?: readonly string[];
  rowPath?: readonly string[];
  roleLabel?: string;
  choice?: Choice;
  switchTo?: { choice: Choice; group: DeviceFixtureGroup };
  config?: Config;
};

export const deviceEditorCases: DeviceEditorCase[] = [
  ...weatherDeviceEditorCases,
  ...applianceDeviceEditorCases,
  ...securityDeviceEditorCases,
  {
    tag: "harborline-weather-details",
    group: "wind",
    deviceField: "station_device",
    choice: { field: "presentation", label: "Wind", value: "wind" },
    switchTo: {
      group: "sky",
      choice: {
        field: "presentation",
        label: "Sky & Sunlight",
        value: "sky",
      },
    },
  },
];
