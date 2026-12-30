/** Pilot standalone dashboard resource. It does not change Marketplace publication. */
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { buildRelease, type BuildManifest } from "./build.ts";
import { createVersionedRuntimeArchive } from "./package-release.ts";
import { root, runningAsScript } from "./release-model.ts";

<<<<<<< HEAD
export const deviceDiscoveryFiles = [
  "device-entities.mjs",
  "entity-id.mjs",
  "ha-attributes.mjs",
=======
const deviceDiscoveryFiles = [
  "device-entities.mjs",
  "entity-id.mjs",
  "ha-supported-features.mjs",
>>>>>>> 7d876ef3d42a46eec1a21897c2c65772f6054ad4980218a8eff422aace0cb861
] as const;

const localizationFiles = [
  "localization/locale.mjs",
  "localization/catalogs.mjs",
  "localization/editor-copy.mjs",
] as const;

const weatherCommonFiles = [
  ...localizationFiles,
  "localization/weather-labels.mjs",
  "LICENSE",
  "assets/dashboard/styles/cards/base-refined.css",
  "assets/dashboard/styles/cards/card-surface-v3.css",
  "assets/dashboard/styles/cards/current-weather-day-night.css",
  "assets/dashboard/styles/cards/weather-ambient-glimpse-hit.css",
  "assets/dashboard/weather-ambient.js",
  ...deviceDiscoveryFiles,
  "features/current-weather.mjs",
  "features/weather-device-roles.mjs",
  "features/weather-factory.mjs",
  "styles/drawers.css",
  "styles/theme.css",
  "ui/assets.mjs",
  "ui/editor-schema.mjs",
  "ui/chrome.mjs",
  "ui/input-focus.mjs",
  "ui/drawers.mjs",
  "ui/lovelace-card.mjs",
  "ui/responsive-presentation.mjs",
  "ui/markup.mjs",
] as const;

export const stationWeatherArtifact = {
  entry: "card-entries/station-weather.mjs",
  file: "harborline-weather.zip",
  tag: "harborline-weather",
  files: [
    ...weatherCommonFiles,
    "card-entries/station-weather.mjs",
    "card-entries/station-register.mjs",
    "features/station-weather.mjs",
    "features/daylight.mjs",
    "features/weather-forecast-plot.mjs",
    "assets/dashboard/styles/cards/weather-station-tooltip-colors.css",
    "recorder-history.mjs",
  ],
} as const;

export const weatherArtifacts = [stationWeatherArtifact] as const;

const stationCatalog = [
  ["station-rain", "harborline-weather-rain"],
  ["station-forecast", "harborline-weather-forecast"],
  ["station-history", "harborline-weather-history"],
  ["weather-trend", "harborline-weather-details"],
] as const;
export const airQualityArtifact = {
  entry: "card-entries/air-quality.mjs",
  file: "harborline-air-quality.zip",
  tag: "harborline-air-quality",
  files: [
    ...weatherCommonFiles,
    "card-entries/air-quality.mjs",
    "features/air-quality-card.mjs",
    "features/outdoor-air-quality.mjs",
    "assets/dashboard/styles/cards/air-quality.css",
  ],
} as const;
export const weatherBrowserArtifacts = [
  airQualityArtifact,
  ...weatherArtifacts,
  ...stationCatalog.map(([name, tag]) => {
    const entry = `card-entries/${name}.mjs`;
    return {
      entry,
      file: `${tag}.zip`,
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
  ...localizationFiles,
  "LICENSE",
  "assets/dashboard/styles/cards/base-refined.css",
  "styles/drawers.css",
  "styles/theme.css",
  "ui/assets.mjs",
  "ui/editor-schema.mjs",
  "ui/chrome.mjs",
  "ui/input-focus.mjs",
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
  file: "harborline-security-timeline.zip",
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
  ...deviceDiscoveryFiles,
  "ui/lovelace-card.mjs",
  "ui/responsive-presentation.mjs",
  "assets/dashboard/styles/cards/card-surface-v3.css",
  "assets/dashboard/styles/theme/sections-gutters.css",
] as const;

export const moonArtifact = {
  entry: "features/moon.mjs",
  file: "harborline-moon.zip",
  tag: "harborline-moon",
  files: [
    ...sharedDeviceAssets,
    "features/moon.mjs",
    "features/moon-reading.mjs",
    "localization/weather-labels.mjs",
  ],
} as const;

export const climateArtifact = {
  entry: "features/climate.mjs",
  file: "harborline-climate.zip",
  tag: "harborline-climate",
<<<<<<< HEAD
  files: [...sharedDeviceAssets, "features/climate.mjs"],
} as const;

export const tvArtifact = {
  entry: "features/tv.mjs",
  file: "harborline-tv.zip",
  tag: "harborline-tv",
  files: [
    ...sharedDeviceAssets,
    "device-entities.mjs",
    "features/tv.mjs",
    "features/tv-capabilities.mjs",
=======
  files: [
    ...sharedDeviceAssets,
    "device-entities.mjs",
    "ha-supported-features.mjs",
    "features/climate.mjs",
>>>>>>> 7d876ef3d42a46eec1a21897c2c65772f6054ad4980218a8eff422aace0cb861
  ],
} as const;

export const securityDeviceArtifacts = [
  ["security-alarm", "harborline-security-alarm"],
  ["security-entry", "harborline-security-entry"],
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
<<<<<<< HEAD
=======
      "device-entities.mjs",
      "ha-supported-features.mjs",
>>>>>>> 7d876ef3d42a46eec1a21897c2c65772f6054ad4980218a8eff422aace0cb861
      "features/home-security.mjs",
      "features/security-entry-base.mjs",
    ],
  };
});

export const hockeyArtifacts = [
  ["team-scoreboard", "features/hockey.mjs", "harborline-team-scoreboard"],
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
  file: "harborline-appliances.zip",
  tag: "harborline-appliances",
  files: [
    ...sharedSecurityAssets,
    ...deviceDiscoveryFiles,
    "features/appliances.mjs",
    "features/vacuum-controls.mjs",
    "ui/child-card-host.mjs",
    "recorder-history.mjs",
    "styles/appliance-card.css",
    "styles/appliance-drawer.css",
    "styles/card-shell.css",
  ],
} as const;

export const homeArtifacts = [
  {
    entry: "card-entries/security-summary.mjs",
    tag: "harborline-security-summary",
    file: "harborline-security-summary.zip",
    files: [
      ...sharedDeviceAssets,
      "card-entries/security-summary.mjs",
<<<<<<< HEAD
=======
      "device-entities.mjs",
      "ha-supported-features.mjs",
>>>>>>> 7d876ef3d42a46eec1a21897c2c65772f6054ad4980218a8eff422aace0cb861
      "features/home-security.mjs",
      "assets/dashboard/styles/cards/security-lock-actions.css",
    ],
  },
  {
    entry: "card-entries/weather-alerts.mjs",
    tag: "harborline-weather-alerts",
    file: "harborline-weather-alerts.zip",
    files: [
      ...weatherCommonFiles,
      "card-entries/weather-alerts.mjs",
      "features/weather-alerts.mjs",
      "weather-reading.mjs",
    ],
  },
];

export const headingArtifact = {
  entry: "ui/page-heading.mjs",
  tag: "harborline-header",
  file: "harborline-header.zip",
  files: [
    "LICENSE",
    ...localizationFiles,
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
    "ui/input-focus.mjs",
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
  tvArtifact,
  moonArtifact,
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
      ...localizationFiles,
      "ui/embedded-card.mjs",
      "ui/native-control-styles.mjs",
      "ui/water-conditions.mjs",
      "ui/responsive-presentation.mjs",
      "ui/responsive-media.mjs",
      "ui/configurable-drawer.mjs",
      "ui/drawers.mjs",
      "styles/drawers.css",
      "entity-id.mjs",
      "styles/card-shell.css",
      "ui/child-card-host.mjs",
      "ui/editor-schema.mjs",
      "ui/chrome.mjs",
      "ui/input-focus.mjs",
      "ui/markup.mjs",
      "styles/theme.css",
    ],
  },
] as const;

export function packageStandaloneFromBuild(
  directory: string,
  manifest: BuildManifest,
) {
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

export async function packageStandaloneArtifacts(directory = root) {
  return packageStandaloneFromBuild(directory, await buildRelease(directory));
}

if (runningAsScript(import.meta.url)) {
  for (const artifact of await packageStandaloneArtifacts()) {
    console.log(artifact.output + ": " + artifact.count + " files");
  }
}
