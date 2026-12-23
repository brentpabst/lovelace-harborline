/** Pilot standalone dashboard resource. It does not change Marketplace publication. */
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { buildRelease } from "./build.ts";
import { createVersionedRuntimeArchive } from "./package-release.ts";
import { root, runningAsScript } from "./release-model.ts";

const deviceDiscoveryFiles = ["device-entities.mjs", "entity-id.mjs"] as const;

export const currentWeatherArtifact = {
  entry: "card-entries/current-weather.mjs",
  file: "harborline-current-weather.zip",
  tag: "harborline-ui-home-weather",
  files: [
    "LICENSE",
    "assets/dashboard/styles/cards/base-refined.css",
    "assets/dashboard/styles/cards/card-surface-v3.css",
    "assets/dashboard/styles/cards/current-weather-day-night.css",
    "assets/dashboard/styles/cards/weather-ambient-glimpse-hit.css",
    "assets/dashboard/weather-ambient.js",
    "card-entries/current-weather.mjs",
    ...deviceDiscoveryFiles,
    "features/current-weather.mjs",
    "features/weather-device-roles.mjs",
    "features/weather-factory.mjs",
    "styles/drawers.css",
    "styles/theme.css",
    "ui/assets.mjs",
    "ui/editor-schema.mjs",
    "ui/chrome.mjs",
    "ui/drawers.mjs",
    "ui/lovelace-card.mjs",
    "ui/responsive-presentation.mjs",
    "ui/markup.mjs",
  ],
} as const;

export const stationWeatherArtifact = {
  entry: "card-entries/station-weather.mjs",
  file: "harborline-station-weather.zip",
  tag: "harborline-ui-station-local",
  files: [
    ...currentWeatherArtifact.files.filter(
      (file) => file !== currentWeatherArtifact.entry,
    ),
    "card-entries/station-weather.mjs",
    "card-entries/station-register.mjs",
    "features/station-weather.mjs",
    "assets/dashboard/styles/cards/weather-station-tooltip-colors.css",
    "assets/dashboard/styles/cards/page-heading-type.css",
    "recorder-history.mjs",
  ],
} as const;

export const weatherArtifacts = [
  currentWeatherArtifact,
  stationWeatherArtifact,
] as const;

const stationCatalog = [
  ["station-rain", "harborline-ui-station-rain"],
  ["station-forecast", "harborline-ui-station-forecast"],
  ["station-history", "harborline-ui-station-history"],
  ["station-camera", "harborline-ui-station-camera"],
  ["weather-trend", "harborline-weather-trend"],
] as const;
export const weatherBrowserArtifacts = [
  ...weatherArtifacts,
  ...stationCatalog.map(([name, tag]) => {
    const entry = `card-entries/${name}.mjs`;
    return {
      entry,
      file: `harborline-${name}.zip`,
      tag,
      files: [
        ...stationWeatherArtifact.files.filter(
          (file) => file !== stationWeatherArtifact.entry,
        ),
        entry,
      ],
    };
  }),
];

// These feature modules already register exactly one tag.
const sharedSecurityAssets = [
  "LICENSE",
  "assets/dashboard/styles/cards/base-refined.css",
  "styles/drawers.css",
  "styles/theme.css",
  "ui/assets.mjs",
  "ui/editor-schema.mjs",
  "ui/chrome.mjs",
  "ui/drawers.mjs",
  "ui/markup.mjs",
] as const;
export const cameraArtifact = {
  entry: "features/security-cameras.mjs",
  file: "harborline-security-cameras.zip",
  tag: "harborline-security-cameras",
  files: [
    ...sharedSecurityAssets,
    ...deviceDiscoveryFiles,
    "features/security-cameras.mjs",
  ],
} as const;
export const activityArtifact = {
  entry: "features/activity.mjs",
  file: "harborline-security-activity.zip",
  tag: "harborline-security-timeline",
  files: [
    ...sharedSecurityAssets,
    ...deviceDiscoveryFiles,
    "features/activity.mjs",
    "features/security-device-roles.mjs",
  ],
} as const;
const sharedDeviceAssets = [
  ...sharedSecurityAssets,
  "entity-id.mjs",
  "ui/lovelace-card.mjs",
  "ui/responsive-presentation.mjs",
  "assets/dashboard/styles/cards/card-surface-v3.css",
  "assets/dashboard/styles/theme/sections-gutters.css",
] as const;

export const climateArtifact = {
  entry: "features/climate.mjs",
  file: "harborline-climate.zip",
  tag: "harborline-ui-home-desktop-climate",
  files: [...sharedDeviceAssets, "device-entities.mjs", "features/climate.mjs"],
} as const;

export const securityDeviceArtifacts = [
  ["security-alarm", "harborline-ui-security-alarm-panel"],
  ["security-entry", "harborline-ui-security-entry-points"],
].map(([name, tag]) => {
  const entry = `card-entries/${name}.mjs`;
  return {
    entry,
    file: `harborline-${name}.zip`,
    tag,
    files: [
      ...sharedDeviceAssets,
      entry,
      "assets/dashboard/styles/cards/security-lock-actions.css",
      "device-entities.mjs",
      "features/home-security.mjs",
      "features/security-entry-base.mjs",
    ],
  };
});

export const hockeyArtifacts = [
  [
    "hockey-scoreboard",
    "features/hockey.mjs",
    "harborline-ui-home-team-scoreboard",
  ],
  [
    "team-tracker",
    "card-entries/team-tracker.mjs",
    "harborline-ui-home-team-tracker",
  ],
].map(([name, entry, tag]) => ({
  entry,
  tag,
  file: "harborline-" + name + ".zip",
  files: [
    ...sharedDeviceAssets,
    entry,
    "features/hockey-presentation.mjs",
    "features/team-tracker-base.mjs",
  ],
}));

export const applianceArtifact = {
  entry: "features/appliances.mjs",
  file: "harborline-appliance-cycle.zip",
  tag: "harborline-appliance-cycle-card",
  files: [
    ...sharedSecurityAssets,
    ...deviceDiscoveryFiles,
    "features/appliances.mjs",
    "recorder-history.mjs",
    "styles/appliance-card.css",
    "styles/appliance-drawer.css",
    "styles/card-shell.css",
  ],
} as const;

export const homeArtifacts = [
  {
    entry: "features/calendar.mjs",
    tag: "harborline-ui-home-calendar",
    file: "harborline-calendar.zip",
    files: [
      ...sharedDeviceAssets,
      "features/calendar.mjs",
      "assets/dashboard/styles/cards/calendar-swoosh.css",
    ],
  },
  {
    entry: "features/assist.mjs",
    tag: "harborline-ui-home-assist",
    file: "harborline-assist.zip",
    files: [...sharedDeviceAssets, "features/assist.mjs"],
  },
  {
    entry: "card-entries/security-summary.mjs",
    tag: "harborline-ui-home-security",
    file: "harborline-security-summary.zip",
    files: [
      ...sharedDeviceAssets,
      "card-entries/security-summary.mjs",
      "device-entities.mjs",
      "features/home-security.mjs",
      "assets/dashboard/styles/cards/security-lock-actions.css",
    ],
  },
  {
    entry: "card-entries/weather-alerts.mjs",
    tag: "harborline-ui-home-weather-alert-banner",
    file: "harborline-weather-alerts.zip",
    files: [
      ...currentWeatherArtifact.files.filter(
        (file) => file !== currentWeatherArtifact.entry,
      ),
      "card-entries/weather-alerts.mjs",
      "features/weather-alerts.mjs",
      "weather-reading.mjs",
    ],
  },
];

export const headingArtifact = {
  entry: "ui/page-heading.mjs",
  tag: "harborline-page-heading",
  file: "harborline-page-heading.zip",
  files: [
    "LICENSE",
    "ui/page-heading.mjs",
    "ui/configurable-drawer.mjs",
    ...deviceDiscoveryFiles,
    "features/security-device-roles.mjs",
    "ui/page-heading-clock.mjs",
    "ui/heading-status.mjs",
    "ui/activity-drawer-launcher.mjs",
    "ui/child-card-host.mjs",
    "ui/assets.mjs",
    "ui/editor-schema.mjs",
    "ui/drawers.mjs",
    "ui/chrome.mjs",
    "ui/markup.mjs",
    "styles/card-shell.css",
    "styles/drawers.css",
    "styles/theme.css",
    "assets/dashboard/styles/theme/sections-gutters.css",
    "assets/dashboard/styles/cards/live-heading-clock-colon.css",
    "assets/dashboard/styles/cards/page-heading-type.css",
  ],
} as const;

export const standaloneArtifacts = [
  ...weatherBrowserArtifacts,
  cameraArtifact,
  activityArtifact,
  climateArtifact,
  ...securityDeviceArtifacts,
  ...hockeyArtifacts,
  applianceArtifact,
  ...homeArtifacts,
  headingArtifact,
  {
    entry: "ui/embedded-card.mjs",
    tag: "harborline-card",
    file: "harborline-card.zip",
    files: [
      "LICENSE",
      "ui/embedded-card.mjs",
      "ui/configurable-drawer.mjs",
      "ui/drawers.mjs",
      "styles/drawers.css",
      "entity-id.mjs",
      "styles/card-shell.css",
      "ui/child-card-host.mjs",
      "ui/editor-schema.mjs",
      "ui/chrome.mjs",
      "ui/markup.mjs",
      "styles/theme.css",
    ],
  },
] as const;

export async function packageStandaloneArtifacts(directory = root) {
  const manifest = await buildRelease(directory);
  return standaloneArtifacts.map((card) => {
    const expected: Record<string, string> = {};
    const sharedReading = "weather-reading.mjs";
    const files =
      weatherBrowserArtifacts.some(({ tag }) => tag === card.tag) &&
      manifest.sha256[sharedReading]
        ? [...card.files, sharedReading]
        : card.files;
    for (const file of files) {
      const checksum = manifest.sha256[file];
      assert(checksum, "Missing compiled input: " + file);
      expected[file] = checksum;
    }
    const bytes = createVersionedRuntimeArchive(
      resolve(directory, "dist"),
      card.entry,
      expected,
    );
    const output = join(directory, "release", card.file);
    writeFileSync(output, bytes);
    return { output, count: Object.keys(expected).length + 1 };
  });
}

if (runningAsScript(import.meta.url)) {
  for (const artifact of await packageStandaloneArtifacts()) {
    console.log(artifact.output + ": " + artifact.count + " files");
  }
}
