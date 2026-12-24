import type { DeviceEditorCase } from "./device-editor-cases.ts";

/** Device-first add/switch/reopen coverage executed by the native HA editor runner. */
export const applianceDeviceEditorCases: DeviceEditorCase[] = [
  {
    tag: "harborline-appliances",
    group: "washer",
    choice: { field: "kind", label: "Washer", value: "washer" },
  },
  {
    tag: "harborline-appliances",
    group: "dryer",
    choice: { field: "kind", label: "Dryer", value: "dryer" },
  },
  {
    tag: "harborline-appliances",
    group: "dishwasher",
    choice: { field: "kind", label: "Dishwasher", value: "dishwasher" },
  },
  {
    tag: "harborline-appliances",
    group: "vacuum",
    choice: { field: "kind", label: "Vacuum", value: "vacuum" },
  },
  {
    tag: "harborline-climate",
    group: "climate",
    rowPath: ["zones"],
  },
];
