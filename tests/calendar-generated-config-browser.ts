/** Actual externally installed Calendar Card Pro, never bundled. Pass the pinned asset path. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { calendarChild, calendarDrawer } from "../scripts/calendar-child.ts";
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
const agenda = calendarDrawer(
  {
    entities: [
      "calendar.fixture",
      { entity: "calendar.other", show_time: false, show_location: true },
    ],
  },
  "fixture-calendar",
  "Upcoming events",
  "Calendar unavailable",
);
const visualArtifacts = process.env.HARBORLINE_VISUAL_ARTIFACTS;
if (visualArtifacts) await mkdir(visualArtifacts, { recursive: true });
const fixture = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<main style="width:min(100%,600px)"></main>
<script type="module">
import "/ccp.js";
import "/dist/ui/embedded-card.mjs";
await customElements.whenDefined("calendar-card-pro");
if(new URLSearchParams(location.search).has("helpers")) window.loadCardHelpers=async()=>({createCardElement(config) {
  const element=document.createElement(config.type.slice(7));
  element.setConfig(config);
  return element;
}});
const day=(delta)=>new Date(Date.now()+delta*86400000).toISOString().slice(0,10);
const timed=(delta,hour)=>day(delta)+"T"+hour+":00:00Z";
const hass={states:{"calendar.fixture":{state:"off",attributes:{friendly_name:"Fictional calendar"}},"calendar.other":{state:"off",attributes:{friendly_name:"Fictional second calendar"}}},config:{time_zone:"UTC"},locale:{language:"en"},themes:{darkMode:new URLSearchParams(location.search).has("dark")},
callApi: async(method,path)=> {
  if(method==="GET" && path.startsWith("calendars/") && new URLSearchParams(location.search).has("sparse")) {
    const query=new URL(path,"http://127.0.0.1/").searchParams;
    const end=Date.parse(query.get("end"));
    if (!Number.isFinite(end)) throw Error("Calendar fixture expected a real end date");
    const late=[
      {summary:"Sparse late event one",start:{dateTime:timed(4,"10")},end:{dateTime:timed(4,"11")}},
      {summary:"Sparse late event two",start:{dateTime:timed(5,"10")},end:{dateTime:timed(5,"11")}},
      {summary:"Sparse late event three",start:{dateTime:timed(6,"10")},end:{dateTime:timed(6,"11")}},
      {summary:"Sparse late event four",start:{dateTime:timed(6,"13")},end:{dateTime:timed(6,"14")}}
    ];
    return path.includes("calendar.fixture") ? late.filter(e=>Date.parse(e.start.dateTime)<end) : [];
  }
  if(method==="GET" && path.startsWith("calendars/")) return path.includes("calendar.fixture") ? [
    {summary:"Fictional reservation 1",start:{date:day(0)},end:{date:day(2)}},
    {summary:"Fictional reservation 2",start:{dateTime:timed(0,"17")},end:{dateTime:timed(0,"18")}},
    {summary:"Fictional reservation 4",start:{dateTime:timed(1,"17")},end:{dateTime:timed(1,"18")}},
    {summary:"Fictional reservation 5",start:{date:day(4)},end:{date:day(5)}},
    ...Array.from({length:24},(_,i)=>({summary:"Fictional agenda overflow "+(i+1),start:{date:day(5)},end:{date:day(6)}}))] : [
    {summary:"Fictional reservation 3",start:{dateTime:timed(1,"13")},end:{dateTime:timed(1,"14")},location:"Demo studio"}];
  throw Error("Unexpected fictional API call "+path);
}};
const child=${JSON.stringify(preview)};
const full=${JSON.stringify(agenda)};
const base=document.createElement("harborline-card");
base.setConfig({title:"Coming up",details:"Family calendar",variant:"accent",whole_card_action:true,card:child,drawer:full});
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
      for (const mode of ["direct", "helpers"])
        for (const dark of [false, true]) {
          const page = await browser.newPage({
            viewport: { width, height: 900 },
            colorScheme: dark ? "dark" : "light",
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
              "?" +
              (mode === "helpers" ? "helpers&" : "") +
              (dark ? "dark" : ""),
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
          await drawer.getByText("Next 7 days", { exact: true }).waitFor();
          assert.equal(
            await drawer.locator(".sheet-device").getAttribute("icon"),
            "mdi:calendar-outline",
          );
          assert.equal(
            await drawer.getAttribute("aria-describedby"),
            "harborline-configured-drawer-subtitle",
          );
          const agendaSizing = await drawer
            .locator("calendar-card-pro")
            .evaluate((element) => {
              const root = element.shadowRoot!;
              return {
                paddingTop: getComputedStyle(root.querySelector("ha-card")!)
                  .paddingTop,
                dateSize: getComputedStyle(root.querySelector(".day")!)
                  .fontSize,
                background: getComputedStyle(root.querySelector("ha-card")!)
                  .backgroundColor,
                event: getComputedStyle(root.querySelector(".event-title")!)
                  .color,
                weekday: getComputedStyle(root.querySelector(".weekday")!)
                  .color,
                detail: getComputedStyle(root.querySelector(".time")!).color,
              };
            });
          assert.equal(agendaSizing.paddingTop, "16px");
          assert.equal(agendaSizing.dateSize, "12px");
          assert.equal(agendaSizing.background, "rgb(32, 58, 96)");
          assert.equal(agendaSizing.event, "rgb(255, 253, 248)");
          assert.equal(agendaSizing.weekday, "rgb(196, 212, 235)");
          assert.equal(agendaSizing.detail, "rgb(196, 212, 235)");
          // WCAG relative luminance on the actual pinned component's resolved palette.
          const luminance = (color: string) => {
            const values = color
              .match(/\d+/g)!
              .map((value) => Number(value) / 255)
              .map((value) =>
                value <= 0.04045
                  ? value / 12.92
                  : ((value + 0.055) / 1.055) ** 2.4,
              );
            return 0.2126 * values[0] + 0.7152 * values[1] + 0.0722 * values[2];
          };
          const contrast = (color: string) =>
            (luminance(color) + 0.05) /
            (luminance(agendaSizing.background) + 0.05);
          for (const color of [
            agendaSizing.event,
            agendaSizing.weekday,
            agendaSizing.detail,
          ])
            assert(contrast(color) >= 4.5, "Agenda text contrast meets AA");
          await drawer
            .locator("calendar-card-pro")
            .getByText("Fictional reservation 4", { exact: true })
            .waitFor();
          await drawer
            .locator("calendar-card-pro")
            .getByText("Fictional reservation 5", { exact: true })
            .waitFor();
          if (visualArtifacts && mode === "direct")
            await drawer.screenshot({
              path: resolve(
                visualArtifacts,
                `calendar-agenda-${width}-${dark ? "dark" : "light"}.png`,
              ),
              animations: "disabled",
            });
          const body = drawer.locator(":scope > [data-harborline-drawer-body]");
          const before = await drawer
            .locator(".harborline-shared-drawer-head")
            .boundingBox();
          const scroll = await body.evaluate((element) => {
            const el = element as HTMLElement;
            const full = el.scrollHeight;
            const visible = el.clientHeight;
            el.scrollTop = full;
            return { full, visible, top: el.scrollTop };
          });
          assert(
            scroll.full > scroll.visible + 1 && scroll.top > 0,
            "Long seven-day agenda scrolls inside the shared drawer",
          );
          assert.deepEqual(
            await drawer
              .locator(".harborline-shared-drawer-head")
              .boundingBox(),
            before,
            "Shared header stays fixed when agenda scrolls",
          );
          await drawer.getByRole("button", { name: "Close details" }).click();
          await drawer.waitFor({ state: "hidden" });
          assert.deepEqual(errors, []);
          await page.close();
          console.log(
            "PASS actual pinned CCP in generic accent + drawer",
            width,
            mode,
            dark ? "dark" : "light",
          );
        }
    // One focused actual-component case: no events for the first four days.
    // The HA fixture enforces the requested date range; a three-day query fails.
    const sparsePage = await browser.newPage({
      viewport: { width: 390, height: 900 },
      colorScheme: "dark",
    });
    const sparseErrors: string[] = [];
    sparsePage.on("pageerror", (error) => sparseErrors.push(error.message));
    await sparsePage.route("**/*", (route) =>
      new URL(route.request().url()).hostname === "127.0.0.1"
        ? route.continue()
        : route.abort(),
    );
    await sparsePage.clock.setFixedTime(new Date("2026-12-22T12:00:00Z"));
    await sparsePage.goto("http://127.0.0.1:" + address.port + "/?sparse&dark");
    const sparseBase = sparsePage.locator("harborline-card");
    const sparsePreview = sparseBase.locator(
      ".embedded-card-content calendar-card-pro",
    );
    for (const suffix of ["one", "two", "three"]) {
      await sparsePreview
        .getByText("Sparse late event " + suffix, { exact: true })
        .waitFor();
    }
    assert.equal(
      await sparsePreview
        .getByText("Sparse late event four", { exact: true })
        .count(),
      0,
      "Still cap the compact preview at three events",
    );
    await sparseBase.getByRole("button", { name: "View calendar" }).click();
    const sparseAgenda = sparseBase.getByRole("dialog", {
      name: "Upcoming events",
    });
    for (const suffix of ["one", "two", "three", "four"]) {
      await sparseAgenda
        .locator("calendar-card-pro")
        .getByText("Sparse late event " + suffix, { exact: true })
        .waitFor();
    }
    assert.deepEqual(sparseErrors, []);
    await sparsePage.close();
    console.log(
      "PASS seven-day compact calendar with late events and unchanged three-event cap",
    );
  } finally {
    await browser.close();
  }
} finally {
  server.close();
}
