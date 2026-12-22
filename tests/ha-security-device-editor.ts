import type { DeviceEditorCase } from "./ha-device-editor.ts";

const timeline = {
  type: "custom:harborline-security-timeline",
  sources: [],
};

export const securityDeviceEditorCases: DeviceEditorCase[] = [
  {
    tag: "harborline-ui-security-alarm-panel",
    group: "alarm",
    deviceField: "alarm_device",
  },
  {
    tag: "harborline-ui-home-security",
    group: "alarm",
    deviceField: "alarm_device",
  },
  {
    tag: "harborline-ui-home-security",
    group: "lock",
    rowPath: ["groups", "locks"],
  },
  {
    tag: "harborline-ui-security-entry-points",
    group: "contact",
    rowPath: ["groups", "doors"],
  },
  {
    tag: "harborline-ui-security-entry-points",
    group: "window",
    rowPath: ["groups", "windows"],
  },
  {
    tag: "harborline-ui-security-entry-points",
    group: "garage",
    rowPath: ["groups", "doors"],
  },
  {
    tag: "harborline-ui-security-entry-points",
    group: "lock",
    rowPath: ["groups", "locks"],
  },
  {
    tag: "harborline-security-cameras",
    group: "camera",
    rowPath: ["cameras"],
  },
  {
    tag: "harborline-security-timeline",
    group: "lock",
    rowPath: ["sources"],
    roleLabel: "Lock",
  },
  {
    tag: "harborline-page-heading",
    group: "lock",
    rowPath: ["slots", "actions", "sources"],
    roleLabel: "Lock",
    config: { title: "Fictional device report", slots: { actions: timeline } },
  },
  {
    tag: "harborline-ui-security-navigation",
    group: "lock",
    rowPath: ["activity", "sources"],
    roleLabel: "Lock",
    config: { activity: timeline },
  },
  {
    tag: "harborline-page",
    group: "lock",
    rowPath: ["activity", "sources"],
    roleLabel: "Lock",
    config: { presentation: "security", activity: timeline },
  },
];
