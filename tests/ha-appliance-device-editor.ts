import type { DeviceEditorCase } from "./ha-device-editor.ts";

/** Device-first add/switch/reopen coverage executed by the native HA editor runner. */
export const applianceDeviceEditorCases: DeviceEditorCase[] = [
  {
    tag: "harborline-appliance-cycle-card",
    group: "washer",
    choice: { field: "kind", label: "Washer", value: "washer" },
  },
  {
    tag: "harborline-appliance-cycle-card",
    group: "dryer",
    choice: { field: "kind", label: "Dryer", value: "dryer" },
  },
  {
    tag: "harborline-appliance-cycle-card",
    group: "dishwasher",
    choice: { field: "kind", label: "Dishwasher", value: "dishwasher" },
  },
  {
    tag: "harborline-ui-home-desktop-climate",
    group: "climate",
    rowPath: ["zones"],
  },
];
