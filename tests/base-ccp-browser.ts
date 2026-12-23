/** Actual externally installed Calendar Card Pro, never bundled. Pass the pinned asset path. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
const asset = await readFile(process.argv[2]);
assert.equal(
  createHash("sha256").update(asset).digest("hex"),
  "2fb1bc91489fe9f770688cceb2579a18988c512cb05de2971560ff8aff884c6b",
  "Pinned Calendar Card Pro v7.1.0 bytes",
);
const fixture = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<main style="width:min(100%,600px)"></main>
<script type="module">
import "/ccp.js";
import "/dist/ui/embedded-card.mjs";
await customElements.whenDefined("calendar-card-pro");
if(location.search === "?helpers") window.loadCardHelpers=async()=>({createCardElement(config) {
  const element=document.createElement(config.type.slice(7));
  element.setConfig(config);
  return element;
}});
const start=new Date(Date.now()+60*60*1000), end=new Date(start.getTime()+60*60*1000);
const hass={states:{"calendar.fixture":{state:"off",attributes:{friendly_name:"Fictional calendar"}}},config:{time_zone:"UTC"},locale:{language:"en"},themes:{darkMode:false},
callApi: async(method,path)=> {
  if(method==="GET" && path.startsWith("calendars/")) return [{summary:"Fictional reservation 1",start:{dateTime:start.toISOString()},end:{dateTime:end.toISOString()},location:"Demo studio"}];
  throw Error("Unexpected fictional API call "+path);
}};
const child={type:"custom:calendar-card-pro",entities:[{entity:"calendar.fixture"}],days_to_show:3,show_time:true,show_location:true,show_past_events:true,toolbar:{show:false},event_tap_action:{action:"none"},event_hold_action:{action:"none"},allow_event_edit:false,allow_event_delete:false};
const base=document.createElement("harborline-card");
base.setConfig({title:"Coming up",details:"Family calendar",variant:"accent",whole_card_action:true,card:child,drawer:{id:"fixture-calendar",title:"Upcoming events",trigger_label:"View calendar",card:{...child,days_to_show:7}}});
base.hass=hass;
document.querySelector("main").append(base);
</script>`;
const server = createServer(async (req, res) => {
  const path = req.url?.split("?")[0] ?? "/";
  if (path === "/ccp.js")
    return void res
      .writeHead(200, { "Content-Type": "text/javascript" })
      .end(asset);
  if (path.startsWith("/dist/")) {
    try {
      res
        .writeHead(200, {
          "Content-Type": path.endsWith(".css")
            ? "text/css"
            : "text/javascript",
        })
        .end(await readFile(new URL(".." + path, import.meta.url)));
    } catch {
      res.writeHead(404).end();
    }
    return;
  }
  res.writeHead(200, { "Content-Type": "text/html" }).end(fixture);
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
    for (const width of [390, 1366])
      for (const mode of ["direct", "helpers"]) {
        const page = await browser.newPage({
          viewport: { width, height: 900 },
        });
        const errors: string[] = [];
        page.on("pageerror", (e) => errors.push(e.message));
        await page.route("**/*", (route) =>
          new URL(route.request().url()).hostname === "127.0.0.1"
            ? route.continue()
            : route.abort(),
        );
        await page.goto(
          "http://127.0.0.1:" +
            address.port +
            "/" +
            (mode === "helpers" ? "?helpers" : ""),
        );
        const base = page.locator("harborline-card");
        const card = base.locator(".embedded-card-content calendar-card-pro");
        await card
          .getByText("Fictional reservation 1", { exact: true })
          .waitFor();
        assert.equal(await card.count(), 1);
        await base.getByRole("button", { name: "View calendar" }).click();
        const drawer = base.getByRole("dialog", { name: "Upcoming events" });
        await drawer
          .locator("calendar-card-pro")
          .getByText("Fictional reservation 1", { exact: true })
          .waitFor();
        assert.equal(await drawer.locator("calendar-card-pro").count(), 1);
        await drawer.getByRole("button", { name: "Close details" }).click();
        await drawer.waitFor({ state: "hidden" });
        assert.deepEqual(errors, []);
        await page.close();
        console.log(
          "PASS actual pinned CCP in generic accent + drawer",
          width,
          mode,
        );
      }
  } finally {
    await browser.close();
  }
} finally {
  server.close();
}
