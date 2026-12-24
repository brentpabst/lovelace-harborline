import type { DeviceEditorCase } from "./device-editor-cases.ts";

export const weatherDeviceEditorCases: DeviceEditorCase[] = [
  {
    tag: "harborline-weather",
    group: "weather",
    deviceField: "station_device",
  },
  {
    tag: "harborline-weather",
    group: "weather-status",
    deviceField: "station_status_device",
    devicePath: ["reading_overrides", "station_status_device"],
    deviceConfigPath: ["station_status_device"],
  },
  {
    tag: "harborline-weather-alerts",
    group: "weather",
    deviceField: "station_device",
  },
  {
    tag: "harborline-weather-alerts",
    group: "weather-status",
    deviceField: "station_status_device",
    devicePath: ["reading_overrides", "station_status_device"],
    deviceConfigPath: ["station_status_device"],
  },
  {
    tag: "harborline-weather-rain",
    group: "weather",
    deviceField: "station_device",
  },
  {
    tag: "harborline-weather-history",
    group: "weather",
    deviceField: "station_device",
  },
  {
    tag: "harborline-weather-details",
    group: "wind",
    deviceField: "station_device",
    config: { presentation: "wind" },
    choice: { field: "presentation", label: "Wind", value: "wind" },
  },
  {
    tag: "harborline-weather-details",
    group: "sky",
    deviceField: "station_device",
    config: { presentation: "sky" },
    choice: { field: "presentation", label: "Sky & Sunlight", value: "sky" },
  },
];
