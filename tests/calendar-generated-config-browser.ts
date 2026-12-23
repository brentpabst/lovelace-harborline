/** Actual externally installed Calendar Card Pro, never bundled. Pass the pinned asset path. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { calendarChild } from "../scripts/calendar-child.ts";
const asset = await readFile(process.argv[2]);
assert.equal(
  createHash("sha256").update(asset).digest("hex"),
  "2fb1bc91489fe9f770688cceb2579a18988c512cb05de2971560ff8aff884c6b",
  "Pinned Calendar Card Pro v7.1.0 bytes",
);
const preview = calendarChild({
  entities: [
    "calendar.fixture",
    { entity: "calendar.other", show_time: false, show_location: true },
  ],
});
const agenda = calendarChild(
  {
    entities: [
      "calendar.fixture",
      { entity: "calendar.other", show_time: false, show_location: true },
    ],
  },
  true,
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
const day=(delta)=>new Date(Date.now()+delta*86400000).toISOString().slice(0,10);
const timed=(delta,hour)=>day(delta)+"T"+hour+":00:00Z";
const hass={states:{"calendar.fixture":{state:"off",attributes:{friendly_name:"Fictional calendar"}},"calendar.other":{state:"off",attributes:{friendly_name:"Fictional second calendar"}}},config:{time_zone:"UTC"},locale:{language:"en"},themes:{darkMode:false},
callApi: async(method,path)=> {
  if(method==="GET" && path.startsWith("calendars/")) return path.includes("calendar.fixture") ? [
    {summary:"Fictional reservation 1",start:{date:day(0)},end:{date:day(2)}},
    {summary:"Fictional reservation 2",start:{dateTime:timed(0,"17")},end:{dateTime:timed(0,"18")}},
    {summary:"Fictional reservation 4",start:{dateTime:timed(1,"17")},end:{dateTime:timed(1,"18")}},
    {summary:"Fictional reservation 5",start:{date:day(4)},end:{date:day(5)}}] : [
    {summary:"Fictional reservation 3",start:{dateTime:timed(1,"13")},end:{dateTime:timed(1,"14")},location:"Demo studio"}];
  throw Error("Unexpected fictional API call "+path);
}};
const child=${JSON.stringify(preview)};
const full=${JSON.stringify(agenda)};
const base=document.createElement("harborline-card");
base.setConfig({title:"Coming up",details:"Family calendar",variant:"accent",whole_card_action:true,card:child,drawer:{id:"fixture-calendar",title:"Upcoming events",trigger_label:"View calendar",card:full}});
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
        await page.clock.setFixedTime(new Date("2026-12-22T12:00:00Z"));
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
        // Visual contract for the pinned release's documented configuration.
        // These selectors are test-only, never used to style the external card.
        const sizing = await card.evaluate((element) => {
          const root = element.shadowRoot!;
          const surface = root.querySelector("ha-card")!;
          const date = root.querySelector(".day")!;
          const weekday = root.querySelector(".weekday")!;
          const headline = element.getRootNode() as ShadowRoot;
          const title = headline.querySelector(".embedded-card-headline")!;
          const event = root.querySelector(".event-title")!;
          const childBox = element.getBoundingClientRect();
          const eventBox = event.getBoundingClientRect();
          return {
            paddingTop: getComputedStyle(surface).paddingTop,
            paddingBottom: getComputedStyle(surface).paddingBottom,
            dateSize: getComputedStyle(date).fontSize,
            weekdaySize: getComputedStyle(weekday).fontSize,
            gap: eventBox.top - title.getBoundingClientRect().bottom,
            fits:
              eventBox.left >= childBox.left &&
              eventBox.right <= childBox.right + 1,
          };
        });
        assert.equal(sizing.paddingTop, "4px");
        assert.equal(sizing.paddingBottom, "4px");
        assert.equal(sizing.dateSize, "16px");
        assert.equal(sizing.weekdaySize, "13px");
        assert(
          sizing.gap <= 34,
          "The embedded preview should not duplicate vertical padding",
        );
        assert(
          sizing.fits,
          "The event title fits within the child at each viewport",
        );
        await card
          .getByText("Fictional reservation 3", { exact: true })
          .waitFor();
        assert.equal(
          await card
            .getByText("Fictional reservation 4", { exact: true })
            .count(),
          0,
        );
        assert.equal(
          await card
            .getByText("Fictional reservation 5", { exact: true })
            .count(),
          0,
        );
        await base.getByRole("button", { name: "View calendar" }).click();
        const drawer = base.getByRole("dialog", { name: "Upcoming events" });
        await drawer
          .locator("calendar-card-pro")
          .getByText("Fictional reservation 1", { exact: true })
          .waitFor();
        assert.equal(await drawer.locator("calendar-card-pro").count(), 1);
        const agendaSizing = await drawer
          .locator("calendar-card-pro")
          .evaluate((element) => {
            const root = element.shadowRoot!;
            return {
              paddingTop: getComputedStyle(root.querySelector("ha-card")!)
                .paddingTop,
              dateSize: getComputedStyle(root.querySelector(".day")!).fontSize,
            };
          });
        assert.equal(agendaSizing.paddingTop, "16px");
        assert.equal(agendaSizing.dateSize, "12px");
        await drawer
          .locator("calendar-card-pro")
          .getByText("Fictional reservation 4", { exact: true })
          .waitFor();
        await drawer
          .locator("calendar-card-pro")
          .getByText("Fictional reservation 5", { exact: true })
          .waitFor();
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
