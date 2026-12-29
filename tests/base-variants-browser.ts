import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir, readFile } from "node:fs/promises";
import { chromium, webkit } from "playwright";
import { verifyWaterConditions } from "./water-conditions-browser.ts";
import { unzipSync } from "fflate";
import { checkNativeControlStyles } from "./native-control-styles-browser.ts";

const zip = process.argv[2]
  ? unzipSync(await readFile(process.argv[2]))
  : undefined;
const fixture = `
<main style="width:min(100%,700px);display:grid;gap:16px"></main>
<script type="module">
  import "/dist/ui/embedded-card.mjs";
  class NativePicture extends HTMLElement {
    setConfig(c) {
      this.config = c;
      this.style.display = "block";
      const image = document.createElement("button");
      image.textContent = c.entity;
      image.style.cssText = "height:160px;width:100%;background:lightgray;border:0";
      if(c.aspect_ratio) { image.style.height="auto"; image.style.aspectRatio=c.aspect_ratio.replace(":","/"); image.style.display="block"; }
      image.addEventListener("click", () => window.childActions++);
      this.replaceChildren(image);
    }
  }
  customElements.define("hui-picture-entity-card",NativePicture);
  class Radar extends HTMLElement {
    setConfig(config) { this.config=config; this.style.display="block"; this.style.height=config.height; this.textContent="Fixture radar"; }
  }
  customElements.define("weather-radar-card", Radar);
  class CalendarPro extends HTMLElement {
    setConfig(config) { this.config = config; this.textContent = "Fixture calendar events"; }
  }
  if (location.search !== "?missing") customElements.define("calendar-card-pro",CalendarPro);
  window.loadCardHelpers = async () => ({
    createCardElement(config) {
      const el = document.createElement(config.type === "custom:calendar-card-pro" ? "calendar-card-pro" : config.type === "custom:weather-radar-card" ? "weather-radar-card" : "hui-picture-entity-card");
      el.setConfig(config);
      return el;
    }
  });
  window.childActions = 0;
  window.assistActions = [];
  window.addEventListener("hass-action",event => window.assistActions.push(event.detail));
  const mount = config => {
    const el = document.createElement("harborline-card");
    el.setConfig(config);
    el.hass = {states:{}};
    document.querySelector("main").append(el);
    return el;
  }
  mount({title:"Sky camera",card:{type:"picture-entity",entity:"camera.fixture",camera_view:"live",show_name:false,show_state:false},content_inset:"full-bleed"});
  mount({variant:"accent",title:"Coming up",details:"Family Calendar",card:{type:"custom:calendar-card-pro",entities:["calendar.fixture"]},unavailable_text:"Calendar Card Pro unavailable"});
  mount({variant:"accent",title:"Whole-card drawer",whole_card_action:true,drawer:{id:"fixture-drawer",title:"Fixture drawer",trigger_label:"View details",card:{type:"picture-entity",entity:"camera.drawer"}},card:{type:"picture-entity",entity:"camera.nested"}});
  mount({variant:"pill",title:"Jarvis",details:"Open Home Assistant Assist",icon:"mdi:microphone",show_chevron:false,tap_action:{action:"assist",pipeline_id:"last_used",start_listening:true}});
  const adaptive = mount({variant:"pill",title:"Generic status",pill_entity:"sensor.fixture_pill",icon:"mdi:information",wide_card:{type:"picture-entity",entity:"camera.wide"}});
  adaptive.style.width="175px";
  adaptive.hass={states:{"sensor.fixture_pill":{state:"All ready",attributes:{tone:"success",title:"Generic status",badge:"Now"}}}};

</script>`;
const server = createServer(async (request, response) => {
  const path = request.url ?? "/";
  if (path === "/broken-logo.svg") {
    response.writeHead(404).end();
    return;
  }
  if (path === "/logo.svg") {
    response
      .writeHead(200, { "Content-Type": "image/svg+xml" })
      .end(
        '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><circle cx="8" cy="8" r="7" fill="blue"/></svg>',
      );
    return;
  }
  if (path.startsWith("/dist/")) {
    try {
      const file = path.slice(6);
      const data = zip
        ? zip[file]
        : await readFile(new URL(".." + path, import.meta.url));
      if (!data) return void response.writeHead(404).end();
      response
        .writeHead(200, {
          "Content-Type": path.endsWith(".css")
            ? "text/css"
            : "text/javascript",
        })
        .end(data);
    } catch {
      response.writeHead(404).end();
    }
    return;
  }
  response.writeHead(200, { "Content-Type": "text/html" }).end(fixture);
});
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
try {
  const address = server.address();
  assert(address && typeof address !== "string");
  const browser =
    process.env.HARBORLINE_BASE_WEBKIT === "1"
      ? await webkit.launch()
      : await chromium.launch({
          executablePath:
            process.env.HARBORLINE_CHROMIUM_PATH ||
            process.env.HARBORLINE_CHROMIUM,
          args: ["--no-sandbox"],
        });
  try {
    for (const width of [390, 1366])
      for (const colorScheme of ["light", "dark"] as const) {
        const page = await browser.newPage({
          viewport: { width, height: 900 },
          colorScheme,
          hasTouch: width === 390,
        });
        const errors: string[] = [];
        page.on("pageerror", (e) => errors.push(e.message));
        await page.goto("http://127.0.0.1:" + address.port);
        const base = page.locator("harborline-card");
        await base.nth(0).locator("hui-picture-entity-card").waitFor();
        const geometry = await base.nth(0).evaluate(async (el) => {
          await new Promise<void>((resolve) => {
            const link = el.shadowRoot!.querySelector("link")!;
            if (link.sheet) resolve();
            else link.addEventListener("load", () => resolve(), { once: true });
          });
          const surface = el
            .shadowRoot!.querySelector("ha-card")!
            .getBoundingClientRect();
          const media = el
            .shadowRoot!.querySelector("hui-picture-entity-card")!
            .getBoundingClientRect();
          return [
            media.left - surface.left,
            surface.right - media.right,
            surface.bottom - media.bottom,
          ];
        });
        assert(
          geometry.every((value) => value >= -1 && value <= 1),
          "Native camera fills base edges: " + geometry.join(","),
        );
        await base
          .nth(0)
          .getByRole("button", { name: "camera.fixture" })
          .click();
        assert.equal(
          await page.evaluate(
            () => (window as unknown as { childActions: number }).childActions,
          ),
          1,
        );
        const accent = base.nth(1).locator("ha-card");
        await base
          .nth(1)
          .getByText("Fixture calendar events", { exact: true })
          .waitFor();
        assert.equal(
          await accent.getAttribute("data-harborline-surface"),
          "hero",
        );
        assert.match(
          await accent.evaluate((el) => getComputedStyle(el).backgroundImage),
          /data:image\/svg\+xml/,
        );
        for (const i of [1, 2]) {
          const header = base.nth(i).locator("ha-card > header");
          assert(
            (await header.evaluate(
              (el) => el.getBoundingClientRect().height,
            )) <= 22,
            "Accent compact eyebrow/action row <=22px",
          );
          const title = base.nth(i).getByRole("heading", { level: 2 });
          assert(
            (await title.evaluate((el) =>
              parseFloat(getComputedStyle(el).fontSize),
            )) >= 31,
            "Accent title retains large type",
          );
        }
        const whole = base.nth(2);
        const trigger = whole.getByRole("button", { name: "View details" });
        assert.equal(await trigger.count(), 1);
        assert.equal(
          await whole.locator(".embedded-card-drawer button").count(),
          0,
          "One drawer affordance",
        );
        if (width === 1366) {
          const proofHosts = await page.evaluate(() => {
            const host = document.createElement(
              "harborline-card",
            ) as HTMLElement & {
              setConfig(config: unknown): void;
              hass: unknown;
            };
            host.dataset.hoverFixture = "standard";
            host.setConfig({
              title: "Standard navigation",
              tap_action: { action: "navigate", navigation_path: "/example" },
              card: { type: "picture-entity", entity: "camera.fixture" },
            });
            host.hass = { states: {} };
            document.querySelector("main")!.append(host);
            return true;
          });
          assert(proofHosts);
          const standard = page.locator(
            "harborline-card[data-hover-fixture=standard]",
          );
          for (const [surface, host] of [
            ["hero", whole],
            ["standard", standard],
          ] as const) {
            const shell = host.locator("ha-card");
            const button = shell.locator(".card-surface__trigger");
            const glyph = button.locator("svg");
            await button.waitFor();
            await shell.scrollIntoViewIfNeeded();
            for (const themed of [false, true]) {
              await host.evaluate(
                (el, { themed, colorScheme }) => {
                  el.style.setProperty(
                    "--primary-text-color",
                    colorScheme === "dark" ? "#eef3f9" : "#17263a",
                  );
                  if (themed) {
                    el.style.setProperty(
                      "--harborline-ui-hero-text",
                      "#fffdf8",
                    );
                    el.style.setProperty(
                      "--harborline-ui-hero-muted",
                      "#c4d4eb",
                    );
                    el.style.setProperty("--harborline-ui-accent", "#4578af");
                  } else {
                    for (const key of [
                      "--harborline-ui-hero-text",
                      "--harborline-ui-hero-muted",
                      "--harborline-ui-accent",
                    ])
                      el.style.removeProperty(key);
                  }
                },
                { themed, colorScheme },
              );
              await page.mouse.move(1100, 800);
              const background = () =>
                button.evaluate((el) => getComputedStyle(el).backgroundColor);
              const art = () =>
                shell.evaluate((el) => getComputedStyle(el).backgroundImage);
              const opacity = () =>
                glyph.evaluate((el) => getComputedStyle(el).opacity);
              const before = await background();
              const artBefore = await art();
              const opacityBefore = await opacity();
              const bounds = (await shell.boundingBox())!;
              await page.mouse.move(bounds.x + 14, bounds.y + 30);
              await mkdir(".local/render-proof", { recursive: true });
              await shell.screenshot({
                path: `.local/render-proof/shared-hover-${surface}-${colorScheme}-${themed ? "themed" : "stock"}.png`,
              });
              assert.equal(
                await background(),
                before,
                `${surface} body hover must not fill the chevron hit area`,
              );
              assert.equal(
                await art(),
                artBefore,
                "Hover retains accent art and surface background",
              );
              assert.equal(
                await opacity(),
                "1",
                "Body hover emphasizes the arrow",
              );
              assert.notEqual(await opacity(), opacityBefore);
              await button.hover();
              assert.equal(
                await background(),
                before,
                `${surface} direct chevron hover is transparent`,
              );
              assert.equal(await opacity(), "1");
              await page.mouse.move(1100, 800);
              assert.equal(await background(), before);
              assert.equal(await opacity(), opacityBefore);
              // The same shell styles also support feature-specific header-only
              // and disclosure-only scopes, without making their bodies actionable.
              const header = shell.locator("header");
              await shell.evaluate((el) =>
                el.setAttribute("data-harborline-activation", "header"),
              );
              await header.hover();
              assert.equal(await background(), before);
              assert.equal(await opacity(), "1");
              await shell.evaluate((el) =>
                el.setAttribute("data-harborline-activation", "button"),
              );
              await header.hover({ position: { x: 8, y: 8 } });
              assert.equal(await opacity(), opacityBefore);
              await button.hover();
              assert.equal(await background(), before);
              assert.equal(await opacity(), "1");
              await page.mouse.move(1100, 800);
              await shell.evaluate((el) =>
                el.setAttribute("data-harborline-activation", "card"),
              );
            }
          }
          await standard.evaluate((el) => el.remove());
        }
        const childAction = whole.getByRole("button", {
          name: "camera.nested",
        });
        const priorChildActions = await page.evaluate(
          () => (window as unknown as { childActions: number }).childActions,
        );
        if (width === 390) await childAction.tap();
        else await childAction.click();
        assert.equal(
          await page.evaluate(
            () => (window as unknown as { childActions: number }).childActions,
          ),
          priorChildActions + 1,
          "A nested native control fires exactly once",
        );
        assert.equal(
          await page.getByRole("dialog").count(),
          0,
          "Nested child action does not open drawer",
        );
        const wholeHeading = whole.getByRole("heading", {
          name: "Whole-card drawer",
        });
        if (width === 390) await wholeHeading.tap();
        else await wholeHeading.click();
        const drawer = page.getByRole("dialog", { name: "Fixture drawer" });
        await drawer.getByRole("button", { name: "camera.drawer" }).waitFor();
        const iconless = await drawer.evaluate((el) => {
          const head = el.querySelector(".harborline-shared-drawer-head")!;
          const title = head.querySelector("h2")!.getBoundingClientRect();
          return {
            icons: head.querySelectorAll(".sheet-device").length,
            titleInset: title.left - head.getBoundingClientRect().left,
            close: head.querySelector("button")!.getBoundingClientRect().width,
          };
        });
        assert.equal(iconless.icons, 0, "No empty generic drawer icon");
        assert(
          iconless.titleInset <= 1,
          "Iconless drawer title should reclaim inset",
        );
        assert.equal(Math.round(iconless.close), 44);
        const scrollOwner = await drawer.evaluate((el) => ({
          outer: getComputedStyle(el).overflowY,
          body: getComputedStyle(
            el.querySelector(":scope > [data-harborline-drawer-body]")!,
          ).overflowY,
        }));
        assert(
          ["hidden", "clip"].includes(scrollOwner.outer),
          "Outer drawer cannot scroll: " + JSON.stringify(scrollOwner),
        );
        assert.equal(scrollOwner.body, "auto");
        const dismiss = drawer.getByRole("button", { name: "Close details" });
        if (width === 390) await dismiss.tap();
        else await dismiss.click();
        await drawer.waitFor({ state: "hidden" });
        await page.waitForURL((url) => !url.hash);
        await trigger.and(page.locator(":focus")).waitFor();
        const pointerFocus = await trigger.evaluate((el) => ({
          marker: el.hasAttribute("data-harborline-pointer-focus"),
          focused: el.matches(":focus"),
          outline: getComputedStyle(el).outlineStyle,
        }));
        assert.deepEqual(
          pointerFocus,
          { marker: true, focused: true, outline: "none" },
          "Tap closes drawer without a lingering outline and preserves semantic focus",
        );
        await trigger.press("Enter");
        await drawer.waitFor({ state: "visible" });
        await page.keyboard.press("Escape");
        await drawer.waitFor({ state: "hidden" });
        await trigger.and(page.locator(":focus")).waitFor();
        assert.equal(
          await trigger.evaluate((el) =>
            el.hasAttribute("data-harborline-pointer-focus"),
          ),
          false,
        );
        assert.equal(
          await trigger.evaluate((el) => el.matches(":focus-visible")),
          true,
          "Keyboard focus-visible still works after a touch",
        );
        assert.notEqual(
          await trigger.evaluate((el) => getComputedStyle(el).outlineStyle),
          "none",
        );
        assert.equal(
          await trigger.evaluate((el) => getComputedStyle(el).backgroundColor),
          "rgba(0, 0, 0, 0)",
          "Visible keyboard focus outlines but does not fill an icon-only hit target",
        );
        const adaptive = base.nth(4);
        const adaptivePill = adaptive.locator(
          'ha-card[data-harborline-surface="pill"]',
        );
        await adaptivePill.waitFor({ state: "visible" });
        await adaptive.getByText("All ready", { exact: false }).waitFor();
        assert.equal(
          await adaptive.locator("hui-picture-entity-card").count(),
          0,
        );
        await adaptive.evaluate((el) => {
          el.style.width = "320px";
        });
        await adaptive
          .locator("hui-picture-entity-card")
          .waitFor({ state: "visible" });
        await adaptivePill.waitFor({ state: "hidden" });
        assert.equal(
          await adaptive.locator("hui-picture-entity-card").count(),
          1,
        );
        await adaptive.evaluate((el) => {
          el.style.width = "175px";
        });
        await adaptivePill.waitFor({ state: "visible" });
        assert.equal(
          await adaptive.locator("hui-picture-entity-card").count(),
          0,
        );
        await adaptive.evaluate((el) => {
          (el as unknown as { hass: unknown }).hass = {
            states: {
              "sensor.fixture_pill": {
                state: "unavailable",
                attributes: { tone: "success" },
              },
            },
          };
        });
        await adaptive.getByText("Unavailable", { exact: true }).waitFor();
        // A genuinely loaded image must fit next to its own short label.
        const paired = await page.evaluate(() => {
          const el = document.createElement(
            "harborline-card",
          ) as HTMLElement & {
            setConfig: (config: object) => void;
            hass: object;
          };
          el.style.width = "145px";
          el.setConfig({
            variant: "pill",
            title: "Matchup",
            icon: "mdi:hockey-puck",
            pill_entity: "sensor.paired",
            tap_action: { action: "navigate", navigation_path: "/fixture" },
          });
          el.hass = {
            states: {
              "sensor.paired": {
                state: "A long full subtitle which is accessible",
                attributes: {
                  title: "OWL @ FOX",
                  compact_subtitle: "Short status",
                  badge: "Live",
                  logos: [
                    { url: "/logo.svg", alt: "Owl Club" },
                    { url: "/logo.svg", alt: "Fox Club" },
                  ],
                },
              },
            },
          };
          document.querySelector("main")!.append(el);
          return true;
        });
        assert(paired);
        const pairing = base.last();
        await pairing.evaluate((el, mode) => {
          el.style.setProperty(
            "--harborline-tint",
            mode === "dark" ? "#24354b" : "#e7eef7",
          );
          el.style.setProperty(
            "--primary-text-color",
            mode === "dark" ? "#eef3f9" : "#17263a",
          );
          el.style.setProperty(
            "--secondary-text-color",
            mode === "dark" ? "#b7cbe8" : "#40526a",
          );
        }, colorScheme);
        await pairing.locator(".embedded-pill-logo").first().waitFor();
        await pairing.locator(".embedded-pill-logo").last().waitFor();
        for (const logo of await pairing.locator(".embedded-pill-logo").all())
          await logo.evaluate((img) => (img as HTMLImageElement).decode());
        for (const font of [
          "system-ui",
          "DejaVu Sans, sans-serif",
          "monospace",
        ]) {
          await pairing.evaluate((el, family) => {
            el.style.setProperty("--harborline-font-ui", family);
          }, font);
          for (const allocation of [145, 156.5, 180]) {
            await pairing.evaluate((el, width) => {
              el.style.width = width + "px";
            }, allocation);
            const geometry = await pairing.evaluate((el) => {
              const root = el.shadowRoot!;
              const title = root.querySelector(".card-header__title")!;
              const groups = Array.from(
                title.querySelectorAll(".embedded-pill-logo-group"),
              );
              const separator = title.querySelector(
                ".embedded-pill-logo-separator",
              )!;
              const separatorStyle = getComputedStyle(separator);
              const separatorBounds = separator.getBoundingClientRect();
              const trigger = root
                .querySelector(".card-surface__trigger")!
                .getBoundingClientRect();
              const chevron = root
                .querySelector(".card-surface__trigger svg")!
                .getBoundingClientRect();
              const bounds = title.getBoundingClientRect();
              const icon = root.querySelector(".card-header__icon")!;
              const iconRect = icon.getBoundingClientRect();
              const copy = root.querySelector(".card-header__copy")!;
              const copyRect = copy.getBoundingClientRect();
              const standard = document
                .querySelectorAll("harborline-card")[4]
                .shadowRoot!.querySelector(".card-header__identity")!;
              const standardGap = parseFloat(
                getComputedStyle(standard).columnGap,
              );
              const surface = root
                .querySelector("ha-card")!
                .getBoundingClientRect();
              return {
                icon: {
                  name: icon.getAttribute("icon"),
                  visible:
                    getComputedStyle(icon).display !== "none" &&
                    iconRect.width === 18 &&
                    iconRect.height === 18 &&
                    iconRect.left >= surface.left &&
                    iconRect.right <= bounds.left &&
                    iconRect.right <= surface.right &&
                    iconRect.top >= surface.top &&
                    iconRect.bottom <= surface.bottom,
                },
                identityGap: copyRect.left - iconRect.right,
                standardGap,
                logoGaps: groups.map((group) =>
                  parseFloat(getComputedStyle(group).columnGap),
                ),
                separatorMargins: [
                  separatorStyle.marginInlineStart,
                  separatorStyle.marginInlineEnd,
                ],
                separatorVisible:
                  separatorBounds.left >= bounds.left - 1 &&
                  separatorBounds.right <= bounds.right + 1 &&
                  separatorBounds.top >= bounds.top - 1 &&
                  separatorBounds.bottom <= bounds.bottom + 1,
                iconRect: [
                  iconRect.x,
                  iconRect.y,
                  iconRect.width,
                  iconRect.height,
                ],
                titleRect: [bounds.x, bounds.y, bounds.width, bounds.height],
                groupRects: groups.map((group) => {
                  const r = group.getBoundingClientRect();
                  return [r.x, r.y, r.width, r.height];
                }),
                separation: groups.map((group) => {
                  const image = group.querySelector("img")!;
                  const range = document.createRange();
                  range.selectNode(group.lastChild!);
                  return (
                    range.getBoundingClientRect().left -
                    image.getBoundingClientRect().right
                  );
                }),
                groups: groups.map((group) => ({
                  label: group.textContent,
                  visible:
                    group.getBoundingClientRect().right <= bounds.right + 1 &&
                    group.getBoundingClientRect().left >= bounds.left - 1,
                  image: !!group.querySelector("img")?.naturalWidth,
                })),
                target: [trigger.width, trigger.height],
                titleFont: getComputedStyle(title).fontSize,
                offset: Math.abs(
                  chevron.top +
                    chevron.height / 2 -
                    (bounds.top + bounds.height / 2),
                ),
                subtitle: root.querySelector(".card-header__subtitle")
                  ?.textContent,
                accessible: root
                  .querySelector("ha-card")
                  ?.getAttribute("aria-label"),
                height: root.querySelector("ha-card")!.getBoundingClientRect()
                  .height,
              };
            });
            assert.deepEqual(
              geometry.icon,
              { name: "mdi:hockey-puck", visible: true },
              JSON.stringify(geometry),
            );
            assert.equal(
              geometry.identityGap,
              geometry.standardGap,
              "Paired icon uses ordinary pill spacing",
            );
            assert(
              geometry.logoGaps.every((gap) => gap === 5) &&
                geometry.separation.every((gap) => gap >= 4.9),
              "Each logo and abbreviation is visibly separated",
            );
            assert.deepEqual(geometry.separatorMargins, ["4px", "4px"]);
            assert(
              geometry.separatorVisible,
              JSON.stringify({ font, allocation, geometry }),
            );
            assert.deepEqual(
              geometry.groups,
              [
                { label: "OWL", visible: true, image: true },
                { label: "FOX", visible: true, image: true },
              ],
              JSON.stringify({ font, allocation, geometry }),
            );
            assert(
              geometry.offset <= 2,
              "Chevron aligned to title: " + geometry.offset,
            );
            assert.equal(geometry.subtitle, "Short status · Live");
            assert(
              geometry.accessible?.includes(
                "A long full subtitle which is accessible",
              ),
            );
            assert.equal(geometry.height, 64);
            assert.equal(geometry.titleFont, "12px");
            assert.deepEqual(geometry.target, [44, 44]);
            if (process.env.HARBORLINE_PILL_PROOF) {
              await mkdir(process.env.HARBORLINE_PILL_PROOF, {
                recursive: true,
              });
              await pairing.screenshot({
                path:
                  process.env.HARBORLINE_PILL_PROOF +
                  "/" +
                  (process.env.HARBORLINE_BASE_WEBKIT === "1"
                    ? "webkit"
                    : "chromium") +
                  "-" +
                  width +
                  "-" +
                  colorScheme +
                  "-" +
                  font.replace(/[^a-z-]/gi, "") +
                  "-" +
                  allocation +
                  ".png",
              });
            }
          }
        }
        await pairing.evaluate((el) =>
          el.style.removeProperty("--harborline-font-ui"),
        );
        await pairing.evaluate((el) => {
          (el as unknown as { hass: object }).hass = {
            states: {
              "sensor.paired": {
                state: "Long state",
                attributes: {
                  title: "OWL against FOX",
                  logos: [
                    { url: "/logo.svg", alt: "Fox Club", label: "FOX" },
                    { url: "/broken-logo.svg", alt: "Owl Club", label: "OWL" },
                  ],
                },
              },
            },
          };
        });
        const broken = pairing.locator(".embedded-pill-logo-group").first();
        await broken.getByText("OWL", { exact: true }).waitFor();
        await broken.locator("img").waitFor({ state: "detached" });
        const stillVisible = pairing
          .locator(".embedded-pill-logo-group")
          .last();
        assert.equal(await stillVisible.innerText(), "FOX");
        assert(await pairing.locator(".card-header__icon").isVisible());
        assert.equal(
          await stillVisible.locator("img").getAttribute("alt"),
          "Fox Club",
        );
        await pairing.evaluate((el) => {
          (el as unknown as { hass: object }).hass = {
            states: {
              "sensor.paired": {
                state: "Status",
                attributes: {
                  title: "OWL vs FOX",
                  logos: [
                    { url: "/logo.svg", alt: "Unrelated", label: "DOG" },
                    { url: "/logo.svg", alt: "Fox Club", label: "FOX" },
                  ],
                },
              },
            },
          };
        });
        assert.equal(await pairing.locator(".embedded-pill-logo").count(), 0);
        assert(await pairing.locator(".card-header__icon").isVisible());
        assert.equal(
          await pairing.locator(".card-header__title").innerText(),
          "OWL vs FOX",
        );
        assert.equal(
          await pairing
            .locator("button[data-harborline-action]")
            .getAttribute("aria-description"),
          "Status",
        );
        await pairing.evaluate((el) => {
          (el as unknown as { hass: object }).hass = {
            states: {
              "sensor.paired": { state: "unavailable", attributes: {} },
            },
          };
        });
        await pairing.getByText("Unavailable", { exact: true }).waitFor();
        assert.equal(
          await pairing.locator(".card-header__icon").getAttribute("icon"),
          "mdi:hockey-puck",
        );
        assert(await pairing.locator(".card-header__icon").isVisible());
        await pairing.evaluate((el) => {
          const pill = el as unknown as {
            setConfig: (config: object) => void;
            hass: object;
          };
          pill.setConfig({
            variant: "pill",
            title: "Matchup",
            pill_entity: "sensor.paired",
            show_chevron: false,
            tap_action: { action: "navigate", navigation_path: "/fixture" },
          });
          pill.hass = {
            states: {
              "sensor.paired": {
                state: "Detailed full state",
                attributes: {
                  title: "OWL @ FOX",
                  logos: [
                    { url: "/logo.svg", alt: "Owl Club" },
                    { url: "/logo.svg", alt: "Fox Club" },
                  ],
                },
              },
            },
          };
        });
        await pairing
          .getByRole("button", { name: "OWL @ FOX", exact: true })
          .waitFor();
        assert.equal(
          await pairing
            .getByRole("button", { name: "OWL @ FOX", exact: true })
            .getAttribute("aria-description"),
          "Detailed full state",
        );
        await pairing.evaluate((el) => el.remove());
        const pill = base.nth(3).locator("ha-card");
        assert.equal(
          await pill.getAttribute("data-harborline-surface"),
          "pill",
        );
        const rect = await pill.boundingBox();
        assert(rect && rect.height >= 64 && rect.height <= 66);
        // The public Harborline Theme exposes --harborline-tint, not the
        // older feature-local --harborline-ui-tint alias. A generic pill must
        // use the same tint even when no feature card has defined the alias.
        const colors = await pill.evaluate((el, mode) => {
          const root = document.documentElement;
          const color = () => getComputedStyle(el).backgroundColor;
          root.style.setProperty("--secondary-background-color", "#e8e5db");
          const stock = color();
          root.style.setProperty(
            "--harborline-tint",
            mode === "dark" ? "#24354b" : "#e7eef7",
          );
          const theme = color();
          root.style.setProperty("--harborline-ui-tint", "#abc123");
          const explicit = color();
          return { stock, theme, explicit };
        }, colorScheme);
        assert.equal(
          colors.stock,
          "rgb(232, 229, 219)",
          "Stock theme fallback",
        );
        assert.equal(
          colors.theme,
          colorScheme === "dark" ? "rgb(36, 53, 75)" : "rgb(231, 238, 247)",
          "Generic pill uses public Harborline semantic tint",
        );
        assert.equal(
          colors.explicit,
          "rgb(171, 193, 35)",
          "Explicit alias remains supported",
        );
        await base.nth(3).getByRole("button", { name: "Jarvis" }).click();
        assert.deepEqual(
          await page.evaluate(
            () =>
              (window as unknown as { assistActions: unknown[] }).assistActions,
          ),
          [
            {
              action: "tap",
              config: {
                tap_action: {
                  action: "assist",
                  pipeline_id: "last_used",
                  start_listening: true,
                },
              },
            },
          ],
        );
        await mkdir(".local/render-proof", { recursive: true });
        await checkNativeControlStyles(page, width, colorScheme);
        await verifyWaterConditions(page);
        await page.goto("http://127.0.0.1:" + address.port + "/?missing");
        await base
          .nth(1)
          .getByRole("status")
          .getByText("Calendar Card Pro unavailable", { exact: true })
          .waitFor();
        assert.equal(await page.locator("calendar-card-pro").count(), 0);
        await page.evaluate(() => {
          for (const config of [
            {
              title: "Responsive camera",
              content_inset: "full-bleed",
              card: {
                type: "picture-entity",
                entity: "camera.fixture",
                aspect_ratio: "1.1:1",
              },
              compact_media: { aspect_ratio: "4:3" },
            },
            {
              content_inset: "full-bleed",
              card: { type: "custom:weather-radar-card", height: "224px" },
              compact_media: { height: "264px" },
            },
          ]) {
            const host = document.createElement(
              "harborline-card",
            ) as HTMLElement & {
              setConfig(config: unknown): void;
              hass: unknown;
            };
            host.dataset.fixtureMedia = config.card.type;
            host.setConfig(config);
            host.hass = { states: {} };
            document.querySelector("main")!.append(host);
          }
        });
        const responsive = page
          .locator("harborline-card")
          .filter({ hasText: "Responsive camera" });
        const radarHost = page.locator(
          'harborline-card[data-fixture-media="custom:weather-radar-card"]',
        );
        const radar = radarHost.locator("weather-radar-card");
        const cameraControl = responsive.locator(
          "hui-picture-entity-card button",
        );
        await cameraControl.waitFor();
        await radar.waitFor();
        const ratio = () =>
          cameraControl.evaluate(
            (el) =>
              el.getBoundingClientRect().width /
              el.getBoundingClientRect().height,
          );
        assert(Math.abs((await ratio()) - (width <= 700 ? 4 / 3 : 1.1)) < 0.02);
        assert.equal(
          await radar.evaluate((el) => el.getBoundingClientRect().height),
          width <= 700 ? 264 : 224,
        );
        await radar.evaluate((el) =>
          el.setAttribute("data-stable-fixture", "yes"),
        );
        await page.setViewportSize({
          width: width <= 700 ? 400 : 1300,
          height: 900,
        });
        assert.equal(await radar.getAttribute("data-stable-fixture"), "yes");
        await radarHost.evaluate((host) => {
          (host as HTMLElement & { hass: unknown }).hass = { states: {} };
        });
        assert.equal(await radar.getAttribute("data-stable-fixture"), "yes");
        await page.setViewportSize({
          width: width <= 700 ? 1000 : 390,
          height: 900,
        });
        await radarHost.evaluate(
          async (el, desired) => {
            const until = performance.now() + 3000;
            while (performance.now() < until) {
              const radar = el.shadowRoot!.querySelector("weather-radar-card");
              if (radar?.getBoundingClientRect().height === desired) return;
              await new Promise(requestAnimationFrame);
            }
            throw Error("Radar height did not respond");
          },
          width <= 700 ? 224 : 264,
        );
        await responsive.evaluate(
          async (el, desired) => {
            const root = el.shadowRoot!;
            const until = performance.now() + 3000;
            while (performance.now() < until) {
              const rect = root
                .querySelector("hui-picture-entity-card button")
                ?.getBoundingClientRect();
              if (rect && Math.abs(rect.width / rect.height - desired) < 0.02)
                return;
              await new Promise(requestAnimationFrame);
            }
            throw Error("Camera ratio did not respond");
          },
          width <= 700 ? 1.1 : 4 / 3,
        );
        assert.deepEqual(errors, []);
        await page.close();
      }
  } finally {
    await browser.close();
  }
} finally {
  server.close();
}
console.log(
  "PASS native camera full bleed, accent swoosh, whole-card drawer and Assist pill at phone/desktop light/dark",
);
