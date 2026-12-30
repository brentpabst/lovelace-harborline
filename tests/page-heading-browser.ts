import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "node:http";
import { unzipSync } from "fflate";
import { chromium } from "playwright";
import type { LovelaceCard } from "../src/types.js";
import {
  verifyHeaderStatusAlignment,
  statusBaselineGeometry,
} from "./header-status-alignment-proof.ts";
import { verifySharedPageTitleBoxes } from "./header-page-title-alignment-proof.ts";
import {
  readTitleRowPeerGeometry,
  verifyTitleRowPeers,
} from "./header-title-row-peer-proof.ts";

const zipArg = process.argv[2];
const archive = zipArg ? unzipSync(await readFile(zipArg)) : undefined;
const fixture = `<!doctype html>
<html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body>
<main id="view"></main>
<script type="module">
  import "/dist/ui/page-heading.mjs";
  const view = document.querySelector("#view");
  const created = [];
  class FixtureCard extends HTMLElement {
    setConfig(config) {
      this.config = config;
      const button = document.createElement("button");
      button.textContent = config.name || config.entity;
      if(config.fixture_height)button.style.height=config.fixture_height+"px";
      button.addEventListener("click", () => {
        this.dataset.activated = "true";
        if (config.tap_action?.action === "navigate") {
          history.pushState(null, "", config.tap_action.navigation_path);
          window.dispatchEvent(new CustomEvent("location-changed"));
        }
      });
      this.replaceChildren(button);
    }
  }
  class FixtureTile extends FixtureCard {}
  class FixtureButton extends FixtureCard {}
  class FixtureCustom extends FixtureCard {}
  class FixtureMarkdown extends FixtureCard {}
  for (const [type, definition] of [
    ["hui-tile-card", FixtureTile],
    ["hui-button-card", FixtureButton],
  ]) customElements.define(type, definition);
  if (location.pathname === "/installed")
    customElements.define("mushroom-entity-card", FixtureCustom);
  window.loadCardHelpers = async () => ({
    createCardElement(config) {
      const tag = config.type === "invalid" || config.entity === "sensor.invalid"
        ? "hui-error-card"
        : config.type.replace(/^custom:/, "") === "mushroom-entity-card"
          ? "mushroom-entity-card"
          : "hui-" + config.type + "-card";
      const child = document.createElement(tag);
      child.setConfig?.(config);
      created.push(child);
      return child;
    },
  });

  const header = (config) => {
    const el = document.createElement("harborline-header");
    el.setConfig(config);
    el.hass = { config: { time_zone: "Pacific/Honolulu" }, states: {} };
    view.append(el);
    return el;
  };
  const plain = header({ title: "The same heading" });
  const optional = header({
    title: "Controls",
    subtitle: "Conditions",
    slots: {
      status: { type: "custom:mushroom-entity-card", entity: "sensor.fixture_custom" },
      actions: { type: "button", name: "Inspect", tap_action: { action: "more-info" } },
    },
    fallbacks: location.pathname === "/fallback" ? {
      status: {
        card: { type: "tile", name: "Native fallback", entity: "sensor.fixture_fallback" },
      }
    } : { status: { label: "Reading unavailable" } },
  });
  if (location.pathname === "/status-alignment") {
    const dark=matchMedia("(prefers-color-scheme:dark)").matches;
    document.body.style.background=dark?"#1b283a":"#fffdfa";
    document.body.style.setProperty("--primary-text-color",dark?"#f5f3ee":"#17263a");
    document.body.style.setProperty("--secondary-text-color",dark?"#b6c3d3":"#455566");
    const config={title:"Weather",status_items:[
      {entity:"binary_sensor.fixture_station",presentation:"binary", label:"Online", on_label:""},
      {entity:"sensor.fixture_battery",precision:0,suffix:"battery",icon:"mdi:battery"}
    ],slots:{status:{type:"tile",name:"Native status",entity:"sensor.fixture_temp"},actions:{type:"button",name:"Inspect"}}};
    for(const [id,alignment,clock] of [["default",undefined,false],["center","center",false],["baseline","baseline",false],["clock-center","center",true],["clock-baseline","baseline",true],["tall-center","center",false],["tall-baseline","baseline",false],["no-slot-center","center",false],["no-slot-baseline","baseline",false]]){
      const slots=id.startsWith("no-slot")?undefined:id.startsWith("tall")?{status:{...config.slots.status,fixture_height:170},actions:config.slots.actions}:config.slots;
      const el=header({...config,slots,status_alignment:alignment,...(clock?{clock:{greeting:false,eyebrow:"Weather station"}}:{})});
      el.dataset.alignmentFixture=id;
      el.style.setProperty("--harborline-font-display","Georgia, serif");
      el.hass={config:{time_zone:"UTC"},states:{"binary_sensor.fixture_station":{state:"on",attributes:{}},"sensor.fixture_battery":{state:"57.0",attributes:{unit_of_measurement:"%"}}}};
    }
  }
  if (location.pathname.startsWith("/status-colors-")) {
    const harborline=location.pathname.endsWith("harborline");
    const dark=matchMedia("(prefers-color-scheme:dark)").matches;
    const canvas=harborline?(dark?"#111a29":"#f5f2ea"):(dark?"#121212":"#ffffff");
    const muted=harborline?(dark?"#bfcee0":"#4b5c74"):(dark?"#bdbdbd":"#616161");
    document.body.style.background=canvas;
    document.body.style.setProperty("--primary-text-color",dark?"#f5f3ee":"#17263a");
    document.body.style.setProperty("--secondary-text-color",muted);
    document.body.style.setProperty("--success-color","#43a047");
    document.body.style.setProperty("--warning-color","#ffa726");
    if(harborline) {
      document.body.style.setProperty("--harborline-good",dark?"#a5debc":"#24664d");
      document.body.style.setProperty("--harborline-caution",dark?"#ffb09b":"#9a3d27");
    }
    const items=["on","off","unknown","unavailable"].flatMap(state=>[
      {entity:"binary_sensor.fixture_"+state,presentation:"binary",label:"Opt-in "+state,color_state:true},
      {entity:"binary_sensor.fixture_"+state,presentation:"binary",label:"Default "+state}
    ]);
    const el=header({title:"Color roles",status_alignment:"baseline",status_items:[...items,{entity:"sensor.fixture_value",suffix:"battery",precision:0,color_state:true}]});
    el.dataset.colorFixture="";
    el.hass={themes:{darkMode:dark},states:{...Object.fromEntries(["on","off","unknown","unavailable"].map(state=>["binary_sensor.fixture_"+state,{state,attributes:{}}])),"sensor.fixture_value":{state:"57.0",attributes:{unit_of_measurement:"%"}}}};
  }
  if (location.pathname === "/conditional-status") {
    const el=header({title:"Conditional status",status_alignment:"baseline",status_items:[{entity:"binary_sensor.fixture_station",presentation:"binary",label:"Station",off_label:"offline",show_when:"off"}]});
    el.hass={states:{"binary_sensor.fixture_station":{state:"on",attributes:{}}}};
  }
  if (location.pathname === "/inline-status") {
    const heading = header({
      title: "Example conditions",
      status_items: [
        { entity: "binary_sensor.fixture_station", presentation: "binary", label: "Station", on_label: "online", off_label: "offline", color_state: true },
        { entity: "binary_sensor.fixture_default", presentation: "binary", label: "Default" },
        { entity: "sensor.fixture_battery", presentation: "value", icon: "mdi:battery", label: "Battery" },
        { entity: "sensor.fixture_formatted", presentation: "value", precision: 0, suffix:"battery" },
      ],
      slots: {status: {type: "tile", name: "Native fallback", entity: "sensor.fixture_temp"}},
      drawer: {id: "example-inline", title: "Readings", trigger_label: "Read details", trigger_style: "inline", icon: "mdi:white-balance-sunny", card: {type: "button", name: "Nested action"}}
    });
    heading.style.setProperty("--success-color","#16833a");
    heading.style.setProperty("--warning-color","#a96500");
    heading.style.setProperty("--secondary-text-color","#455566");
    heading.hass = { states: {
      "binary_sensor.fixture_station": {state: "on", attributes: {}},
      "binary_sensor.fixture_default": {state: "on", attributes: {}},
      "sensor.fixture_battery": {state: "57.0", attributes: {unit_of_measurement: "%"}},
      "sensor.fixture_formatted": {state: "57.0", attributes: {unit_of_measurement: "%"}},
    }};
  }
  if (location.pathname === "/activity-missing") {
    const activity = {
      type: "custom:harborline-security-timeline",
      sources: [{ entity: "binary_sensor.fixture_contact", role: "door" }],
    };
    header({ title: "Activity absent", slots: { actions: activity } });
    header({
      title: "Activity fallback",
      slots: { actions: activity },
      fallbacks: {
        actions: { card: { type: "button", name: "Native action fallback" } },
      },
    });
  }
  if (location.pathname === "/delayed-drawer") {
    header({ title: "Delayed heading", drawer: { id: "delayed", title: "Delayed details", trigger_label: "Read details", icon: "mdi:white-balance-sunny", card: { type: "markdown", name: "Delayed Markdown" } } });
    window.finishMarkdown = () => customElements.define("hui-markdown-card", FixtureMarkdown);
  }
  if (location.pathname === "/title-alignment") {
    if (!customElements.get("harborline-security-timeline")) {
      customElements.define(
        "harborline-security-timeline",
        class HarborlineSecurityTimelineStub extends HTMLElement {},
      );
    }
    const title = "Harborline tab title";
    const base = { title };
    const hass = {
      config: { time_zone: "Pacific/Honolulu" },
      states: {
        "sun.fixture": {
          state: "above_horizon",
          attributes: {
            next_rising: "2026-12-31T12:00:00+00:00",
            next_setting: "2026-12-31T23:00:00+00:00",
          },
        },
        "binary_sensor.fixture_station": { state: "on", attributes: {} },
        "sensor.fixture_battery": {
          state: "57.0",
          attributes: { unit_of_measurement: "%" },
        },
        "binary_sensor.fixture_contact": { state: "off", attributes: {} },
      },
      themes: { darkMode: matchMedia("(prefers-color-scheme:dark)").matches },
    };
    const variants = [
      ["plain", {}],
      ["slotted", {
        sections_style: "even-gutters",
        slots: {
          status: { type: "tile", name: "Station", entity: "sensor.fixture_temp" },
          actions: { type: "button", name: "Inspect", tap_action: { action: "more-info" } },
        },
      }],
      ["security-row", {
        status_items: [
          { entity: "binary_sensor.fixture_station", presentation: "binary", label: "Station", on_label: "online" },
          { entity: "sensor.fixture_battery", presentation: "value", precision: 0, suffix: "battery" },
        ],
        slots: {
          actions: { type: "button", name: "Inspect", tap_action: { action: "more-info" } },
        },
      }],
      ["tall-slotted", {
        slots: {
          status: { type: "tile", name: "Tall status", entity: "sensor.fixture_temp", fixture_height: 170 },
          actions: { type: "button", name: "Inspect", tap_action: { action: "more-info" } },
        },
      }],
      ["activity", {
        slots: {
          actions: {
            type: "custom:harborline-security-timeline",
            sources: [{ entity: "binary_sensor.fixture_contact", role: "door" }],
          },
        },
      }],
      ["rich-eyebrow", {
        clock: { greeting: false, eyebrow: "Fixture overview" },
      }],
      ["rich-greeting", {
        clock: { greeting: true, sun_entity: "sun.fixture" },
      }],
      ["rich-full", {
        clock: { greeting: true, eyebrow: "Fixture overview", sun_entity: "sun.fixture" },
        status_items: [
          { entity: "binary_sensor.fixture_station", presentation: "binary", label: "Station", on_label: "online" },
          { entity: "sensor.fixture_battery", presentation: "value", precision: 0, suffix: "battery" },
        ],
        slots: {
          status: { type: "tile", name: "Nested status", entity: "sensor.fixture_temp" },
          actions: { type: "button", name: "Inspect", tap_action: { action: "more-info" } },
        },
        drawer: {
          id: "fixture-title-drawer",
          title: "Fixture details",
          trigger_label: "Read details",
          trigger_style: "inline",
          icon: "mdi:white-balance-sunny",
          card: { type: "button", name: "Nested action" },
        },
      }],
    ];
    for (const [id, extra] of variants) {
      const el = header({ ...base, ...extra });
      el.dataset.titleAlignmentFixture = id;
      el.hass = hass;
    }
    const themeScope = document.createElement("div");
    themeScope.style.setProperty(
      "--harborline-page-heading-padding-inline-start",
      "28px",
    );
    themeScope.style.setProperty(
      "--harborline-page-heading-padding-inline-end",
      "22px",
    );
    themeScope.style.setProperty(
      "--harborline-page-heading-eyebrow-font-size",
      "15px",
    );
    themeScope.style.setProperty(
      "--harborline-page-heading-eyebrow-line-height",
      "1.25",
    );
    themeScope.style.setProperty(
      "--harborline-page-heading-eyebrow-row-gap",
      "8px",
    );
    view.append(themeScope);
    const themed = header({ title });
    themed.dataset.titleAlignmentFixture = "theme-override";
    themed.hass = hass;
    themeScope.append(themed);
  }
  if (location.pathname === "/title-alignment-narrow") {
    const hass = {
      config: { time_zone: "Pacific/Honolulu" },
      states: {
        "sun.fixture": {
          state: "above_horizon",
          attributes: {
            next_rising: "2026-12-31T12:00:00+00:00",
            next_setting: "2026-12-31T23:00:00+00:00",
          },
        },
      },
    };
    for (const width of [340, 650]) {
      const column = document.createElement("div");
      column.style.width = width + "px";
      column.dataset.narrowColumn = String(width);
      view.append(column);
      for (const kind of ["plain", "rich-greeting"]) {
        const el = header({
          title: "Harborline tab title",
          ...(kind === "rich-greeting"
            ? { clock: { greeting: true, sun_entity: "sun.fixture" } }
            : {}),
        });
        el.dataset.titleAlignmentNarrow = kind;
        el.dataset.narrowWidth = String(width);
        el.hass = hass;
        column.append(el);
      }
    }
  }
  if (location.pathname === "/configured-drawer") {
    header({
      title: "First owner",
      slots: { actions: { type: "button", name: "Native details", tap_action: { action: "navigate", navigation_path: "#fictional-drawer" } } },
      drawer: { id: "fictional-drawer", title: "Configured detail", card: { type: "button", name: "Nested action" } },
    });
    header({
      title: "Duplicate owner",
      drawer: { id: "fictional-drawer", title: "Duplicate detail", trigger_label: "Duplicate trigger", card: { type: "custom:absent-example" } },
    });
  }
  window.fixture = { plain, optional, created };
</script>
</body></html>`;

const server = createServer(async (request, response) => {
  const path = request.url ?? "/";
  if (path.startsWith("/dist/")) {
    try {
      const file = path.slice(6);
      const bytes = archive
        ? Object.hasOwn(archive, file) && archive[file]
        : await readFile(new URL(".." + path, import.meta.url));
      if (!bytes) {
        response.writeHead(404).end();
        return;
      }
      response.writeHead(200, {
        "Content-Type": path.endsWith(".css") ? "text/css" : "text/javascript",
      });
      response.end(bytes);
    } catch {
      response.writeHead(404).end();
    }
    return;
  }
  response.writeHead(200, { "Content-Type": "text/html" });
  response.end(fixture);
});

await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
try {
  const address = server.address();
  assert(address && typeof address !== "string");
  const browser = await chromium.launch({
    executablePath:
      process.env.HARBORLINE_CHROMIUM_PATH || process.env.HARBORLINE_CHROMIUM,
    args: ["--no-sandbox"],
  });
  try {
    for (const viewport of [
      { width: 390, height: 840 },
      { width: 768, height: 900 },
      { width: 1363, height: 900 },
      { width: 1440, height: 900 },
    ])
      for (const colorScheme of ["dark", "light"] as const) {
        const page = await browser.newPage({
          viewport,
          colorScheme,
          hasTouch: viewport.width === 390,
        });
        const failed: string[] = [];
        page.on("pageerror", (error) => failed.push(error.message));
        page.on("response", (response) => {
          if (response.status() >= 400) failed.push(response.url());
        });
        for (const route of ["installed", "fallback", "absent"]) {
          await page.goto(`http://127.0.0.1:${address.port}/${route}`);
          const [plain, optional] = await page
            .locator("harborline-header")
            .all();
          assert.equal(
            await plain.locator("h1").textContent(),
            "The same heading",
          );
          assert.equal(
            await plain.locator("[data-heading-slot]:visible").count(),
            0,
          );
          assert.equal(await optional.locator("h1").textContent(), "Controls");
          const status = optional.locator('[data-heading-slot="status"]');
          await status.waitFor({ state: "visible" });
          if (route === "installed") {
            assert.equal(
              await status.locator("mushroom-entity-card").count(),
              1,
            );
          } else if (route === "fallback") {
            assert.equal(await status.locator("hui-tile-card").count(), 1);
            assert.equal(
              await status
                .getByRole("button", { name: "Native fallback" })
                .count(),
              1,
            );
          } else {
            assert.equal(await status.locator("button").count(), 0);
            assert.equal(await status.textContent(), "Reading unavailable");
          }
          assert.equal(
            await page.evaluate(() => !!customElements.get("harborline-page")),
            false,
          );
          assert.equal(
            await page.evaluate(
              () => document.documentElement.scrollWidth > innerWidth,
            ),
            false,
          );

          const action = optional.getByRole("button", { name: "Inspect" });
          await action.waitFor({ state: "visible" });
          await page.keyboard.press("Tab");
          if (route !== "absent") await page.keyboard.press("Tab");
          assert.equal(
            await action.evaluate((el) => el.matches(":focus")),
            true,
          );
          await page.keyboard.press("Enter");
          assert.equal(
            await optional
              .locator("hui-button-card")
              .getAttribute("data-activated"),
            "true",
          );

          await optional.evaluate((element) => {
            const header = element as HTMLElement & {
              setConfig(config: object): void;
            };
            header.setConfig({
              title: "Renamed",
              slots: { status: { type: "tile", entity: "sensor.invalid" } },
            });
          });
          await status.waitFor({ state: "visible" });
          assert.equal(await status.textContent(), "Status unavailable");
          assert.equal(
            await optional.locator('[data-heading-slot="actions"]').isHidden(),
            true,
          );
          assert.equal(
            await plain.locator("h1").textContent(),
            "The same heading",
          );
        }
        await page.goto(`http://127.0.0.1:${address.port}/title-alignment`);
        const titleBoxes = await page
          .locator("harborline-header[data-title-alignment-fixture]")
          .evaluateAll((elements) =>
            elements.map((host) => {
              const frame = host.shadowRoot?.querySelector(
                ".harborline-page-heading",
              );
              const title = frame?.querySelector("h1");
              if (!frame || !title)
                throw new Error("missing page heading title");
              const frameRect = frame.getBoundingClientRect();
              const titleRect = title.getBoundingClientRect();
              return {
                id: host.dataset.titleAlignmentFixture ?? "",
                insetInlineStart: titleRect.left - frameRect.left,
                offsetBlockStart: titleRect.top - frameRect.top,
              };
            }),
          );
        const byId = (id: string) => titleBoxes.find((box) => box.id === id)!;
        if (viewport.width >= 701) {
          const desktopPeers = titleBoxes.filter(
            (box) => box.id !== "theme-override" && !box.id.startsWith("rich-"),
          );
          verifySharedPageTitleBoxes(
            desktopPeers.map(({ insetInlineStart, offsetBlockStart }) => ({
              insetInlineStart,
              offsetBlockStart,
            })),
            `shared-page-title@${viewport.width}/${colorScheme}`,
          );
          assert.ok(
            desktopPeers.every(
              (box) => Math.abs(box.insetInlineStart - 20) <= 1,
            ),
            "Desktop title inset uses theme padding-inline-start: " +
              JSON.stringify(desktopPeers),
          );
          assert.ok(
            Math.abs(byId("theme-override").insetInlineStart - 28) <= 1,
            "Ancestor theme padding must change title inset: " +
              JSON.stringify(byId("theme-override")),
          );
          assert.ok(
            byId("theme-override").offsetBlockStart -
              byId("plain").offsetBlockStart >=
              4,
            "Ancestor eyebrow tokens must change desktop title block offset: " +
              JSON.stringify({
                plain: byId("plain"),
                themed: byId("theme-override"),
              }),
          );
          assert.ok(
            Math.abs(
              byId("tall-slotted").offsetBlockStart -
                byId("plain").offsetBlockStart,
            ) <= 1,
            "Tall nested status must not shift the title row: " +
              JSON.stringify({
                plain: byId("plain"),
                tall: byId("tall-slotted"),
              }),
          );
          await page
            .locator(
              'harborline-header[data-title-alignment-fixture="rich-full"]',
            )
            .getByRole("button", { name: "Read details" })
            .waitFor({ state: "visible" });
          assert.equal(
            await page
              .locator(
                'harborline-header[data-title-alignment-fixture="activity"]',
              )
              .locator(".activity-trigger")
              .count(),
            1,
            "Activity launcher renders beside the aligned title",
          );
          for (const id of ["slotted", "security-row", "activity"]) {
            const peerGeometry = await readTitleRowPeerGeometry(
              page.locator(
                `harborline-header[data-title-alignment-fixture="${id}"]`,
              ),
            );
            verifyTitleRowPeers(
              peerGeometry,
              `title-row-${id}@${viewport.width}/${colorScheme}`,
            );
          }
          const tallPeers = await readTitleRowPeerGeometry(
            page.locator(
              'harborline-header[data-title-alignment-fixture="tall-slotted"]',
            ),
          );
          verifyTitleRowPeers(
            tallPeers,
            `title-row-tall-slotted@${viewport.width}/${colorScheme}`,
          );
        } else {
          assert.ok(
            Math.abs(byId("plain").insetInlineStart - 6) <= 1,
            "Mobile plain title keeps the prior 6px inset: " +
              JSON.stringify(byId("plain")),
          );
          assert.ok(
            Math.abs(byId("rich-greeting").insetInlineStart - 14) <= 1,
            "Mobile rich clock keeps the prior 14px inset: " +
              JSON.stringify(byId("rich-greeting")),
          );
          assert.ok(
            Math.abs(
              byId("plain").insetInlineStart -
                byId("rich-greeting").insetInlineStart,
            ) > 2,
            "Mobile plain and clock insets remain intentionally distinct",
          );
          assert.ok(
            Math.abs(byId("plain").offsetBlockStart) <= 1,
            "Mobile plain title keeps prior block-start offset: " +
              JSON.stringify(byId("plain")),
          );
          assert.ok(
            Math.abs(byId("rich-greeting").offsetBlockStart - 2) <= 1,
            "Mobile clock title keeps 2px block-start padding: " +
              JSON.stringify(byId("rich-greeting")),
          );
          assert.ok(
            Math.abs(byId("activity").insetInlineStart - 2) <= 1,
            "Mobile Activity title keeps prior 2px inline inset: " +
              JSON.stringify(byId("activity")),
          );
          assert.ok(
            Math.abs(byId("activity").offsetBlockStart - 4) <= 1,
            "Mobile Activity title keeps padding-block-start 4px: " +
              JSON.stringify(byId("activity")),
          );
        }
        if (viewport.width >= 701) {
          await page.goto(
            `http://127.0.0.1:${address.port}/title-alignment-narrow`,
          );
          for (const width of [340, 650]) {
            const narrowBoxes = await page
              .locator(`harborline-header[data-narrow-width="${width}"]`)
              .evaluateAll((elements) =>
                elements.map((host) => {
                  const frame = host.shadowRoot?.querySelector(
                    ".harborline-page-heading",
                  );
                  const title = frame?.querySelector("h1");
                  if (!frame || !title)
                    throw new Error("missing page heading title");
                  const frameRect = frame.getBoundingClientRect();
                  const titleRect = title.getBoundingClientRect();
                  return {
                    id: host.dataset.titleAlignmentNarrow ?? "",
                    insetInlineStart: titleRect.left - frameRect.left,
                    offsetBlockStart: titleRect.top - frameRect.top,
                  };
                }),
              );
            verifySharedPageTitleBoxes(
              narrowBoxes.map(({ insetInlineStart, offsetBlockStart }) => ({
                insetInlineStart,
                offsetBlockStart,
              })),
              `narrow-column-${width}@${viewport.width}/${colorScheme}`,
            );
            assert.ok(
              narrowBoxes.every(
                (box) => Math.abs(box.insetInlineStart - 20) <= 1,
              ),
              `Narrow desktop column ${width}px keeps 20px title inset: ` +
                JSON.stringify(narrowBoxes),
            );
          }
        }
        const titleProofRoot = process.env.HARBORLINE_VISUAL_ARTIFACTS;
        if (titleProofRoot) {
          await page.goto(`http://127.0.0.1:${address.port}/title-alignment`);
          await mkdir(titleProofRoot, { recursive: true });
          for (const id of [
            "plain",
            "slotted",
            "security-row",
            "rich-eyebrow",
            "rich-greeting",
          ]) {
            await page
              .locator(
                `harborline-header[data-title-alignment-fixture="${id}"]`,
              )
              .screenshot({
                path: resolve(
                  titleProofRoot,
                  `title-alignment-${id}-${viewport.width}-${colorScheme}.png`,
                ),
                animations: "disabled",
              });
          }
        }
        console.log(
          "PASS shared page title alignment",
          viewport.width,
          colorScheme,
          JSON.stringify(titleBoxes),
        );

        // Shared heading status, inline trigger, and safe-area geometry with the current theme.
        await page.goto(`http://127.0.0.1:${address.port}/status-alignment`);
        const byAlignment = (id: string) =>
          page.locator(`harborline-header[data-alignment-fixture="${id}"]`);
        for (const id of [
          "default",
          "center",
          "baseline",
          "clock-center",
          "clock-baseline",
          "tall-center",
          "tall-baseline",
          "no-slot-center",
          "no-slot-baseline",
        ]) {
          await byAlignment(id)
            .getByText("57% battery", { exact: true })
            .waitFor();
          if (!id.startsWith("no-slot"))
            await byAlignment(id)
              .getByRole("button", { name: "Inspect" })
              .waitFor();
        }
        for (const cardWidth of viewport.width > 700
          ? [340, Math.min(1065, viewport.width - 20)]
          : [320, viewport.width - 16]) {
          for (const el of await page
            .locator("harborline-header[data-alignment-fixture]")
            .all())
            await el.evaluate((el, cardWidth) => {
              (el as HTMLElement).style.width = cardWidth + "px";
            }, cardWidth);
          const geometries = await verifyHeaderStatusAlignment(
            byAlignment("default"),
            byAlignment("baseline"),
            {
              wide: cardWidth > 650,
              label: `${viewport.width}/${cardWidth} ${colorScheme}`,
            },
          );
          for (const kind of ["tall", "no-slot"]) {
            const comparison = await verifyHeaderStatusAlignment(
              byAlignment(kind + "-center"),
              byAlignment(kind + "-baseline"),
              {
                wide: cardWidth > 650,
                label: `${viewport.width}/${cardWidth} ${colorScheme} ${kind}`,
              },
            );
            console.log(
              "PASS layout-preserving status alignment",
              kind,
              viewport.width,
              cardWidth,
              colorScheme,
              JSON.stringify({
                centerTitle: comparison.center.title,
                alignedTitle: comparison.baseline.title,
                centerBaselineOffset:
                  comparison.center.titleBaseline -
                  comparison.center.statusBaselines[0],
                alignedBaselineOffset:
                  comparison.baseline.titleBaseline -
                  comparison.baseline.statusBaselines[0],
                slots: comparison.baseline.slots,
              }),
            );
          }
          if (cardWidth > 650) {
            for (const mode of ["tall-center", "tall-baseline"])
              await byAlignment(mode)
                .locator("hui-tile-card button")
                .evaluate((button) => {
                  (button as HTMLElement).style.height = "230px";
                });
            await verifyHeaderStatusAlignment(
              byAlignment("tall-center"),
              byAlignment("tall-baseline"),
              {
                wide: true,
                label: `${viewport.width}/${cardWidth} ${colorScheme} dynamically resized native tile`,
              },
            );
            for (const mode of ["tall-center", "tall-baseline"])
              await byAlignment(mode)
                .locator("hui-tile-card button")
                .evaluate((button) => {
                  (button as HTMLElement).style.height = "170px";
                });
          }
          assert.deepEqual(
            await statusBaselineGeometry(byAlignment("center")),
            geometries.center,
            "Explicit center and default are identical",
          );
          assert.deepEqual(
            await statusBaselineGeometry(byAlignment("clock-center")),
            await statusBaselineGeometry(byAlignment("clock-baseline")),
            "Clock header ignores plain status alignment",
          );
          console.log(
            "PASS status baseline",
            viewport.width,
            cardWidth,
            colorScheme,
            JSON.stringify({
              center:
                geometries.center.titleBaseline -
                geometries.center.statusBaselines[0],
              baseline:
                geometries.baseline.titleBaseline -
                geometries.baseline.statusBaselines[0],
              inline: geometries.baseline.inSameRow,
              font: geometries.baseline.font,
            }),
          );
          const proofRoot = process.env.HARBORLINE_VISUAL_ARTIFACTS;
          if (proofRoot && viewport.width === 1440) {
            await mkdir(proofRoot, { recursive: true });
            for (const mode of ["default", "baseline"])
              await byAlignment(mode).screenshot({
                path: resolve(
                  proofRoot,
                  `status-alignment-${mode}-${cardWidth}-${colorScheme}.png`,
                ),
                animations: "disabled",
              });
          }
        }

        for (const theme of ["stock", "harborline"]) {
          await page.goto(
            `http://127.0.0.1:${address.port}/status-colors-${theme}`,
          );
          const colorHeader = page.locator(
            "harborline-header[data-color-fixture]",
          );
          await colorHeader.getByText("57% battery", { exact: true }).waitFor();
          const actual = await colorHeader.evaluate((el) => {
            const root = el.shadowRoot!;
            const canvas = getComputedStyle(document.body).backgroundColor;
            return {
              canvas,
              roles: [
                ...root.querySelectorAll(".page-heading-status-item"),
              ].map((row) => ({
                text: row.textContent,
                tone: (row as HTMLElement).dataset.tone,
                color: getComputedStyle(row).color,
                dot: row.querySelector(".page-heading-status-dot")
                  ? getComputedStyle(
                      row.querySelector(".page-heading-status-dot")!,
                    ).color
                  : null,
                opt: row.hasAttribute("data-color-state"),
              })),
            };
          });
          const luminance = (value: string) => {
            const rgb = value
              .match(/\d+(?:\.\d+)?/g)!
              .slice(0, 3)
              .map(Number)
              .map((c) => c / 255)
              .map((c) =>
                c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
              );
            return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
          };
          const contrast = (a: string, b: string) => {
            const colors = [luminance(a), luminance(b)].sort((x, y) => y - x);
            return (colors[0] + 0.05) / (colors[1] + 0.05);
          };
          const dark = colorScheme === "dark";
          const good = dark ? "rgb(165, 222, 188)" : "rgb(36, 102, 77)";
          const caution = dark ? "rgb(255, 176, 155)" : "rgb(154, 61, 39)";
          const muted =
            theme === "harborline"
              ? dark
                ? "rgb(191, 206, 224)"
                : "rgb(75, 92, 116)"
              : dark
                ? "rgb(189, 189, 189)"
                : "rgb(97, 97, 97)";
          for (const row of actual.roles) {
            const semantic =
              row.tone === "on" ? good : row.tone === "off" ? caution : muted;
            assert.equal(
              row.color,
              row.opt ? semantic : muted,
              `${theme} ${colorScheme} ${row.text}: correct semantic/default text`,
            );
            if (row.dot) {
              const originalDot =
                row.tone === "on"
                  ? "rgb(67, 160, 71)"
                  : row.tone === "off"
                    ? "rgb(255, 167, 38)"
                    : muted;
              assert.equal(
                row.dot,
                row.opt ? semantic : originalDot,
                `${theme} ${colorScheme} ${row.text}: opted-in matching dot/default unchanged`,
              );
            }
            assert(
              contrast(row.color, actual.canvas) >= 4.5,
              `${theme} ${colorScheme} ${row.text} contrast: ${contrast(row.color, actual.canvas)}`,
            );
            if (row.dot && row.opt)
              assert(
                contrast(row.dot, actual.canvas) >= 4.5,
                `${theme} ${colorScheme} ${row.text} dot contrast`,
              );
          }
        }
        await page.goto(`http://127.0.0.1:${address.port}/conditional-status`);
        const conditional = page.locator("harborline-header").filter({
          has: page.getByRole("heading", { name: "Conditional status" }),
        });
        const statusGroup = conditional.locator(".page-heading-status-items");
        await statusGroup.waitFor({ state: "attached" });
        await statusGroup.waitFor({ state: "hidden" });
        for (const state of ["off", "unknown", "unavailable", "off", "on"]) {
          await conditional.evaluate((node, state) => {
            (node as unknown as LovelaceCard).hass = {
              states: {
                "binary_sensor.fixture_station": { state, attributes: {} },
              },
            };
          }, state);
          await statusGroup.waitFor({
            state: state === "off" ? "visible" : "hidden",
          });
          if (state === "off") {
            await conditional
              .getByText("Station offline", { exact: true })
              .waitFor();
          } else {
            assert.equal(
              await statusGroup.evaluate(
                (node) => node.getBoundingClientRect().height,
              ),
              0,
            );
          }
        }
        await page.goto(`http://127.0.0.1:${address.port}/inline-status`);
        const readouts = page.locator("harborline-header").filter({
          has: page.getByRole("heading", {
            name: "Example conditions",
            exact: true,
          }),
        });
        await readouts.getByText("Station online", { exact: true }).waitFor();
        assert.equal(
          await readouts.getByText("Battery 57.0%", { exact: true }).count(),
          1,
        );
        assert.equal(
          await readouts.getByText("57% battery", { exact: true }).count(),
          1,
        );
        const active = readouts
          .locator(".page-heading-status-item")
          .filter({ hasText: "Station online" });
        const passive = readouts
          .locator(".page-heading-status-item")
          .filter({ hasText: "Default on" });
        assert.equal(
          await active.evaluate((el) => getComputedStyle(el).color),
          colorScheme === "dark" ? "rgb(165, 222, 188)" : "rgb(36, 102, 77)",
        );
        assert.equal(
          await passive.evaluate((el) => getComputedStyle(el).color),
          "rgb(69, 85, 102)",
        );
        await readouts
          .getByRole("button", { name: "Native fallback" })
          .waitFor();
        const headline = readouts.getByRole("heading", {
          name: "Example conditions",
          exact: true,
        });
        const rhythm = await headline.evaluate((el) => {
          const style = getComputedStyle(el);
          return parseFloat(style.lineHeight) / parseFloat(style.fontSize);
        });
        assert(
          rhythm >= 1 && rhythm <= 1.09,
          "Plain heading restores compact title rhythm",
        );
        const inlineTrigger = readouts.getByRole("button", {
          name: "Read details",
        });
        await inlineTrigger.waitFor();
        assert.equal(
          await inlineTrigger
            .locator(".configurable-drawer-chevron svg")
            .count(),
          1,
        );
        assert.equal(await inlineTrigger.locator("ha-icon").count(), 1);
        assert.equal(
          await inlineTrigger.evaluate((el) =>
            Math.round(el.getBoundingClientRect().height),
          ),
          44,
        );
        assert.equal(
          await inlineTrigger.evaluate(
            (el) => getComputedStyle(el).backgroundColor,
          ),
          "rgba(0, 0, 0, 0)",
        );
        await readouts.evaluate((el) => {
          const card = el as HTMLElement & {
            hass: {
              states: Record<string, { state: string; attributes: object }>;
            };
          };
          card.hass = {
            states: {
              "binary_sensor.fixture_station": { state: "off", attributes: {} },
              "sensor.fixture_battery": {
                state: "unavailable",
                attributes: {},
              },
              "sensor.fixture_formatted": { state: "unknown", attributes: {} },
              "binary_sensor.fixture_default": { state: "off", attributes: {} },
            },
          };
          el.setAttribute(
            "style",
            "--harborline-safe-area-top:47px;--harborline-safe-area-bottom:34px;--harborline-safe-area-left:6px;--harborline-safe-area-right:8px",
          );
        });
        assert.equal(
          await readouts.getByText("Station offline", { exact: true }).count(),
          1,
        );
        assert.equal(
          await readouts
            .getByText("Battery unavailable", { exact: true })
            .count(),
          1,
        );
        assert.equal(
          await readouts
            .getByText("battery unavailable", { exact: true })
            .count(),
          1,
        );
        if (viewport.width === 390) await inlineTrigger.tap();
        else await inlineTrigger.click();
        const inlineDrawer = page.getByRole("dialog", { name: "Readings" });
        await inlineDrawer
          .getByRole("button", { name: "Nested action" })
          .waitFor();
        const geometry = await inlineDrawer.evaluate((el) => {
          const rect = el.getBoundingClientRect();
          const body = el
            .querySelector("[data-harborline-drawer-body]")!
            .getBoundingClientRect();
          const head = el
            .querySelector(".harborline-shared-drawer-head")!
            .getBoundingClientRect();
          const close = el
            .querySelector(".close-sheet")!
            .getBoundingClientRect();
          return {
            top: rect.top,
            icon: el
              .querySelector(".harborline-shared-drawer-head .sheet-device")
              ?.getAttribute("icon"),
            iconWidth: el
              .querySelector(".harborline-shared-drawer-head .sheet-device")
              ?.getBoundingClientRect().width,
            titleInset:
              el
                .querySelector(".harborline-shared-drawer-head h2")!
                .getBoundingClientRect().left - head.left,
            gap: body.top - head.bottom,
            expectedGap: parseFloat(getComputedStyle(el).rowGap),
            bottom: innerHeight - body.bottom,
            left: body.left - rect.left,
            right: rect.right - close.right,
            closeTop: close.top - rect.top,
            close: close.height,
          };
        });
        assert.equal(geometry.icon, "mdi:white-balance-sunny");
        assert.equal(Math.round(geometry.iconWidth ?? 0), 44);
        assert(
          geometry.titleInset >= 55,
          "Configured icon retains title alignment",
        );
        assert(
          Math.abs(geometry.gap - geometry.expectedGap) <= 1,
          "Managed drawer uses one shared gap",
        );
        if (viewport.width === 390) {
          assert(geometry.top >= 46, "Dialog respects synthetic notch");
          assert(
            geometry.bottom >= 49,
            "Body clears bottom safe area and gutter",
          );
          assert(
            geometry.left >= 21 &&
              geometry.right >= 23 &&
              geometry.closeTop >= 17,
            "Shared drawer content/close retains safe gutter",
          );
          assert.equal(Math.round(geometry.close), 44);
        }
        const inlineDismiss = inlineDrawer.getByRole("button", {
          name: "Close details",
        });
        if (viewport.width === 390) await inlineDismiss.tap();
        else await inlineDismiss.click();
        await inlineDrawer.waitFor({ state: "hidden" });
        // The native close event is queued after the dialog becomes hidden
        // and may restore focus before ConfiguredDrawer clears its route.
        // Wait for the completed close transaction before reopening.
        await page.waitForURL((url) => !url.hash);
        await inlineTrigger.and(page.locator(":focus")).waitFor();
        assert.equal(
          await inlineTrigger.evaluate(
            (el) => getComputedStyle(el).outlineStyle,
          ),
          "none",
        );
        assert(
          await inlineTrigger.evaluate((el) =>
            el.hasAttribute("data-harborline-pointer-focus"),
          ),
        );
        await inlineTrigger.press("Enter");
        await inlineDrawer.waitFor({ state: "visible" });
        await page.keyboard.press("Escape");
        await inlineDrawer.waitFor({ state: "hidden" });
        await page.waitForURL((url) => !url.hash);
        await inlineTrigger.and(page.locator(":focus")).waitFor();
        assert(
          await inlineTrigger.evaluate((el) => el.matches(":focus-visible")),
        );
        assert.equal(
          await inlineTrigger.evaluate((el) =>
            el.hasAttribute("data-harborline-pointer-focus"),
          ),
          false,
        );

        await page.waitForURL((url) => !url.hash);
        assert(await inlineTrigger.evaluate((el) => el.matches(":focus")));
        await page.goto(
          `http://127.0.0.1:${address.port}/inline-status#example-inline`,
        );
        await inlineDrawer
          .getByRole("button", { name: "Nested action" })
          .waitFor();
        await page.keyboard.press("Escape");
        await inlineDrawer.waitFor({ state: "hidden" });

        await page.goto(`http://127.0.0.1:${address.port}/activity-missing`);
        const absent = page.locator("harborline-header").filter({
          has: page.getByRole("heading", {
            name: "Activity absent",
            exact: true,
          }),
        });
        const fallback = page.locator("harborline-header").filter({
          has: page.getByRole("heading", {
            name: "Activity fallback",
            exact: true,
          }),
        });
        await absent
          .getByText("Action unavailable", { exact: true })
          .waitFor({ state: "visible" });
        assert.equal(await absent.getByRole("button").count(), 0);
        await fallback
          .getByRole("button", { name: "Native action fallback", exact: true })
          .waitFor({ state: "visible" });
        assert.equal(
          await page
            .getByRole("button", { name: "Open security activity" })
            .count(),
          0,
        );
        assert.equal(
          await page.locator("harborline-security-timeline").count(),
          0,
        );
        assert.equal(
          await page.evaluate(() =>
            Boolean(customElements.get("harborline-security-timeline")),
          ),
          false,
        );
        await page.goto(
          `http://127.0.0.1:${address.port}/configured-drawer#fictional-drawer`,
        );
        const configured = page.getByRole("dialog", {
          name: "Configured detail",
        });
        await configured.getByRole("button", { name: "Nested action" }).click();
        assert.equal(
          await configured
            .locator("hui-button-card")
            .getAttribute("data-activated"),
          "true",
        );
        assert.equal(
          await page.getByRole("dialog", { name: "Duplicate detail" }).count(),
          0,
        );
        await page.keyboard.press("Escape");
        await configured.waitFor({ state: "hidden" });
        await page.waitForURL((url) => !url.hash);
        const trigger = page.getByRole("button", { name: "Native details" });
        await trigger.click();
        await configured.waitFor({ state: "visible" });
        const scrollRegion = configured.getByRole("region", {
          name: "Details content",
        });
        await scrollRegion.evaluate((region) => {
          const tall = document.createElement("div");
          tall.style.height = "1600px";
          region.append(tall);
          region.scrollTop = 300;
        });
        assert(
          await scrollRegion.evaluate(
            (region) =>
              region.scrollTop > 0 && region.clientHeight < region.scrollHeight,
          ),
        );

        await page.keyboard.press("Escape");
        await configured.waitFor({ state: "hidden" });
        assert(await trigger.evaluate((button) => button.matches(":focus")));
        // Closing the dialog is synchronous; its close event clears the route.
        await page.waitForURL((url) => url.hash === "");
        await page
          .locator("harborline-header")
          .filter({
            has: page.getByRole("heading", {
              name: "First owner",
              exact: true,
            }),
          })
          .evaluate((el) => el.remove());
        await page.getByRole("button", { name: "Duplicate trigger" }).click();
        const fallbackDrawer = page.getByRole("dialog", {
          name: "Duplicate detail",
        });
        await fallbackDrawer
          .getByRole("status")
          .getByText("Drawer content unavailable")
          .waitFor();
        await fallbackDrawer.getByRole("button", { name: /close/i }).click();
        await fallbackDrawer.waitFor({ state: "hidden" });
        await page.goto(
          `http://127.0.0.1:${address.port}/configured-drawer?fresh=1#fictional-drawer`,
        );
        await configured.waitFor({ state: "visible" });
        await page
          .locator("harborline-header")
          .filter({
            has: page.getByRole("heading", {
              name: "First owner",
              exact: true,
            }),
          })
          .evaluate((el) => el.remove());
        await fallbackDrawer.waitFor({ state: "visible" });
        assert.equal(new URL(page.url()).hash, "#fictional-drawer");
        await page.keyboard.press("Escape");
        await page.waitForURL((url) => !url.hash);

        await page.goto(`http://127.0.0.1:${address.port}/delayed-drawer`);
        const delayedTrigger = page.getByRole("button", {
          name: "Read details",
        });
        await delayedTrigger.waitFor();
        assert.equal(
          await delayedTrigger.locator("ha-icon").getAttribute("icon"),
          "mdi:white-balance-sunny",
        );
        assert.equal(
          await delayedTrigger.locator("ha-icon").getAttribute("aria-hidden"),
          "true",
        );
        await delayedTrigger.click();
        const delayed = page.getByRole("dialog", { name: "Delayed details" });
        await delayed.waitFor({ state: "visible" });
        assert.equal(await delayed.locator("hui-markdown-card").count(), 0);
        await delayed
          .getByRole("button", { name: "Close details" })
          .evaluate(async (button) => {
            (button as HTMLButtonElement).click();
            // Reproduce HA/ResizeObserver synchronization and lazy-child resolution
            // before the browser dispatches the queued native close event.
            (window as unknown as { finishMarkdown(): void }).finishMarkdown();
            for (let step = 0; step < 20; step++) await Promise.resolve();
            window.dispatchEvent(new CustomEvent("location-changed"));
          });
        await page.waitForURL((url) => !url.hash);
        await delayed.waitFor({ state: "hidden" });
        assert(
          await delayedTrigger.evaluate((button) => button.matches(":focus")),
        );
        assert.equal(await page.locator("hui-markdown-card").count(), 0);
        await delayedTrigger.click();
        await delayed
          .getByRole("button", { name: "Delayed Markdown" })
          .waitFor();
        await delayed.getByRole("button", { name: "Close details" }).click();
        await page.waitForURL((url) => !url.hash);
        await delayed.waitFor({ state: "hidden" });

        assert.deepEqual(failed, []);
        await page.close();
      }
  } finally {
    await browser.close();
  }
} finally {
  server.close();
}

console.log(
  "Header ZIP fixture passed: native and custom children, missing Activity fallback, configured URL/trigger drawers, focus, duplicate ownership and cleanup, missing content, and contained scrolling at phone and desktop.",
);
