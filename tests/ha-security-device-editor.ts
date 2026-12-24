import type { DeviceEditorCase } from "./device-editor-cases.ts";

const timeline = {
  type: "custom:harborline-security-timeline",
  sources: [],
};

export const securityDeviceEditorCases: DeviceEditorCase[] = [
  {
    tag: "harborline-security-alarm",
    group: "alarm",
    deviceField: "alarm_device",
  },
  {
    tag: "harborline-security-summary",
    group: "alarm",
    deviceField: "alarm_device",
  },
  {
    tag: "harborline-security-summary",
    group: "lock",
    rowPath: ["groups", "locks"],
  },
  {
    tag: "harborline-security-entry",
    group: "contact",
    rowPath: ["groups", "doors"],
  },
  {
    tag: "harborline-security-entry",
    group: "window",
    rowPath: ["groups", "windows"],
  },
  {
    tag: "harborline-security-entry",
    group: "garage",
    rowPath: ["groups", "doors"],
  },
  {
    tag: "harborline-security-entry",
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
    tag: "harborline-header",
    group: "lock",
    rowPath: ["slots", "actions", "sources"],
    roleLabel: "Lock",
    config: { title: "Fictional device report", slots: { actions: timeline } },
  },
];
