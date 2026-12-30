import assert from "node:assert/strict";
import { resolve } from "node:path";
import type { Locator, Page } from "playwright";

type Box = { x: number; y: number; width: number; height: number };
async function one(page: Page, selector: string) {
  const card = page.locator(selector);
  await card.first().waitFor({ state: "visible" });
  assert.equal(await card.count(), 1, selector + " mounted once");
  return card;
}
async function box(card: Locator): Promise<Box> {
  const rect = await card.boundingBox();
  assert(rect && rect.width > 0 && rect.height > 0);
  return rect;
}
const sameRow = (a: Box, b: Box) => Math.abs(a.y - b.y) <= 2;
const before = (a: Box, b: Box) =>
  (sameRow(a, b) && a.x < b.x) || a.y + 1 < b.y;

async function assertPresentation(card: Locator, full: string) {
  const width = await card.evaluate((element) => {
    const rendered =
      element.shadowRoot?.querySelector(
        "harborline-weather, harborline-team-scoreboard",
      ) ?? element;
    return rendered.clientWidth;
  });
  const expected = width <= 280 ? ".home-status-pill" : full;
  await card.locator(expected).waitFor({ state: "visible" });
  assert.equal(
    await card.locator(width <= 280 ? full : ".home-status-pill").count(),
    0,
  );
}

async function checkGeometry(page: Page, viewport: number, proof: string) {
  await one(page, "hui-sections-view");
  const errors = await page
    .locator("hui-error-card:visible")
    .evaluateAll((nodes) =>
      nodes.map((node) => {
        const ancestry: string[] = [];
        let parent: Element | null = node;
        while (parent) {
          ancestry.push(parent.localName);
          const root = parent.getRootNode();
          parent =
            parent.parentElement ??
            (root instanceof ShadowRoot ? root.host : null);
        }
        return {
          message: node.shadowRoot?.textContent ?? node.textContent,
          ancestry,
        };
      }),
    );
  assert.equal(
    errors.length,
    0,
    proof + ": native card errors " + JSON.stringify(errors),
  );
  const measured = await page.locator("ha-card:visible").evaluateAll((nodes) =>
    nodes.map((node) => {
      const rect = node.getBoundingClientRect();
      return {
        x: rect.x,
        right: rect.right,
        width: rect.width,
        height: rect.height,
      };
    }),
  );
  assert(measured.length > 0);
  for (const item of measured) {
    assert(item.width > 0 && item.height > 0, proof + ": empty card");
    assert(item.x >= -2 && item.right <= viewport + 2, proof + ": overflow");
  }
  const titles = await page
    .locator(
      "[data-harborline-card] h1:visible, [data-harborline-card] h2:visible, [data-harborline-card] h3:visible",
    )
    .evaluateAll((nodes) =>
      nodes.map((node) => ({
        width: node.scrollWidth,
        client: node.clientWidth,
      })),
    );
  for (const title of titles)
    assert(title.width <= title.client + 2, proof + ": clipped card heading");
  const scrollWidth = await page.evaluate(
    () => document.documentElement.scrollWidth,
  );
  assert(scrollWidth <= viewport + 2, proof + ": document overflow");
}

/** Exercise the real native Sections frontend, not a mock CSS grid. The
 * fixtures deliberately show both rail and paired placements in distinct
 * synthetic views; neither is a breakpoint duplicate within one dashboard view. */
export async function checkNativeComposition(
  page: Page,
  origin: URL,
  route: string,
  width: number,
  palette: "light" | "dark",
  artifactRoot: string,
  themed: boolean,
) {
  const proof = width + "-" + palette;
  const visit = async (path: string) => {
    await page.goto(new URL(`/${route}/${path}`, origin).href);
    await page.locator("hui-sections-view").waitFor({ state: "visible" });
    if (themed) {
      const preference = { theme: "Harborline", dark: palette === "dark" };
      await page.waitForFunction(() => {
        const app = document.querySelector("home-assistant") as unknown as {
          hass?: { connection?: unknown; themes?: unknown };
        } | null;
        return Boolean(app?.hass?.connection && app.hass.themes);
      });
      await page.evaluate(async (value) => {
        const app = document.querySelector("home-assistant") as unknown as {
          hass: {
            connection: {
              sendMessagePromise: (
                message: Record<string, unknown>,
              ) => Promise<unknown>;
            };
          };
        };
        await app.hass.connection.sendMessagePromise({
          type: "frontend/set_user_data",
          key: "theme",
          value,
        });
      }, preference);
      await page.waitForFunction((expected) => {
        const app = document.querySelector("home-assistant") as unknown as {
          hass?: {
            selectedTheme?: { theme?: string; dark?: boolean };
            themes?: { darkMode?: boolean };
          };
        } | null;
        return (
          app?.hass?.selectedTheme?.theme === expected.theme &&
          app.hass.selectedTheme.dark === expected.dark &&
          app.hass.themes?.darkMode === expected.dark
        );
      }, preference);
    }
    await one(page, "harborline-header");
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
  };
  const capture = async (name: string) => {
    await page.screenshot({
      path: resolve(artifactRoot, `composed-${name}-${proof}.png`),
      animations: "disabled",
      fullPage: true,
    });
    await checkGeometry(page, width, name + "-" + proof);
  };

  await visit("fixture-home-rail");
  const calendar = await one(
    page,
    "harborline-card:has([data-harborline-accent-card])",
  );
  const climate = await one(page, "harborline-climate");
  const current = await one(page, "harborline-weather");
  const security = await one(page, "harborline-security-summary");
  const hockey = await one(page, "harborline-team-scoreboard");
  await assertPresentation(current, ".card.weather");
  await assertPresentation(security, ".card.security");
  await assertPresentation(hockey, ".card.scoreboard");
  await climate.getByText("Unavailable zone", { exact: true }).waitFor();
  assert.equal(
    await climate
      .locator(".desk-climate-zone.is-offline :is(button, select)")
      .count(),
    0,
  );
  const [calBox, climateBox, weatherBox, securityBox, hockeyBox] =
    await Promise.all([calendar, climate, current, security, hockey].map(box));
  assert(before(calBox, climateBox));
  assert(before(weatherBox, securityBox) && before(securityBox, hockeyBox));
  if (width >= 1366) {
    assert(calBox.width > weatherBox.width * 1.7, "Primary/right rail ratio");
    assert(calBox.x < weatherBox.x && sameRow(calBox, weatherBox));
    assert.equal(Math.round(calBox.x), Math.round(climateBox.x));
    assert.equal(Math.round(weatherBox.x), Math.round(hockeyBox.x));
    assert(weatherBox.width > 280, "Desktop rail keeps full presentation");
    await current.locator(".card.weather").waitFor();
  }
  await calendar.getByRole("button", { name: "View calendar" }).waitFor();
  await capture("home-rail");

  await visit("fixture-home-paired");
  const paired = await Promise.all([
    one(page, "harborline-security-summary"),
    one(page, "harborline-weather"),
    one(page, "harborline-team-scoreboard"),
    one(page, "harborline-card:has([data-harborline-surface=pill])"),
  ]);
  for (const card of paired.slice(0, 3))
    await card.locator(".home-status-pill").waitFor();
  if (themed) {
    const pills = [
      ...paired.slice(0, 3).map((card) => card.locator(".home-status-pill")),
      paired[3].locator('ha-card[data-harborline-surface="pill"]'),
    ];
    // Native ha-card can animate its background during theme initialization.
    // Await the actual public theme tint on each pill, not a fixed delay or
    // a relaxed tolerance; a wrong final color still fails the regression.
    const backgrounds = await Promise.all(
      pills.map((pill) =>
        pill.evaluate(async (el) => {
          const tint = getComputedStyle(el)
            .getPropertyValue("--harborline-tint")
            .trim();
          const parts = tint.slice(1).match(/.{2}/g) ?? [];
          const expected = `rgb(${parts.map((part) => parseInt(part, 16)).join(", ")})`;
          const deadline = performance.now() + 3000;
          let actual = getComputedStyle(el).backgroundColor;
          while (actual !== expected && performance.now() < deadline) {
            await new Promise<void>((resolve) =>
              requestAnimationFrame(() => resolve()),
            );
            actual = getComputedStyle(el).backgroundColor;
          }
          return { actual, expected, tint };
        }),
      ),
    );
    for (const item of backgrounds) {
      assert.match(item.tint, /^#[0-9a-f]{6}$/i);
      assert.equal(
        item.actual,
        item.expected,
        proof + " native compact pill uses the exact public theme tint",
      );
    }
    assert.equal(
      new Set(backgrounds.map((item) => item.actual)).size,
      1,
      proof + " all four native compact pills share the theme tint",
    );
  }
  const pairBoxes = await Promise.all(paired.map(box));
  assert(sameRow(pairBoxes[0], pairBoxes[1]));
  assert(sameRow(pairBoxes[2], pairBoxes[3]));
  assert(
    before(pairBoxes[0], pairBoxes[1]) && before(pairBoxes[1], pairBoxes[2]),
  );
  assert(before(pairBoxes[2], pairBoxes[3]));
  assert(
    Math.abs(pairBoxes[0].width - pairBoxes[1].width) <= 2 &&
      Math.abs(pairBoxes[2].width - pairBoxes[3].width) <= 2,
    "Two equal-width cards per row",
  );
  const game = paired[2].getByRole("button").first();
  await game.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Game Details" });
  await dialog.waitFor();
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await game.and(page.locator(":focus")).waitFor();
  await capture("home-paired");

  await page.route("**/local/fixture-pill-logo.svg", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><circle cx="8" cy="8" r="7" fill="blue"/></svg>',
    }),
  );
  await page.route("https://a.espncdn.com/i/teamlogos/fixture/*.png", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><circle cx="20" cy="20" r="18" fill="blue"/></svg>',
    }),
  );
  await visit("fixture-home-generic");
  const generic = page.locator("harborline-card");
  assert.equal(await generic.count(), 4);
  for (const [index, expected] of [
    "Secure & Disarmed",
    "66°F · Partly cloudy",
    "Sat 7 PM",
  ].entries()) {
    const pill = generic
      .nth(index)
      .locator('ha-card[data-harborline-surface="pill"]');
    await pill.waitFor({ state: "visible" });
    assert((await pill.innerText()).includes(expected));
    const bounds = await box(pill);
    assert(Math.abs(bounds.height - 64) <= 1);
    assert.equal(
      await generic
        .nth(index)
        .locator(
          "harborline-security-summary, harborline-weather, harborline-team-scoreboard",
        )
        .count(),
      0,
    );
  }
  const pairedIcon = generic.nth(2).locator(".card-header__icon");
  await pairedIcon.waitFor({ state: "visible" });
  assert.equal(await pairedIcon.getAttribute("icon"), "mdi:hockey-puck");
  assert(
    await pairedIcon.evaluate((icon) => {
      const bounds = icon.getBoundingClientRect();
      const title = icon
        .parentElement!.querySelector(".card-header__title")!
        .getBoundingClientRect();
      return (
        bounds.width === 18 &&
        bounds.height === 18 &&
        Math.abs(title.left - bounds.right - 8) <= 0.5
      );
    }),
    "Generic paired pills retain the standard eight-pixel leading icon gap",
  );
  const pairedTitle = generic.nth(2).locator(".card-header__title");
  await pairedTitle
    .locator(".embedded-pill-logo")
    .last()
    .evaluate(async (el) => {
      await (el as HTMLImageElement).decode();
    });
  const pairedGeometry = await pairedTitle.evaluate((el) => {
    const bounds = el.getBoundingClientRect();
    return Array.from(el.querySelectorAll(".embedded-pill-logo-group")).map(
      (group) => ({
        label: group.textContent,
        visible: group.getBoundingClientRect().right <= bounds.right + 1,
        image: !!group.querySelector("img"),
        gap: getComputedStyle(group).columnGap,
      }),
    );
  });
  assert.deepEqual(pairedGeometry, [
    { label: "OWL", visible: true, image: true, gap: "5px" },
    { label: "FOX", visible: true, image: true, gap: "5px" },
  ]);
  const separator = pairedTitle.locator(".embedded-pill-logo-separator");
  assert.deepEqual(
    await separator.evaluate((element) => {
      const style = getComputedStyle(element);
      return [style.marginInlineStart, style.marginInlineEnd];
    }),
    ["4px", "4px"],
  );
  const genericGame = generic
    .nth(2)
    .getByRole("button", { name: "Open game details" });
  await genericGame.focus();
  await page.keyboard.press("Enter");
  const genericDialog = page.getByRole("dialog", { name: "Game details" });
  await genericDialog.waitFor();
  const gameDetails = genericDialog.locator("harborline-team-scoreboard");
  await gameDetails.locator(".scoreboard-modal").waitFor();
  assert.equal(await gameDetails.locator(".scoreboard-side").count(), 2);
  assert.deepEqual(
    await gameDetails.locator(".scoreboard-score").allTextContents(),
    ["3", "2"],
  );
  const logos = gameDetails.locator(".scoreboard-team-logo img");
  assert.equal(await logos.count(), 2);
  for (const logo of await logos.all()) {
    await logo.evaluate(async (el) => (el as HTMLImageElement).decode());
  }
  for (const value of [
    "Owl club",
    "Fox club",
    "Fixture Arena",
    "OWL shot blocked <fixture>",
  ])
    await gameDetails.getByText(value, { exact: true }).waitFor();
  await gameDetails
    .getByRole("group", { name: "Shots on goal: OWL 12, FOX 10" })
    .waitFor();
  await gameDetails.getByRole("link", { name: /ESPN\+/ }).waitFor();
  await gameDetails.getByRole("link", { name: /Game page on ESPN/ }).waitFor();
  assert.match(
    await gameDetails.locator(".scoreboard-status").innerText(),
    /2nd 04:21/,
  );
  assert.equal(
    await genericDialog
      .getByRole("button", { name: "Open game details" })
      .count(),
    0,
    "First drawer must include all details without another disclosure",
  );
  await page.screenshot({
    path: resolve(artifactRoot, `composed-home-game-drawer-${proof}.png`),
    animations: "disabled",
  });
  await page.keyboard.press("Escape");
  await genericDialog.waitFor({ state: "hidden" });
  await page.waitForURL((url) => !url.hash);
  await genericGame.and(page.locator(":focus")).waitFor();
  assert(await genericGame.evaluate((el) => el.matches(":focus-visible")));
  // Mouse/pointer closure restores semantic focus but does not retain the
  // keyboard decoration from the earlier keyboard-opened drawer.
  await genericGame.click();
  await genericDialog.getByRole("button", { name: "Close details" }).click();
  await genericDialog.waitFor({ state: "hidden" });
  await page.waitForURL((url) => !url.hash);
  await genericGame.and(page.locator(":focus")).waitFor();
  assert.deepEqual(
    await genericGame.evaluate((el) => ({
      marker: el.hasAttribute("data-harborline-pointer-focus"),
      outline: getComputedStyle(el).outlineStyle,
    })),
    { marker: true, outline: "none" },
  );
  await capture("home-generic");
  const securityPill = generic
    .nth(0)
    .getByRole("button", { name: "Open security details" });
  await securityPill.click();
  const securityDrawer = page.getByRole("dialog", {
    name: "Security details",
  });
  const summary = securityDrawer.locator("harborline-security-summary");
  await summary.waitFor({ state: "visible" });
  await summary.getByText("Disarmed", { exact: true }).waitFor();
  await summary.getByText("All closed", { exact: true }).waitFor();
  assert.equal(
    await summary.locator("ha-card[data-harborline-card]").count(),
    1,
  );
  await page.screenshot({
    path: resolve(artifactRoot, `composed-home-security-drawer-${proof}.png`),
    animations: "disabled",
  });
  await page.keyboard.press("Escape");
  await securityDrawer.waitFor({ state: "hidden" });
  await securityPill.and(page.locator(":focus")).waitFor();
  await page.waitForURL((url) => !url.hash);
  await generic.nth(1).locator("button[data-harborline-action]").click();
  await page.waitForURL((url) => url.pathname.endsWith("/weather"));

  await visit("fixture-home-generic-wide");
  const wide = page.locator("harborline-card");
  assert.equal(await wide.count(), 3);
  for (const [index, child] of [
    "harborline-security-summary",
    "harborline-weather",
    "harborline-team-scoreboard",
  ].entries()) {
    try {
      await wide.nth(index).locator(child).waitFor({ state: "visible" });
    } catch (error) {
      console.error(
        "GENERIC_WIDE_DIAGNOSTIC",
        await wide.evaluateAll((nodes) =>
          nodes.map((node) => ({
            width: node.getBoundingClientRect().width,
            height: node.getBoundingClientRect().height,
            title: node.shadowRoot
              ?.querySelector("ha-card")
              ?.getAttribute("aria-label"),
            wideHidden: node.shadowRoot
              ?.querySelector(".embedded-card-wide")
              ?.hasAttribute("hidden"),
            wideChild: node.shadowRoot?.querySelector(".embedded-card-wide")
              ?.firstElementChild?.localName,
            registered: [
              "harborline-weather",
              "harborline-security-summary",
              "harborline-team-scoreboard",
            ].map((tag) => Boolean(customElements.get(tag))),
          })),
        ),
      );
      throw error;
    }
    assert.equal(await wide.nth(index).locator(child).count(), 1);
    await wide
      .nth(index)
      .locator('ha-card[data-harborline-surface="pill"]')
      .waitFor({ state: "hidden" });
  }
  await capture("home-generic-wide");

  await visit("fixture-home-generic-no-game");
  const noGamePill = await one(page, "harborline-card");
  await noGamePill.getByText("No game listed", { exact: true }).waitFor();
  await noGamePill.getByRole("button", { name: "Open game details" }).click();
  await page
    .getByRole("dialog", { name: "Game details" })
    .getByText("No game listed", { exact: true })
    .waitFor();
  await page.keyboard.press("Escape");
  await capture("home-generic-no-game");

  await visit("fixture-weather-grid");
  const station = await one(page, "harborline-weather");
  const radar = await one(page, "hui-markdown-card");
  const camera = await one(
    page,
    "harborline-card:has(hui-picture-entity-card)",
  );
  const forecasts = page.locator("harborline-weather-forecast");
  await forecasts.first().waitFor();
  assert.equal(await forecasts.count(), 2, "One hourly and one daily forecast");
  const trends = page.locator("harborline-weather-details");
  await trends.first().waitFor();
  assert.equal(await trends.count(), 2, "One wind and one sky dataset");
  const rain = await one(page, "harborline-weather-rain");
  const history = await one(page, "harborline-weather-history");
  const weatherBoxes = await Promise.all(
    [
      station,
      radar,
      camera,
      forecasts.nth(0),
      forecasts.nth(1),
      trends.nth(0),
      rain,
      trends.nth(1),
      history,
    ].map(box),
  );
  for (let i = 1; i < weatherBoxes.length; i++)
    assert(
      before(weatherBoxes[i - 1], weatherBoxes[i]),
      "Weather card order " + i,
    );
  if (width >= 1366) {
    const [station, radar, camera, hourly, daily, wind, rain, sky] =
      weatherBoxes;
    assert(sameRow(station, radar) && sameRow(radar, camera));
    assert(
      radar.width > station.width && Math.abs(radar.width - camera.width) <= 2,
    );
    assert(sameRow(hourly, daily) && daily.width > hourly.width);
    assert(sameRow(wind, rain) && sameRow(rain, sky));
    assert(
      Math.abs(wind.width - rain.width) <= 2 &&
        Math.abs(rain.width - sky.width) <= 2,
    );
  }
  await capture("weather");

  if (width === 390 && process.env.HARBORLINE_DISPOSABLE_HA === "1") {
    const scrollPage = await page.context().newPage();
    const parentViewport = page.viewportSize();
    if (parentViewport) await scrollPage.setViewportSize(parentViewport);
    try {
      await scrollPage.goto(
        new URL(`/${route}/fixture-station-history-scroll`, origin).href,
      );
      await scrollPage
        .locator("hui-sections-view")
        .waitFor({ state: "visible" });
      const { checkStationHistoryScrollNative } =
        await import("./station-history-scroll-native.ts");
      await checkStationHistoryScrollNative(scrollPage, origin, proof);
    } finally {
      await scrollPage.close();
    }
  }

  await visit("fixture-appliances-grid");
  const appliances = page.locator("harborline-appliances");
  // Mobile first-paint deliberately holds each card's content while its
  // stylesheet/font requests settle; the custom host already has a box.
  // Await the actual, uniquely named launchers in all three authored cards
  // before measuring their real rendered geometry or counting actions.
  for (const [index, kind] of ["washer", "dryer", "dishwasher"].entries())
    await appliances
      .nth(index)
      .getByRole("button", {
        name: "Open Demo " + kind + " details",
        exact: true,
      })
      .waitFor({ state: "visible" });
  assert.equal(await appliances.count(), 3);
  assert.deepEqual(
    await appliances.evaluateAll((cards) =>
      cards.map((card) => card.hasAttribute("data-harborline-layout-pending")),
    ),
    [false, false, false],
    "All three real appliance shells have finished first paint",
  );
  const applianceBoxes = await Promise.all(
    [0, 1, 2].map((n) => box(appliances.nth(n))),
  );
  assert(
    before(applianceBoxes[0], applianceBoxes[1]) &&
      before(applianceBoxes[1], applianceBoxes[2]),
  );
  if (width >= 1366)
    assert(
      sameRow(applianceBoxes[0], applianceBoxes[1]) &&
        sameRow(applianceBoxes[1], applianceBoxes[2]),
    );
  assert.equal(
    await appliances
      .getByRole("button", { name: /Open Demo .* details/ })
      .count(),
    3,
  );
  await one(page, "hui-history-graph-card");
  await capture("appliances");
  console.log("PASS composed native Sections", proof);
}
