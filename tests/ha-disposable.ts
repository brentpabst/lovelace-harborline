/**
 * Build, boot and exercise a one-use real HA Container using fictional bindings.
 * Run from the repository root with Node >=22.18, Docker and Playwright Chromium.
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
  rm,
  writeFile,
} from "node:fs/promises";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { parse, stringify } from "yaml";
import { configuration, fixtures, image, route } from "./ha-fixtures.ts";
import { checkoutDemo, resolveExample } from "../scripts/release-model.ts";

const root = process.cwd();
const profile = process.env.HARBORLINE_INSTALL_PROFILE ?? "cards";
assert(
  ["cards", "theme", "upgrade"].includes(profile),
  "Unknown install profile",
);
const themePath = process.env.HARBORLINE_VERIFY_THEME;
const baseline = process.env.HARBORLINE_VERIFY_BASELINE;
if (profile !== "cards")
  assert(themePath, "A local theme YAML file is required");
if (profile === "upgrade")
  assert(baseline, "A verified v0.0.2 ZIP extraction is required");
const themes = themePath
  ? (parse(await readFile(themePath, "utf8")) as Record<string, unknown>)
  : {};
if (profile !== "cards") assert(Object.hasOwn(themes, "Harborline"));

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
function runCheck(env: NodeJS.ProcessEnv) {
  return new Promise<void>((resolveRun, rejectRun) => {
    const child = spawn(process.execPath, ["tests/browser.ts"], {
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
  docker(["pull", image], 600000);
  await mkdir(resolve(volume, "www"), { recursive: true });
  const installed = resolve(volume, "www/harborline");
  const candidate = resolve(root, "dist");
  if (profile !== "theme") {
    await cp(
      profile === "upgrade" && baseline ? baseline : candidate,
      installed,
      { recursive: true },
    );
  }
  const exportedDashboard = resolveExample(
    checkoutDemo(),
    "/local/harborline/assets",
  );
  assert(
    Array.isArray(exportedDashboard.views),
    "Missing dashboard views in public example",
  );
  assert(
    !JSON.stringify(exportedDashboard).includes('"$binding"'),
    "Unresolved fixture card binding",
  );
  await writeFile(
    resolve(volume, "harborline.json"),
    JSON.stringify(
      profile === "upgrade"
        ? {
            ...exportedDashboard,
            views: exportedDashboard.views.map((view) => {
              assert(view && typeof view === "object" && !Array.isArray(view));
              return { ...view, theme: "Harborline" };
            }),
          }
        : exportedDashboard,
    ),
  );
  const config = parse(configuration(themes)) as Record<string, unknown>;
  if (profile === "theme") delete config.lovelace;
  await writeFile(resolve(volume, "configuration.yaml"), stringify(config));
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
    image,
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
  async function verifyLoadedTheme(expected: boolean) {
    const themeResult = await new Promise<{ themes?: Record<string, unknown> }>(
      (accept, reject) => {
        const socket = new WebSocket(
          origin.replace(/^http:/, "ws:") + "/api/websocket",
        );
        const timeout = setTimeout(() => {
          socket.close();
          reject(Error("HA theme request timed out"));
        }, 15000);
        const finish = (
          error?: Error,
          result?: { themes?: Record<string, unknown> },
        ) => {
          clearTimeout(timeout);
          socket.close();
          if (error) reject(error);
          else accept(result ?? {});
        };
        socket.addEventListener("error", () =>
          finish(Error("HA theme WebSocket failed")),
        );
        socket.addEventListener("message", (event) => {
          const msg = JSON.parse(String(event.data));
          if (msg.type === "auth_required")
            socket.send(
              JSON.stringify({
                type: "auth",
                access_token: token.access_token,
              }),
            );
          if (msg.type === "auth_ok")
            socket.send(JSON.stringify({ id: 1, type: "frontend/get_themes" }));
          if (msg.type === "auth_invalid")
            finish(Error("Synthetic HA theme auth rejected"));
          if (msg.id === 1) {
            if (msg.success) finish(undefined, msg.result);
            else
              finish(Error("Home Assistant did not return its theme registry"));
          }
        });
      },
    );
    assert.equal(
      Object.hasOwn(themeResult.themes ?? {}, "Harborline"),
      expected,
    );
  }
  if (profile === "theme") {
    await verifyLoadedTheme(true);
    assert.equal(
      (await request("/local/harborline/harborline.js")).status,
      404,
    );
    console.log(
      "PASS theme-only: HA registered Harborline without Cards installed",
    );
  } else {
    await verifyLoadedTheme(profile === "upgrade");
    for (const [entity, state] of Object.entries(fixtures())) {
      const response = await request(
        "/api/states/" + entity,
        json(state, authorization),
      );
      assert(
        response.ok,
        "Fixture " + entity + " failed: HTTP " + response.status,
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
    const runBrowser = () =>
      runCheck({
        ...process.env,
        HARBORLINE_STORAGE: storage,
        HARBORLINE_TEST_ORIGIN: origin,
        HARBORLINE_TEST_ROUTE: route,
        HARBORLINE_NATIVE_NAVIGATION: "1",
      });
    await runBrowser();
    console.log(
      profile === "upgrade"
        ? "PASS v0.0.2 baseline in the existing HA instance"
        : "PASS cards-only on default HA theme",
    );
    if (profile === "upgrade") {
      await rm(installed, { recursive: true, force: true });
      await cp(candidate, installed, { recursive: true });
      await verifyLoadedTheme(true);
      await runBrowser();
      console.log(
        "PASS v0.0.2 to candidate update without altering HA config or installed theme",
      );
    }
  }
} finally {
  cleanup();
}
