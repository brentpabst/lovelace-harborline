import type { DeviceEditorCase } from "./ha-device-editor.ts";

export const weatherDeviceEditorCases: DeviceEditorCase[] = [
  {
    tag: "harborline-ui-home-weather",
    group: "weather",
    deviceField: "station_device",
  },
  {
    tag: "harborline-ui-station-local",
    group: "weather",
    deviceField: "station_device",
  },
  {
    tag: "harborline-ui-home-weather-alert-banner",
    group: "weather",
    deviceField: "station_device",
  },
  {
    tag: "harborline-ui-home-weather-alert-banner",
    group: "weather-status",
    deviceField: "station_status_device",
    devicePath: ["reading_overrides", "station_status_device"],
    deviceConfigPath: ["station_status_device"],
  },
  {
    tag: "harborline-ui-station-heading",
    group: "weather",
    deviceField: "station_device",
  },
  {
    tag: "harborline-ui-station-heading",
    group: "weather-status",
    deviceField: "station_status_device",
    devicePath: ["station_advanced", "station_status_device"],
    deviceConfigPath: ["station_status_device"],
  },
  {
    tag: "harborline-ui-station-rain",
    group: "weather",
    deviceField: "station_device",
  },
  {
    tag: "harborline-ui-station-history",
    group: "weather",
    deviceField: "station_device",
  },
  {
    tag: "harborline-weather-trend",
    group: "wind",
    deviceField: "station_device",
    config: { presentation: "wind" },
    choice: { field: "presentation", label: "Wind", value: "wind" },
  },
  {
    tag: "harborline-weather-trend",
    group: "sky",
    deviceField: "station_device",
    config: { presentation: "sky" },
    choice: { field: "presentation", label: "Sky and sunlight", value: "sky" },
  },
  {
    tag: "harborline-ui-station-camera",
    group: "camera",
    deviceField: "device",
  },
  {
    tag: "harborline-weather-feature",
    group: "weather",
    deviceField: "station_device",
    config: { presentation: "glimpse" },
    choice: { field: "presentation", label: "Glimpse", value: "glimpse" },
  },
  {
    tag: "harborline-weather-feature",
    group: "weather",
    deviceField: "station_device",
    config: { presentation: "local" },
    choice: { field: "presentation", label: "Local", value: "local" },
  },
  {
    tag: "harborline-page",
    group: "weather",
    deviceField: "station_device",
    config: { presentation: "weather" },
    choice: { field: "presentation", label: "Weather", value: "weather" },
  },
];
