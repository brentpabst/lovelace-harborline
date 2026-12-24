import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Browser, BrowserContext, Page } from "playwright";
import {
  editorFormBatches,
  expectedEditorFormProof,
} from "./editor-form-cases.ts";
import { prepareEditorFormBatch } from "./ha-all-editor-forms.ts";

/** Mutation policy for fresh editor worker contexts. They may save only their
 * own Lovelace config, create only their route during serial setup, and never
 * call a hardware service or modify a shared registry/user setting. */
export function permitsEditorWorkerMessage(
  message: { type?: unknown; url_path?: unknown },
  route: string,
  creating: boolean,
) {
  if (typeof message.type !== "string") return false;
  if (message.type === "lovelace/config/save")
    return message.url_path === route;
  if (message.type === "lovelace/dashboards/create")
    return creating && message.url_path === route;
  if (message.type === "call_service") return false;
  // Fail closed for unknown commands in namespaces that can mutate a shared
  // registry or account configuration. The two permitted writes are above.
  if (/^(config|config_entries|frontend|lovelace)\//.test(message.type)) {
    if (["lovelace/config", "lovelace/resources"].includes(message.type))
      return true;
    const operation = message.type.split("/").at(-1) ?? "";
    return /^(get|list|info|subscribe)(?:_|$)/.test(operation);
  }
  // HA trigger subscriptions monitor state without running service actions.
  if (message.type === "subscribe_trigger") return true;
  return !/(?:^|[/_])(?:create|delete|update|remove|save|set|add|reset|move|rename|import|enable|disable|call|toggle|trigger|reload|dismiss|configure|execute|revoke|write)(?:$|[/_])/.test(
    message.type,
  );
}

/** A forecast read is a response-only HA service transported via POST.
 * The pinned Core weather service returns forecast rows, not a device action.
 * Only the disposable fixture's exact daily/hourly requests are permitted.
 * https://github.com/home-assistant/core/blob/2026.12.3/homeassistant/components/weather/services.py
 */
export function permitsEditorWorkerRequest(
  method: string,
  url: URL,
  body: string | null,
) {
  if (url.pathname === "/api/services/weather/get_forecasts") {
    if (method !== "POST" || url.search !== "?return_response" || !body)
      return false;
    try {
      const data: unknown = JSON.parse(body);
      if (typeof data !== "object" || data === null || Array.isArray(data))
        return false;
      const fields = data as Record<string, unknown>;
      return (
        Object.keys(fields).length === 2 &&
        Object.hasOwn(fields, "entity_id") &&
        Object.hasOwn(fields, "type") &&
        fields.entity_id === "weather.harborline_example_forecast" &&
        (fields.type === "daily" || fields.type === "hourly")
      );
    } catch {
      return false;
    }
  }
  if (url.pathname.startsWith("/api/services/")) return false;
  if (method === "POST" && url.pathname === "/auth/token") return true;
  return method === "GET" || method === "HEAD";
}

export async function verifyParallelEditorForms(
  browser: Browser,
  storage: string,
  origin: URL,
) {
  assert(process.env.HARBORLINE_DISPOSABLE_HA === "1");
  assert(origin.protocol === "http:" && origin.hostname === "127.0.0.1");
  const batches = editorFormBatches(2);
  const contexts: BrowserContext[] = [];
  const workers: Array<{
    page: Page;
    route: string;
    denied: string[];
    prepared: Awaited<ReturnType<typeof prepareEditorFormBatch>>;
  }> = [];
  try {
    // Serialize route creation and initial config saves (dashboard registry).
    // Independent browser contexts also isolate frontend custom-element
    // registries, caches, edit mode and local preferences.
    for (const batch of batches) {
      const denied: string[] = [];
      let creating = true;
      const context = await browser.newContext({ storageState: storage });
      contexts.push(context);
      await context.route("**/*", (request) => {
        const req = request.request();
        const url = new URL(req.url());
        if (url.origin !== origin.origin) return request.abort();
        if (!permitsEditorWorkerRequest(req.method(), url, req.postData())) {
          // Never put request queries, credentials, headers, or bodies in artifacts/logs.
          denied.push("HTTP mutation " + req.method() + " " + url.pathname);
          return request.abort();
        }
        return request.continue();
      });
      const page = await context.newPage();
      page.setDefaultTimeout(30_000);
      await page.routeWebSocket("**/*", (socket) => {
        if (new URL(socket.url()).host !== origin.host) {
          socket.close();
          return;
        }
        const server = socket.connectToServer();
        socket.onMessage((message) => {
          if (typeof message !== "string") {
            denied.push("Non-text WebSocket message");
            return;
          }
          try {
            const parsed = JSON.parse(message);
            if (!permitsEditorWorkerMessage(parsed, batch.route, creating)) {
              denied.push(String(parsed.type));
              return;
            }
          } catch {
            denied.push("Malformed WebSocket message");
            return;
          }
          server.send(message);
        });
      });
      await page.goto(new URL("/lovelace-harborline/home", origin).href);
      await page.waitForFunction(() =>
        Boolean(
          customElements.get("harborline-security-cameras") &&
          (
            document.querySelector("home-assistant") as
              (HTMLElement & { hass?: object }) | null
          )?.hass,
        ),
      );
      const prepared = await prepareEditorFormBatch(page, origin, batch);
      creating = false;
      assert.deepEqual(denied, [], "Unexpected editor setup mutations");
      workers.push({ page, route: batch.route, denied, prepared });
    }
    // No registry creation, account theme switching, or shared dashboard writes
    // during concurrency. The two workers edit different HA storage routes.
    const started = Date.now();
    const results = await Promise.allSettled(
      workers.map(async ({ route, page, prepared }) => {
        try {
          return await prepared.run();
        } catch (error) {
          await page
            .screenshot({
              path: resolve(".local/render-proof/" + route + "-failure.png"),
            })
            .catch(() => undefined);
          throw error;
        }
      }),
    );
    const completed = results.map((result) => {
      if (result.status === "rejected") throw result.reason;
      return result.value;
    });
    // Independently re-read both actual saved HA dashboards after all edits;
    // each must contain precisely its own global case indexes and authored config.
    for (const worker of workers) {
      await worker.prepared.verifyPersisted();
      assert.deepEqual(
        worker.denied,
        [],
        "Editor worker attempted shared mutation",
      );
    }
    // Close both contexts before certifying no blocked mutations. This also
    // prevents a lingering page from interacting with the later theme picker.
    await Promise.all(contexts.map((context) => context.close()));
    contexts.length = 0;
    for (const worker of workers)
      assert.deepEqual(
        worker.denied,
        [],
        "Editor worker attempted shared mutation",
      );
    const proof = { workers: 2, batches: completed };
    assert.deepEqual(proof, expectedEditorFormProof(2));
    await writeFile(
      resolve(".local/render-proof/editor-form-results.json"),
      JSON.stringify(proof, null, 2),
    );
    console.log(
      "PASS all native editor variants",
      completed.reduce((n, batch) => n + batch.completed.length, 0),
      "two isolated contexts seconds",
      (Date.now() - started) / 1000,
    );
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
}
