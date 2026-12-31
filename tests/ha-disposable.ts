/**
 * Build, boot and exercise a one-use real HA Container using fictional bindings.
 * Run from the repository root with Node 24, Docker and Playwright Chromium.
 */
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { rmSync } from "node:fs";
import {
  chmod,
  cp,
  mkdir,
  mkdtemp,
  readFile,
  writeFile,
} from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { unzipSync } from "fflate";
import { parse, stringify } from "yaml";
import { standaloneArtifacts } from "../scripts/package-card.ts";
import { packageRelease } from "../scripts/package-release.ts";
import { setTimeout as delay } from "node:timers/promises";
import {
  configuration,
  fixtures,
  image,
  route,
  demoCalendar,
} from "./ha-fixtures.ts";
import { readCalendarProFixture } from "./calendar-pro-fixture.ts";
import {
  nativeSuite,
  runsBrowser,
  runsEditors,
  runsDevices,
  runsGallery,
} from "./native-suite.ts";
import { headerProfile } from "./ha-heading-profile.ts";
import { shellParityView } from "./ha-card-shell-parity.ts";
import { fixtureDeviceStates } from "./ha-device-fixture.ts";
import { checkoutDemo, resolveExample } from "../scripts/release-model.ts";

const root = process.cwd();
const nativeLayout = process.env.HARBORLINE_NATIVE_LAYOUT === "1";
const headerProof = process.env.HARBORLINE_HEADER_PROOF;
const themeRoot =
  headerProof || process.env.HARBORLINE_VERIFY_THEME === "1"
    ? resolve(
        root,
        process.env.HARBORLINE_WIKI_THEME_ROOT ?? ".local/proof-theme",
      )
    : undefined;
const fixtureRoot = headerProof ? resolve(root, ".local/proof-cards") : root;
const selected = process.env.HARBORLINE_STANDALONE;
const standalone = standaloneArtifacts.find(({ tag }) => tag === selected);
assert(!selected || standalone, "Unknown standalone card artifact");
const embeddedGraphModule = process.env.HARBORLINE_TEST_MINI_GRAPH_MODULE;
const calendarProModule =
  !standalone && !headerProof ? await readCalendarProFixture() : undefined;
assert(!embeddedGraphModule || !selected || selected === "harborline-card");
const nativeStandaloneConfig: Record<string, object> = {
  "harborline-card": {
    title: "Fixture temperatures",
    drawer: {
      id: "fictional-reading",
      title: "Reading details",
      trigger_label: "Open reading details",
      icon: "mdi:information-outline",
      card: { type: "markdown", content: "Fictional reading notes" },
    },
    details: embeddedGraphModule ? undefined : "Fixture history",
    icon: "mdi:thermometer",
    details_entity: "sensor.harborline_example_station_temperature",
    content_inset: "full-bleed",
    unavailable_text: "Fixture graph unavailable",
    card: {
      type: "custom:mini-graph-card",
      entities: ["sensor.harborline_example_station_temperature"],
      name: "Fixture trend",
      hours_to_show: 24,
      height: 50,
      font_size: 95,
      line_width: 2,
      points_per_hour: 6,
      decimals: 1,
      group: false,
      align_state: "left",
      show: {
        icon: false,
        name: false,
        state: true,
        legend: false,
        points: false,
        fill: "fade",
        labels: false,
        labels_secondary: false,
      },
      tap_action: { action: "more-info" },
    },
  },
  "harborline-security-summary": {
    title: "Fixture security",
    alarm: "alarm_control_panel.harborline_example_panel",
    read_only: true,
  },
  "harborline-security-entry": {
    read_only: true,
    filter: "attention",
    groups: {
      doors: [
        {
          entity: "binary_sensor.harborline_example_offline_door",
          name: "Fixture door",
        },
      ],
    },
  },
  "harborline-team-scoreboard": {
    entity: "sensor.harborline_example_scoreboard",
  },
  "harborline-weather-alerts": {
    nws: "sensor.harborline_example_active_alerts",
  },
  "harborline-weather-history": {
    entities: { temperature: "sensor.harborline_example_station_temperature" },
  },
  "harborline-air-quality": {
    aqi_standard: "us",
    aqi_entity: "sensor.harborline_example_outdoor_aqi",
    pm25_entity: "sensor.harborline_example_outdoor_pm25",
    pm10_entity: "sensor.harborline_example_outdoor_pm10",
    ozone_entity: "sensor.harborline_example_outdoor_ozone",
  },
  "harborline-weather-details": {
    presentation: "wind",
    entities: { wind_speed: "sensor.harborline_example_station_wind_speed" },
  },
  "harborline-weather-rain": {
    entities: {
      precipitation_today:
        "sensor.harborline_example_station_precipitation_today",
    },
  },
  "harborline-moon": { title: "Moon" },
  "harborline-weather-forecast": {
    entity: "weather.harborline_example_forecast",
    period: "hourly",
  },
  "harborline-security-cameras": {
    cameras: ["camera.harborline_example_unavailable"],
  },
  "harborline-security-timeline": {
    sources: [
      {
        entity: "binary_sensor.harborline_example_sample_contact",
        role: "door",
        label: "Standalone contact",
      },
    ],
  },
  "harborline-header": {
    title: "Standalone header",
    drawer: {
      id: "fictional-heading-details",
      title: "Heading details",
      trigger_label: "Open heading details",
      icon: "mdi:white-balance-sunny",
      card: { type: "markdown", content: "Fictional heading notes" },
    },
    slots: {
      actions: {
        type: "button",
        name: "Read heading details",
        tap_action: {
          action: "navigate",
          navigation_path: "#fictional-heading-details",
        },
      },
      status: {
        type: "custom:mushroom-entity-card",
        entity: "sensor.harborline_example_station_temperature",
      },
    },
    fallbacks: {
      status: {
        card: {
          type: "tile",
          entity: "sensor.harborline_example_station_temperature",
          name: "Native fallback reading",
        },
      },
    },
  },
  "harborline-climate": {
    title: "Standalone climate",
    zones: [
      { entity: "climate.harborline_example_studio", name: "Fixture studio" },
    ],
  },
  "harborline-tv": {
    title: "Standalone TV",
    entity: "media_player.harborline_example_living",
    show_details: true,
  },
  "harborline-security-alarm": {
    title: "Standalone alarm",
    alarm: "alarm_control_panel.harborline_example_panel",
    read_only: true,
  },
  "harborline-appliances": {
    title: "Standalone washer",
    kind: "washer",
    entity: "sensor.harborline_example_washer",
    phase_entity: "sensor.harborline_example_washer_phase",
    program_entity: "sensor.harborline_example_washer_program",
  },
};
const profileName = process.env.HARBORLINE_DISPOSABLE_PROFILE;
assert(!profileName || profileName === "header", "Unknown disposable profile");
const profile = profileName === "header" ? headerProfile : undefined;
const suite = nativeSuite(process.env.HARBORLINE_NATIVE_SUITE);
assert(
  suite === "all" || (!profile && !headerProof && !standalone),
  "Native shards require the full suite package",
);
assert(
  suite !== "gallery" || process.env.HARBORLINE_WIKI_ARTIFACTS,
  "Gallery shard requires output",
);
const mushroomModule = process.env.HARBORLINE_TEST_MUSHROOM_MODULE;
assert(
  !mushroomModule || profile,
  "Mushroom fixture requires the header profile",
);
const check = spawnSync(
  "docker",
  ["version", "--format", "{{.Server.Version}}"],
  { encoding: "utf8", timeout: 12000 },
);
if (check.error || check.status !== 0)
  throw new Error(
    "A running local Docker engine is required for test:ha:disposable. No Home Assistant instance was started.",
  );
const context = spawnSync(
  "docker",
  [
    "context",
    "inspect",
    process.env.DOCKER_CONTEXT || "",
    "--format",
    "{{.Endpoints.docker.Host}}",
  ].filter(Boolean),
  { encoding: "utf8", timeout: 12000 },
);
assert(
  context.status === 0 &&
    /^(unix:\/\/|npipe:\/\/)/.test(context.stdout.trim()) &&
    (!process.env.DOCKER_HOST ||
      /^(unix:\/\/|npipe:\/\/)/.test(process.env.DOCKER_HOST)) &&
    !process.env.DOCKER_CONTEXT?.includes("ssh"),
  "Use a local Docker socket, not a remote daemon",
);

const nonce = randomBytes(6).toString("hex");
const name = "harborline-test-" + nonce;
const parent = resolve(root, ".local");
await mkdir(parent, { recursive: true, mode: 0o700 });
const run = await mkdtemp(resolve(parent, "ha-test-"));
await chmod(run, 0o700);
const volume = resolve(run, "config");
let container = false;
let network = false;

function docker(args: string[], timeout = 120000): string {
  const r = spawnSync("docker", args, { encoding: "utf8", timeout });
  if (r.error || r.status !== 0)
    throw new Error(
      "Docker " + args[0] + " failed: " + (r.error?.message || r.stderr.trim()),
    );
  return r.stdout.trim();
}
function cleanup() {
  if (container)
    spawnSync("docker", ["rm", "-f", name], {
      stdio: "ignore",
      timeout: 15000,
    });
  if (network)
    spawnSync("docker", ["network", "rm", name], {
      stdio: "ignore",
      timeout: 10000,
    });
  rmSync(run, { recursive: true, force: true });
}
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    cleanup();
    process.exit(signal === "SIGINT" ? 130 : 143);
  });
}
function runCheck(script: string, env: NodeJS.ProcessEnv) {
  return new Promise<void>((resolveRun, rejectRun) => {
    const child = spawn(process.execPath, [script], {
      cwd: root,
      env,
      stdio: "inherit",
    });
    child.once("error", rejectRun);
    child.once("exit", (code, signal) =>
      code === 0
        ? resolveRun()
        : rejectRun(new Error("Browser checks failed: " + (signal ?? code))),
    );
  });
}
try {
  const sharedImage = process.env.HARBORLINE_STANDALONE_IMAGE_ID;
  if (sharedImage) {
    assert(standalone, "A pre-pulled image is only for standalone groups");
    assert.match(sharedImage, /^sha256:[a-f0-9]{64}$/);
    assert.equal(
      docker(["image", "inspect", "--format", "{{.Id}}", image]),
      sharedImage,
      "Pinned local HA image changed before this isolated case",
    );
  } else {
    docker(["pull", image], 600000);
  }
  await mkdir(resolve(volume, "www"), { recursive: true });
  const target = resolve(volume, "www/harborline");
  if (standalone || (nativeLayout && !headerProof && !profile)) {
    if (!standalone) await packageRelease(root);
    const archive = unzipSync(
      await readFile(
        resolve(root, "release", standalone?.file ?? "harborline.zip"),
      ),
    );
    assert(
      Object.hasOwn(archive, standalone?.entry ?? "harborline.js"),
      "Missing packaged card entry",
    );
    if (standalone)
      assert(
        !Object.hasOwn(archive, "harborline.js"),
        "Suite must not be installed",
      );
    for (const [path, bytes] of Object.entries(archive)) {
      assert(
        !path.startsWith("/") &&
          path
            .split("/")
            .every((part) =>
              /^[A-Za-z0-9_-]+(?:[.][A-Za-z0-9_-]+)*$/.test(part),
            ),
        "Invalid package member",
      );
      const file = resolve(target, path);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, bytes);
    }
  } else {
    await cp(resolve(fixtureRoot, "dist"), target, { recursive: true });
  }
  const exportedDashboard =
    profile?.dashboard ??
    (standalone
      ? {
          views: [
            {
              type: "sections",
              path: "home",
              title: "Standalone test",
              sections: [
                {
                  type: "grid",
                  cards: [
                    {
                      type: "custom:" + standalone.tag,
                      ...(nativeStandaloneConfig[standalone.tag] ?? {
                        entity: "weather.harborline_example_forecast",
                        title: "Standalone Weather",
                        ambient_motion: false,
                      }),
                    },
                    ...(standalone.tag === "harborline-card"
                      ? [
                          {
                            type: "custom:harborline-card",
                            title: "Fixture native shell",
                            show_chevron: false,
                            tap_action: {
                              action: "navigate",
                              navigation_path: "#fixture-linked-content",
                            },
                            card: {
                              type: "tile",
                              entity:
                                "sensor.harborline_example_station_temperature",
                              name: "Fixture native tile",
                            },
                          },
                          {
                            type: "custom:harborline-card",
                            title: "Fixture native history shell",
                            card: {
                              type: "history-graph",
                              entities: [
                                "sensor.harborline_example_station_temperature",
                              ],
                              hours_to_show: 1,
                            },
                          },
                          {
                            type: "custom:harborline-card",
                            variant: "pill",
                            title: "Fixture Assist",
                            icon: "mdi:microphone",
                            details: "Open Home Assistant Assist",
                            tap_action: {
                              action: "assist",
                              pipeline_id: "preferred",
                              start_listening: false,
                            },
                          },
                          {
                            type: "custom:harborline-card",
                            title: "Standalone sky camera",
                            content_inset: "full-bleed",
                            compact_media: { aspect_ratio: "4:3" },
                            card: {
                              type: "picture-entity",
                              entity:
                                "camera.harborline_example_station_unavailable",
                              show_name: false,
                              show_state: false,
                              camera_view: "live",
                              aspect_ratio: "1.1:1",
                              fit_mode: "cover",
                            },
                          },
                          {
                            type: "custom:harborline-card",
                            title: "Fixture Refrigeration",
                            content_inset: "full-bleed",
                            card: {
                              type: "entities",
                              show_header_toggle: false,
                              entities: [
                                {
                                  entity:
                                    "sensor.harborline_example_station_temperature",
                                  name: "Fixture Temperature",
                                },
                              ],
                            },
                          },
                          {
                            type: "custom:harborline-card",
                            title: "Fixture shared native controls",
                            native_controls: true,
                            card: {
                              type: "vertical-stack",
                              cards: [
                                {
                                  type: "tile",
                                  entity:
                                    "input_select.harborline_example_control_mode",
                                  tap_action: { action: "none" },
                                  icon_tap_action: { action: "none" },
                                  harborline_presentation: "features-only",
                                  features: [
                                    {
                                      type: "select-options",
                                      style: "buttons",
                                    },
                                  ],
                                },
                                {
                                  type: "tile",
                                  entity: "climate.harborline_example_studio",
                                  name: "Fixture Setpoint",
                                  tap_action: { action: "none" },
                                  icon_tap_action: { action: "none" },
                                  features_position: "inline",
                                  harborline_presentation: "inline",
                                  features: [{ type: "target-temperature" }],
                                },
                                {
                                  type: "conditional",
                                  conditions: [
                                    {
                                      entity:
                                        "binary_sensor.harborline_example_sample_contact",
                                      state: "off",
                                    },
                                  ],
                                  card: {
                                    type: "tile",
                                    entity:
                                      "sensor.harborline_example_station_temperature",
                                    harborline_presentation: "read-only",
                                    tap_action: { action: "none" },
                                    icon_tap_action: { action: "none" },
                                  },
                                },
                                { type: "markdown", content: "---" },
                              ],
                            },
                          },
                          {
                            type: "custom:harborline-card",
                            title: "Fixture unassigned camera",
                            unavailable_text: "Choose a camera entity.",
                            card: { type: "custom:fictional-camera-bridge" },
                          },
                        ]
                      : []),
                    ...(standalone.tag === "harborline-weather-alerts"
                      ? [
                          {
                            type: "vertical-stack",
                            cards: [
                              {
                                type: "custom:harborline-weather-alerts",
                                nws: "sensor.harborline_example_alert_feed",
                              },
                              {
                                type: "markdown",
                                content: "Fixture alert sibling stays visible",
                              },
                            ],
                          },
                        ]
                      : []),
                    ...(standalone.tag === "harborline-weather-details"
                      ? [
                          {
                            type: "custom:" + standalone.tag,
                            presentation: "sky",
                            entities: {
                              illuminance:
                                "sensor.harborline_example_sky_light",
                            },
                          },
                        ]
                      : []),
                  ],
                },
              ],
            },
          ],
        }
      : resolveExample(
          headerProof
            ? JSON.parse(
                await readFile(
                  resolve(fixtureRoot, "dashboards/harborline.example.json"),
                  "utf8",
                ),
              )
            : checkoutDemo(),
          "/local/harborline/assets",
        ));
  assert(
    Array.isArray(exportedDashboard.views),
    "Missing dashboard views in public example",
  );
  assert(
    !JSON.stringify(exportedDashboard).includes('"$binding"'),
    "Unresolved fixture card binding",
  );
  const wikiNativeViews =
    runsGallery(suite) && process.env.HARBORLINE_WIKI_ARTIFACTS
      ? (await import("../scripts/wiki-catalog.ts")).nativeWikiViews()
      : [];
  const nativeCompositionViews =
    nativeLayout && !standalone && !headerProof && !profile
      ? (await import("./composition-fixtures.ts")).compositionViews(
          exportedDashboard,
        )
      : [];
  const views = [
    ...exportedDashboard.views,
    ...nativeCompositionViews,
    ...wikiNativeViews,
    ...(embeddedGraphModule && !standalone ? [shellParityView()] : []),
  ];
  // The themed fixture should not depend on asynchronous account defaults.
  // Ask Lovelace itself to apply the installed theme to its synthetic views.
  if (themeRoot && !headerProof && !profile) {
    for (const view of views) {
      assert(view && typeof view === "object" && !Array.isArray(view));
      Object.assign(view, { theme: "Harborline" });
    }
  }
  await writeFile(
    resolve(volume, "harborline.json"),
    JSON.stringify({
      ...exportedDashboard,
      views: nativeLayout
        ? [
            ...views,
            parse(
              await readFile(
                resolve(root, "examples/native-layout-comparison.yaml"),
                "utf8",
              ),
            ),
          ]
        : views,
    }),
  );
  const themes = themeRoot
    ? parse(
        await readFile(resolve(themeRoot, "themes/harborline.yaml"), "utf8"),
      )
    : {};
  const baseConfig = configuration(themes);
  const config: { lovelace: { resources: { url: string; type: string }[] } } =
    parse(baseConfig);
  if (standalone)
    config.lovelace.resources = [
      { url: "/local/harborline/" + standalone.entry, type: "module" },
    ];
  if (embeddedGraphModule) {
    await cp(embeddedGraphModule, resolve(volume, "www/fixture-mini-graph.js"));
    config.lovelace.resources.unshift({
      url: "/local/fixture-mini-graph.js",
      type: "module",
    });
  }
  if (calendarProModule) {
    await writeFile(
      resolve(volume, "www/fixture-calendar-pro.js"),
      calendarProModule,
    );
    config.lovelace.resources.unshift({
      url: "/local/fixture-calendar-pro.js",
      type: "module",
    });
  }
  if (profile) {
    config.lovelace.resources = [{ url: profile.resource, type: "module" }];
    if (mushroomModule) {
      await cp(mushroomModule, resolve(volume, "www/fixture-mushroom.js"));
      config.lovelace.resources.unshift({
        url: "/local/fixture-mushroom.js",
        type: "module",
      });
    }
  }
  if (themeRoot) {
    await cp(
      resolve(themeRoot, "assets/fonts"),
      resolve(volume, "www/harborline-fonts"),
      { recursive: true },
    );
    config.lovelace.resources.push({
      url: "/local/harborline-fonts/fonts.js",
      type: "module",
    });
  }
  await writeFile(
    resolve(volume, "configuration.yaml"),
    standalone ||
      themeRoot ||
      profile ||
      embeddedGraphModule ||
      calendarProModule
      ? stringify(config)
      : baseConfig,
  );

  // Docker does not publish host ports for containers on an internal-only network.
  // Use a dedicated bridge with only the randomly assigned loopback port published.
  docker(["network", "create", "--driver", "bridge", name]);
  network = true;
  // The image init runs as root and would leave root-owned private .storage paths in the bind mount.
  // Start its HA Core runtime directly as the caller instead, with no privileged init.
  const owner =
    (process.getuid?.() ?? 1000) + ":" + (process.getgid?.() ?? 1000);
  docker([
    "run",
    "-d",
    "--rm",
    "--name",
    name,
    "--network",
    name,
    "-p",
    "127.0.0.1::8123",
    "--mount",
    "type=bind,source=" + volume + ",target=/config",
    "--user",
    owner,
    "--env",
    "HOME=/config",
    "--env",
    "PYTHONNOUSERSITE=1",
    "--entrypoint",
    "python3",
    sharedImage ?? image,
    "-P",
    "-m",
    "homeassistant",
    "--config",
    "/config",
  ]);
  container = true;
  const port = docker(["port", name, "8123/tcp"]);
  assert.match(port, /^127\.0\.0\.1:[0-9]+$/);
  console.log("Disposable HA container port published on loopback");
  const origin = "http://" + port;
  const clientId = origin + "/";
  async function request(path: string, init?: RequestInit) {
    return fetch(origin + path, {
      ...init,
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
  }
  const deadline = Date.now() + 180000;
  let ready = false;
  while (Date.now() < deadline && !ready) {
    try {
      ready = (await request("/api/onboarding")).ok;
    } catch {
      /* server is cold */
    }
    if (!ready) await delay(1000);
  }
  assert(ready, "Disposable HA startup timed out");
  console.log("Disposable HA onboarding is reachable");
  const status = (await (await request("/api/onboarding")).json()) as {
    step: string;
    done: boolean;
  }[];
  assert(
    status.some((x) => x.step === "user" && !x.done),
    "Only onboard a fresh disposable instance",
  );
  const json = (data: unknown, headers: Record<string, string> = {}) => ({
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(data),
  });
  const onboard = await request(
    "/api/onboarding/users",
    json({
      client_id: clientId,
      name: "Harborline Test",
      username: "harborline-test",
      password: randomBytes(24).toString("hex"),
      language: "en",
    }),
  );
  assert(onboard.ok, "Fresh onboarding user failed: HTTP " + onboard.status);
  const { auth_code } = (await onboard.json()) as { auth_code: string };
  const exchange = await request("/auth/token", {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: auth_code,
      client_id: clientId,
    }),
  });
  assert(exchange.ok, "Token exchange failed: HTTP " + exchange.status);
  const token = (await exchange.json()) as {
    access_token: string;
    refresh_token: string;
    expires_in: number;
  };
  const authorization = { Authorization: "Bearer " + token.access_token };
  for (const step of status.filter((x) => !x.done && x.step !== "user")) {
    const response = await request(
      "/api/onboarding/" + step.step,
      json({ client_id: clientId, redirect_uri: clientId }, authorization),
    );
    assert(
      response.ok,
      "Onboarding step " + step.step + " failed: HTTP " + response.status,
    );
  }
  if (themeRoot) {
    const result = await request(
      "/api/services/frontend/set_theme",
      json({ name: "Harborline", name_dark: "Harborline" }, authorization),
    );
    assert(
      result.ok,
      "Harborline default theme could not be selected: HTTP " + result.status,
    );
  }
  const fixtureClock = themeRoot
    ? Date.parse("2026-12-01T15:14:13Z")
    : Date.now();
  // A real local-only calendar fixture, not a synthetic /api/states entry.
  // The entity is registered by HA itself and its event API serves fictional data.
  const calendarFlow = await request(
    "/api/config/config_entries/flow",
    json({ handler: "local_calendar" }, authorization),
  );
  assert(
    calendarFlow.ok,
    "Local calendar config flow failed: HTTP " + calendarFlow.status,
  );
  const flow = (await calendarFlow.json()) as {
    flow_id?: string;
    type?: string;
  };
  assert(
    flow.flow_id && flow.type === "form",
    "Expected Local Calendar setup form",
  );
  const calendarEntry = await request(
    "/api/config/config_entries/flow/" + flow.flow_id,
    json(
      { calendar_name: demoCalendar.name, import: "create_empty" },
      authorization,
    ),
  );
  assert(
    calendarEntry.ok,
    "Create local calendar failed: HTTP " + calendarEntry.status,
  );
  assert.equal(
    ((await calendarEntry.json()) as { type: string }).type,
    "create_entry",
  );
  let calendarState = 0;
  const calendarDeadline = Date.now() + 30000;
  do {
    calendarState = (
      await request("/api/states/" + demoCalendar.entity, {
        headers: authorization,
      })
    ).status;
    if (calendarState === 200) break;
    await delay(500);
  } while (Date.now() < calendarDeadline);
  assert.equal(calendarState, 200, "Native fixture calendar not registered");
  const dates = new Set(
    [fixtureClock, Date.now()].map((value) =>
      new Date(value).toISOString().slice(0, 10),
    ),
  );
  for (const day of dates) {
    const midnight = Date.parse(day + "T00:00:00Z");
    const tomorrow = new Date(midnight + 86400000).toISOString().slice(0, 10);
    for (const event of [
      {
        summary: demoCalendar.allDaySummary,
        start_date: day,
        end_date: tomorrow,
      },
      {
        summary: demoCalendar.timedSummary,
        start_date_time: new Date(midnight + 18 * 3600000).toISOString(),
        end_date_time: new Date(midnight + 19 * 3600000).toISOString(),
      },
    ]) {
      const created = await request(
        "/api/services/calendar/create_event",
        json({ entity_id: demoCalendar.entity, ...event }, authorization),
      );
      assert(
        created.ok,
        "Create fictional calendar event failed: HTTP " + created.status,
      );
    }
    const params = new URLSearchParams({
      start: new Date(midnight).toISOString(),
      end: new Date(midnight + 86400000).toISOString(),
    });
    const retrieved = await request(
      "/api/calendars/" + demoCalendar.entity + "?" + params,
      { headers: authorization },
    );
    assert(
      retrieved.ok,
      "Fixture calendar event API failed: HTTP " + retrieved.status,
    );
    const entries = (await retrieved.json()) as Array<{ summary: string }>;
    assert.deepEqual(
      entries.map((event) => event.summary).sort(),
      [demoCalendar.allDaySummary, demoCalendar.timedSummary].sort(),
    );
  }
  console.log(
    "PASS registered local calendar with fictional all-day and timed events",
  );
  const fixtureStates = {
    ...fixtures(fixtureClock),
    ...(standalone
      ? Object.fromEntries(
          Object.entries(fixtures()).filter(([id]) =>
            id.includes("harborline_example_outdoor_"),
          ),
        )
      : {}),
    "sensor.harborline_example_sky_light": {
      state: "125",
      attributes: { unit_of_measurement: "lx" },
    },
    "sensor.harborline_example_active_alerts": {
      state: "1",
      attributes: {},
    },
    "binary_sensor.harborline_example_offline_door": {
      state: "unavailable",
      attributes: { device_class: "door" },
    },
    "sensor.harborline_example_scoreboard": {
      state: "IN",
      attributes: {
        sport: "hockey",
        team_abbr: "EXA",
        opponent_abbr: "EXB",
        team_score: 2,
        opponent_score: 1,
        clock: "5:20",
        quarter: 2,
      },
    },
  };
  for (const [entity, state] of Object.entries(fixtureStates)) {
    const response = await request(
      "/api/states/" + entity,
      json(state, authorization),
    );
    assert(
      response.ok,
      "Fixture " + entity + " failed: HTTP " + response.status,
    );
  }
  if (nativeLayout) {
    for (const [fridge, freezer] of [
      [40, 1],
      [38, -1],
      [39, 0],
    ]) {
      for (const [reading, value] of [
        ["cold_storage_temperature", fridge],
        ["freezer_temperature", freezer],
      ]) {
        const result = await request(
          "/api/states/sensor.harborline_example_" + reading,
          json(
            {
              state: String(value),
              attributes: {
                unit_of_measurement: "°F",
                state_class: "measurement",
              },
            },
            authorization,
          ),
        );
        assert(
          result.ok,
          "Synthetic refrigeration history must seed successfully",
        );
      }
      await delay(1000);
    }
  }
  if (selected === "harborline-security-timeline") {
    const opened = await request(
      "/api/states/binary_sensor.harborline_example_sample_contact",
      json(
        { state: "on", attributes: { device_class: "door" } },
        authorization,
      ),
    );
    assert(opened.ok, "Could not seed the fictional door event");
    const contact = "binary_sensor.harborline_example_sample_contact";
    const start = new Date(Date.now() - 60000).toISOString();
    const params = new URLSearchParams({ filter_entity_id: contact });
    const deadline = Date.now() + 20000;
    let recorded = false;
    while (Date.now() < deadline) {
      const response = await request(
        "/api/history/period/" + start + "?" + params,
        { headers: authorization },
      );
      if (response.ok) {
        const history = (await response.json()) as { state: string }[][];
        const states = history.flat().map(({ state }) => state);
        if (states.includes("off") && states.includes("on")) {
          recorded = true;
          break;
        }
      }
      await delay(500);
    }
    assert(recorded, "Fictional door transition did not reach native Recorder");
  }
  if (
    selected === "harborline-weather-history" ||
    selected === "harborline-weather-details" ||
    selected === "harborline-card" ||
    Boolean(embeddedGraphModule && !standalone)
  ) {
    const wind = selected === "harborline-weather-details";
    const entity = wind
      ? "sensor.harborline_example_station_wind_speed"
      : "sensor.harborline_example_station_temperature";
    const unit = wind ? "mph" : "°F";
    const changed = wind ? "12" : "67";
    const spike = await request(
      "/api/states/" + entity,
      json(
        { state: changed, attributes: { unit_of_measurement: unit } },
        authorization,
      ),
    );
    assert(spike.ok, "Could not seed fictional Station history");
    const start = new Date(Date.now() - 60000).toISOString();
    const params = new URLSearchParams({ filter_entity_id: entity });
    const deadline = Date.now() + 20000;
    let recorded = false;
    while (Date.now() < deadline) {
      const response = await request(
        "/api/history/period/" + start + "?" + params,
        { headers: authorization },
      );
      if (response.ok) {
        const history = (await response.json()) as { state: string }[][];
        const states = history.flat().map(({ state }) => state);
        if (states.includes(wind ? "8" : "66") && states.includes(changed)) {
          recorded = true;
          break;
        }
      }
      await delay(500);
    }
    assert(
      recorded,
      "Fictional station readings did not reach native Recorder",
    );
  }
  for (const [entity, label] of [
    ["sensor.harborline_example_team", "Demo hockey team"],
    ["sensor.harborline_example_editor_alerts", "Demo NWS alerts"],
  ]) {
    const response = await request(
      "/api/states/" + entity,
      json(
        {
          state: "1",
          attributes: {
            friendly_name: label,
            ...(label === "Demo NWS alerts"
              ? { Alerts: [{ Event: "Demo weather advisory" }] }
              : {}),
          },
        },
        authorization,
      ),
    );
    assert(
      response.ok,
      "Read-only editor fixture failed: HTTP " + response.status,
    );
  }
  // The HTTP onboarding endpoints can become reachable before template platforms finish setup.
  const weatherPath = "/api/states/weather.harborline_example_forecast";
  const weatherDeadline = Date.now() + 45000;
  let weatherStatus = 0;
  do {
    const result = await request(weatherPath, { headers: authorization });
    weatherStatus = result.status;
    if (result.ok) break;
    if (weatherStatus !== 404) break;
    await delay(1000);
  } while (Date.now() < weatherDeadline);
  function startupMarkers() {
    // Local synthetic startup logs are inspected in memory. Only names of known fixture
    // integrations and known config keys are printed, never full log lines or auth payloads.
    const log = spawnSync("docker", ["logs", "--tail", "100", name], {
      encoding: "utf8",
      timeout: 5000,
    });
    const markers: string[] = [];
    for (const line of (log.stderr + "\n" + log.stdout).split("\n")) {
      if (
        !/template|weather|lovelace|configuration\.yaml/.test(line) ||
        !/ERROR|WARNING|Invalid/.test(line)
      )
        continue;
      const parts = line.match(
        /\b(?:invalid config|invalid option|required key|expected|setup failed|unexpected|template|weather|lovelace|default_entity_id|forecast_hourly|forecast_daily|condition_template|humidity_template|temperature_template|resource_mode)\b/gi,
      );
      if (parts?.length) markers.push([...new Set(parts)].join(" "));
    }
    return markers.join("; ") || "none";
  }
  if (weatherStatus !== 200)
    throw new Error(
      "Fictional native weather platform was not registered: HTTP " +
        weatherStatus +
        "; startup markers: " +
        startupMarkers(),
    );
  for (const [type, wanted] of [
    ["hourly", 24],
    ["daily", 7],
  ] as const) {
    const deadline = Date.now() + 30000;
    let count: number | undefined;
    let status: number;
    do {
      const forecast = await request(
        "/api/services/weather/get_forecasts?return_response",
        json(
          {
            entity_id: "weather.harborline_example_forecast",
            type,
          },
          authorization,
        ),
      );
      status = forecast.status;
      if (!forecast.ok) break;
      const result = (await forecast.json()) as {
        service_response?: Record<string, { forecast: unknown[] }>;
      };
      count =
        result.service_response?.["weather.harborline_example_forecast"]
          ?.forecast?.length;
      if (count === wanted) break;
      await delay(1000);
    } while (Date.now() < deadline);
    if (status !== 200 || count !== wanted) {
      throw new Error(
        "Fictional " +
          type +
          " forecast incomplete: HTTP " +
          status +
          ", " +
          count +
          "/" +
          wanted +
          " rows; startup markers: " +
          startupMarkers(),
      );
    }
  }

  const cameraFixture = await request(
    "/api/states/camera.harborline_example_driveway",
    json(
      {
        state: "idle",
        attributes: { friendly_name: "Demo driveway", supported_features: 0 },
      },
      authorization,
    ),
  );
  assert(cameraFixture.ok, "Synthetic camera state was not installed");

  if (!standalone) {
    // Record real transitions only in this disposable container's fake contact.
    const contact = "binary_sensor.harborline_example_sample_contact";
    for (const state of ["on", "off"]) {
      const result = await request(
        "/api/states/" + contact,
        json(
          {
            state,
            attributes: { device_class: "door", friendly_name: "Demo contact" },
          },
          authorization,
        ),
      );
      assert(
        result.ok,
        "Fictional contact update failed: HTTP " + result.status,
      );
    }
    const query = new URLSearchParams({
      filter_entity_id: contact,
      significant_changes_only: "0",
    });
    const history =
      "/api/history/period/" +
      new Date(Date.now() - 600000).toISOString() +
      "?" +
      query;
    const deadline = Date.now() + 20000;
    let rows: string[] = [];
    let historyStatus = 0;
    do {
      const response = await request(history, { headers: authorization });
      historyStatus = response.status;
      if (response.ok) {
        const result = (await response.json()) as { state?: string }[][];
        rows = result.flat().map((row) => row.state ?? "");
        if (rows.slice(-3).join(",") === "off,on,off") break;
      }
      await delay(400);
    } while (Date.now() < deadline);
    assert.deepEqual(
      rows.slice(-3),
      ["off", "on", "off"],
      "Disposable contact history was not recorded (HTTP " +
        historyStatus +
        ")",
    );
    console.log("PASS actual Recorder history for the fictional contact");
  }
  console.log(
    "Disposable HA onboarding, fictional states and forecast check passed",
  );
  const storage = resolve(run, "playwright.json");
  const frontendToken = {
    ...token,
    expires: Date.now() + token.expires_in * 1000,
    hassUrl: origin,
    clientId,
  };
  await writeFile(
    storage,
    JSON.stringify({
      cookies: [],
      origins: [
        {
          origin,
          localStorage: [
            { name: "hassTokens", value: JSON.stringify(frontendToken) },
          ],
        },
      ],
    }),
    { mode: 0o600 },
  );
  const browserEnv = {
    ...process.env,
    HARBORLINE_STORAGE: storage,
    HARBORLINE_TEST_ORIGIN: origin,
    HARBORLINE_TEST_ROUTE: route,
    HARBORLINE_NATIVE_NAVIGATION: "1",
    HARBORLINE_NATIVE_COMPOSITION: nativeCompositionViews.length ? "1" : "0",
    HARBORLINE_DISPOSABLE_HA: "1",
  };
  if (profile) {
    await runCheck(profile.verifier, browserEnv);
  } else if (headerProof) {
    await runCheck("tests/ha-header-theme-proof.ts", browserEnv);
  } else if (standalone) {
    await runCheck("tests/ha-standalone-card.ts", browserEnv);
  } else {
    if (runsBrowser(suite)) await runCheck("tests/browser.ts", browserEnv);
    if (runsEditors(suite) || runsDevices(suite))
      await mkdir(resolve(root, ".local/render-proof"), { recursive: true });
    if (runsEditors(suite))
      await runCheck("tests/ha-camera-editor.ts", browserEnv);
    if (runsDevices(suite)) {
      // Keep registry fixture devices out of the legacy entity-only editor tests.
      for (const [entity, state] of Object.entries(fixtureDeviceStates)) {
        const response = await request(
          "/api/states/" + entity,
          json(state, authorization),
        );
        assert(
          response.ok,
          "Fictional device state failed: HTTP " + response.status,
        );
      }
      await runCheck("tests/ha-device-editor.ts", browserEnv);
    }
  }
} finally {
  cleanup();
}
