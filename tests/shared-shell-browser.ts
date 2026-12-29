import assert from "node:assert/strict";
import type { Locator, Page } from "playwright";
import type { HomeAssistant, LovelaceCard } from "../src/types.js";

const selector = "ha-card[data-harborline-card]:visible";

/** Home Assistant animates newly inserted ha-cards; measure final geometry, not a transition frame. */
export async function waitForCardShellMeasurements(
  scope: Locator | Page,
  proof: string,
) {
  const locator = scope.locator(selector);
  await locator.first().waitFor({ state: "visible" });
  await scope
    .locator("[data-harborline-layout-pending]:visible")
    .first()
    .waitFor({ state: "hidden" });
  await locator.evaluateAll(async (cards, label) => {
    await document.fonts.ready;
    const deadline = performance.now() + 5_000;
    while (true) {
      const pending = cards.flatMap((card) => {
        if (!card.isConnected) return [];
        const style = getComputedStyle(card);
        const host = (card.getRootNode() as ShadowRoot).host?.localName;
        const kind = card.getAttribute("data-harborline-surface");
        const transition = card
          .getAnimations()
          .some(
            (animation) =>
              animation instanceof CSSTransition &&
              animation.playState !== "finished" &&
              animation.playState !== "idle",
          );
        if (kind === "standard") {
          const bleed =
            card.getAttribute("data-harborline-inset") === "full-bleed";
          const header = card.querySelector(
            ':scope > [data-harborline-pattern="card-header"]',
          );
          const block = style.getPropertyValue("--ds-card-block-inset").trim();
          const inline = style
            .getPropertyValue("--ds-card-inline-inset")
            .trim();
          const expected = bleed && !header ? ["0px", "0px"] : [block, inline];
          if (
            style.paddingBlockStart !== expected[0] ||
            style.paddingInlineStart !== expected[1]
          )
            return [
              `${host}: ${style.paddingBlockStart}/${style.paddingInlineStart} instead of ${expected.join("/")}`,
            ];
        }
        return transition ? [`${host}: native CSS transition`] : [];
      });
      if (!pending.length) return;
      if (performance.now() >= deadline)
        throw Error(
          `${label}: CardShell styles did not settle (${pending.join(", ")})`,
        );
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => resolve()),
      );
    }
  }, proof);
}

export async function checkSharedShellStyles(
  scope: Locator | Page,
  proof: string,
  expectedWeatherDetails: boolean,
  themedFonts = false,
) {
  await waitForCardShellMeasurements(scope, proof);
  const locator = scope.locator(selector);
  const shapes = await locator.evaluateAll((cards) =>
    cards.map((card) => {
      const style = getComputedStyle(card);
      const owner = (card.getRootNode() as ShadowRoot).host;
      const header = card.querySelector(
        ':scope > [data-harborline-pattern="card-header"]',
      );
      const title = header?.querySelector("[data-harborline-title]");
      const trigger = header?.querySelector(
        ".card-surface__trigger:not([data-harborline-action-text])",
      );
      const chevron = trigger?.querySelector("svg");
      const type = card.getAttribute("data-harborline-surface");
      const titleStyle = title && getComputedStyle(title);
      const children = Array.from(card.children);
      const origin = card.getBoundingClientRect();
      const box = (node: Element | null | undefined) => {
        const b = node?.getBoundingClientRect();
        return b ? [b.x - origin.x, b.y - origin.y, b.width, b.height] : null;
      };
      return {
        host: owner?.localName ?? "",
        type,
        inset: card.getAttribute("data-harborline-inset"),
        density: card.getAttribute("data-harborline-header-density"),
        triggerHeight: header
          ?.querySelector("button[data-harborline-action]")
          ?.getBoundingClientRect().height,
        coarse: matchMedia("(pointer: coarse)").matches,
        headerBox: box(header),
        triggerBox: box(trigger),
        chevronBox: box(chevron),
        iconBox: box(header?.querySelector(".card-header__icon")),
        titleBox: box(title),
        subtitleBox: box(header?.querySelector(".card-header__subtitle")),
        artwork: style.backgroundImage !== "none",
        compact: card.classList.contains("compact"),
        hostWidth: window.innerWidth,
        padding: style.padding,
        border: [
          style.borderTopWidth,
          style.borderTopStyle,
          style.borderTopColor,
        ],
        radius: style.borderTopLeftRadius,
        background: style.backgroundColor,
        color: style.color,
        headerCount: children.filter((child) =>
          child.matches('[data-harborline-pattern="card-header"]'),
        ).length,
        iconCount: header?.querySelectorAll(".card-header__icon").length ?? 0,
        arrowCount:
          header?.querySelectorAll(".card-surface__trigger").length ?? 0,
        bodyCount: children.filter((child) =>
          child.hasAttribute("data-harborline-card-content"),
        ).length,
        headerBeforeBody:
          !header ||
          children.indexOf(header) <
            children.findIndex((child) =>
              child.hasAttribute("data-harborline-card-content"),
            ),
        title: title
          ? {
              text: title.textContent?.trim(),
              family: titleStyle?.fontFamily,
              size: titleStyle?.fontSize,
              weight: titleStyle?.fontWeight,
              line: titleStyle?.lineHeight,
              transform: titleStyle?.textTransform,
              tracking: titleStyle?.letterSpacing,
              color: titleStyle?.color,
            }
          : undefined,
      };
    }),
  );
  assert(shapes.length, proof + ": at least one shown card shell");
  const standard = shapes.filter((shape) => shape.type === "standard");
  const first = standard.find((shape) => shape.inset !== "full-bleed");
  const primaryTitle = standard.find((shape) => shape.title)?.title;
  for (const shape of shapes) {
    const name = proof + "/" + shape.host;
    if (
      shape.type === "standard" &&
      !["harborline-weather", "harborline-card"].includes(shape.host)
    )
      assert(
        shape.title?.text,
        name + ": standard title uses the shared header",
      );
    if (shape.title && shape.type === "standard") {
      assert.equal(shape.title.size, "13px", name + ": compact title size");
      assert.equal(shape.title.transform, "uppercase", name + ": title style");
      assert.deepEqual(
        { ...shape.title, text: "" },
        { ...primaryTitle, text: "" },
        name + ": shared typography, contrast and rhythm",
      );
      if (themedFonts)
        assert.match(shape.title.family ?? "", /Harborline Lato/, name);
    }
    if (shape.chevronBox && shape.triggerBox && shape.headerBox) {
      const end = (rect: number[]) => rect[0] + rect[2];
      assert(
        Math.abs(end(shape.chevronBox) - end(shape.headerBox)) <= 1,
        `${name}: disclosure glyph aligns with content end (glyph=${end(shape.chevronBox)}, header=${end(shape.headerBox)})`,
      );
      const hitSize = shape.coarse || shape.type === "pill" ? 44 : 34;
      assert.deepEqual(
        shape.triggerBox.slice(2),
        [hitSize, hitSize],
        name + ": disclosure hit area unchanged",
      );
    }
    assert(shape.headerCount <= 1, name + ": only one shared header");
    assert.equal(shape.bodyCount, 1, name + ": one shared card-content slot");
    assert(shape.headerBeforeBody, name + ": content follows header");
    if (shape.type === "hero") {
      assert(shape.artwork, name + ": hero retains its artwork");
      if (shape.compact)
        assert.equal(shape.radius, "20px", name + ": compact hero radius");
    }
    if (shape.host === "harborline-security-alarm")
      assert.equal(
        shape.artwork,
        false,
        name + ": alarm keeps a neutral surface",
      );
    if (shape.type === "standard" && shape.headerBox)
      assert(
        shape.headerBox[3] >= (shape.density === "roomy" ? 36 : 20),
        name + ": standard header uses its declared density",
      );
    if (
      shape.type === "standard" &&
      shape.headerBox &&
      shape.titleBox?.[3] === 20 &&
      !shape.iconBox &&
      shape.density === "compact"
    ) {
      if (shape.subtitleBox) {
        assert(
          shape.subtitleBox[1] >= shape.titleBox[1] + shape.titleBox[3] &&
            shape.subtitleBox[1] + shape.subtitleBox[3] <=
              shape.headerBox[1] + shape.headerBox[3] + 0.5,
          name + ": subtitle follows title and fits shared header",
        );
      } else {
        assert.equal(shape.headerBox[3], 20, name + ": compact title-only row");
        assert.equal(
          shape.titleBox[1],
          shape.headerBox[1],
          name + ": no spare vertical title inset",
        );
      }
      if (shape.coarse && shape.triggerHeight)
        assert(
          shape.triggerHeight >= 44,
          name + ": touch target stays at least 44px",
        );
    }
    if (shape.type === "standard" && shape.iconBox) {
      assert.deepEqual(
        shape.iconBox.slice(2),
        [23, 23],
        name + ": shared icon box",
      );
      if (
        shape.hostWidth >= 1300 &&
        shape.density === "roomy" &&
        shape.headerBox?.[3] === 36 &&
        shape.titleBox?.[3] === 20
      ) {
        assert.deepEqual(
          shape.iconBox.slice(0, 2),
          [19, 23.5],
          name + ": approved icon position",
        );
        assert.deepEqual(
          shape.titleBox.slice(0, 2),
          [52, 25],
          name + ": approved title position",
        );
      }
    }
    if (shape.type === "media") {
      assert.equal(
        shape.padding,
        "0px",
        name + ": full-bleed media has no inset",
      );
      assert.equal(shape.headerCount, 0, name + ": no empty media header");
    }
    if (shape.host === "harborline-weather") {
      assert(shape.title?.text, name + ": Conditions keeps its title");
      assert.equal(shape.iconCount, 0, name + ": no Conditions icon");
      assert.equal(
        shape.arrowCount,
        expectedWeatherDetails ? 1 : 0,
        name +
          ": dedicated Conditions is title-only; Home retains details/navigation",
      );
    }
    if (shape.type === "standard" && shape.inset !== "full-bleed" && first) {
      assert.equal(shape.padding, first.padding, name + ": shared inset");
      assert.deepEqual(shape.border, first.border, name + ": shared border");
      assert.equal(shape.radius, first.radius, name + ": shared radius");
      assert.equal(
        shape.background,
        first.background,
        name + ": shared surface",
      );
      assert.equal(shape.color, first.color, name + ": shared foreground");
    }
  }
  console.log(
    "PASS shared CardShell geometry and header",
    proof,
    shapes.length,
  );
}

/** Exercise the actual packaged chrome, including clicks originating inside a shadow child. */
export async function checkSharedShellActions(page: Page, url: string) {
  await page.goto(url);
  await page.waitForFunction(() => customElements.get("harborline-appliances"));
  await page.evaluate(async () => {
    await customElements.whenDefined("harborline-weather");
    const path = performance
      .getEntriesByType("resource")
      .map((entry) => entry.name)
      .find((name) => new URL(name).pathname.endsWith("/ui/chrome.mjs"));
    if (!path) throw Error("The packaged shared chrome was not loaded");
    const chrome = (await import(
      path
    )) as typeof import("../src/ui/chrome.mjs");
    const weather = document.createElement(
      "harborline-weather",
    ) as LovelaceCard<Record<string, unknown>> & { hass: HomeAssistant };
    weather.id = "narrow-weather-shell";
    weather.style.width = "290px";
    weather.setConfig({
      entity: "weather.harborline_example_shell",
      title: "Weather narrow fixture",
      whole_card_action: true,
      hide_forecast: true,
    });
    weather.hass = {
      states: {
        "weather.harborline_example_shell": {
          state: "sunny",
          attributes: { temperature: 19 },
        },
      },
      themes: { darkMode: false },
      config: { time_zone: "UTC", unit_system: { temperature: "°C" } },
      callApi: async <T>() => [] as T,
      callWS: async <T>() => ({}) as T,
    };
    document.body.append(weather);
    const parent = document.createElement("section");
    parent.id = "shared-shell-probe";
    document.body.append(parent);
    const root = parent.attachShadow({ mode: "open" });
    chrome.styles(root);
    chrome.registerCardShellInteraction(root);
    const counter = document.createElement("output");
    counter.id = "counts";
    let outer = 0;
    let inner = 0;
    const show = () => {
      counter.textContent = String(outer) + "/" + inner;
    };
    const action = () => {
      outer++;
      show();
    };
    const content = document.createElement("p");
    content.textContent = "Plain surface body";
    const nativeChild = document.createElement("div");
    nativeChild.dataset.harborlineStopSurface = "";
    const nativeRoot = nativeChild.attachShadow({ mode: "open" });
    const button = document.createElement("button");
    button.textContent = "Nested native action";
    button.onclick = () => {
      inner++;
      show();
    };
    const blocked = document.createElement("span");
    blocked.textContent = "Native control region";
    nativeRoot.append(button, blocked);
    const card = chrome.createCardShell({ label: "Action probe" });
    card.id = "configured";
    chrome.mountCardShell(card, {
      header: chrome.makeCardHeader({
        title: "Shared header action",
        icon: "mdi:arrow-right",
        detailPopup: false,
        detailsLabel: "Open probe",
        onDetails: action,
      }),
      content: [content, nativeChild],
      activation: "card",
    });
    const other = document.createElement("div");
    other.innerHTML = chrome.renderCardShell(
      {
        label: "Header only probe",
        activation: "header",
        header: chrome.cardHeader({
          title: "Header-only surface",
          action: "details",
          actionLabel: "Open header probe",
        }),
      },
      "<p>Header-only body</p>",
    );
    other.querySelector("button")?.addEventListener("click", action);
    const disabled = chrome.createCardShell();
    chrome.mountCardShell(disabled, {
      header: chrome.makeCardHeader({
        title: "Disabled detail",
        onDetails: action,
        disabled: true,
      }),
      content: [document.createTextNode("Disabled body")],
    });
    const bleed = chrome.createCardShell();
    const frame = document.createElement("div");
    frame.textContent = "Full-bleed frame";
    frame.dataset.harborlineStopSurface = "";
    chrome.mountCardShell(bleed, {
      header: chrome.makeCardHeader({
        title: "Padded header on full-bleed card",
        icon: "mdi:monitor",
      }),
      content: [frame],
      inset: "full-bleed",
    });
    const empty = document.createElement("div");
    empty.innerHTML = chrome.renderCardShell(
      {},
      "<p>Content without header</p>",
    );
    show();
    root.append(card, other, empty, disabled, bleed, counter);
  });
  const probe = page.locator("#shared-shell-probe");
  const control = probe.getByRole("button", {
    name: "Open probe",
    exact: true,
  });
  const counts = probe.locator("#counts");
  const weather = page.locator("#narrow-weather-shell ha-card");
  await weather
    .getByRole("button", { name: "Weather Details" })
    .waitFor({ state: "visible" });
  assert.equal(
    await weather.evaluate((node) => getComputedStyle(node).padding),
    await probe
      .locator("#configured")
      .evaluate((node) => getComputedStyle(node).padding),
    "Clickable Weather at 290px uses the same global inset",
  );
  const fullBleed = probe.locator(
    'ha-card[data-harborline-inset="full-bleed"]',
  );
  const geometry = await fullBleed.evaluate((node) => {
    const outer = node.getBoundingClientRect();
    const header = node
      .querySelector(".card-header__icon")!
      .getBoundingClientRect();
    const frame = node
      .querySelector("[data-harborline-stop-surface]")!
      .getBoundingClientRect();
    return {
      headerInset: header.left - outer.left,
      frameInset: frame.left - outer.left,
    };
  });
  assert.deepEqual(geometry, {
    headerInset: (page.viewportSize()?.width ?? 0) > 1049 ? 19 : 16,
    frameInset: 1,
  });
  assert.equal(
    await probe
      .getByRole("button", { name: "Open Disabled detail details" })
      .count(),
    0,
  );
  assert.equal(
    await control.evaluate((node) => getComputedStyle(node).width),
    page.viewportSize()?.width === 390 ? "44px" : "34px",
    "Touch and pointer targets are shared without moving the desktop header",
  );
  assert.equal(await counts.innerText(), "0/0");
  assert.equal(await control.getAttribute("aria-haspopup"), null);
  assert.equal(
    await probe
      .getByRole("button", { name: "Open header probe" })
      .getAttribute("aria-haspopup"),
    "dialog",
  );
  assert.equal(
    await probe.locator("#configured .card-header__icon").count(),
    1,
  );
  assert.equal(
    await probe.locator("#configured .card-surface__trigger").count(),
    1,
  );
  assert.equal(
    await probe
      .locator("ha-card")
      .filter({ hasText: "Content without header" })
      .locator("header")
      .count(),
    0,
  );
  for (const [text, expected] of [
    ["Native control region", "0/0"],
    ["Nested native action", "0/1"],
    ["Header-only body", "0/1"],
    ["Header-only surface", "1/1"],
    ["Plain surface body", "2/1"],
  ] as const) {
    const target = probe.getByText(text, { exact: true });
    if (page.viewportSize()?.width === 390) await target.tap();
    else await target.click();
    assert.equal(await counts.innerText(), expected, text);
  }
  if ((page.viewportSize()?.width ?? 0) > 700) {
    const readFeedback = (node: typeof control) =>
      node.evaluate((x) => ({
        background: getComputedStyle(x).backgroundColor,
        opacity: getComputedStyle(x.querySelector("svg")!).opacity,
      }));
    const clear = { background: "rgba(0, 0, 0, 0)", opacity: "1" };
    await probe.getByText("Plain surface body").hover();
    assert.deepEqual(
      await readFeedback(control),
      clear,
      "The same arrow brightens on desktop body hover without a detached box",
    );
    await control.hover();
    assert.deepEqual(await readFeedback(control), clear);
    const header = probe.getByRole("button", { name: "Open header probe" });
    await probe.getByText("Header-only body", { exact: true }).hover();
    assert.equal((await readFeedback(header)).opacity, "0.72");
    await probe.getByText("Header-only surface", { exact: true }).hover();
    assert.deepEqual(await readFeedback(header), clear);
    await header.hover();
    assert.deepEqual(await readFeedback(header), clear);
  }
  await control.focus();
  await page.keyboard.press("Enter");
  assert.equal(await counts.innerText(), "3/1", "Enter triggers only once");
  await page.keyboard.press("Space");
  assert.equal(await counts.innerText(), "4/1", "Space triggers only once");
  assert.equal(
    await control.evaluate((node) => getComputedStyle(node).outlineStyle),
    "solid",
    "Focus remains on the native button",
  );
  console.log(
    "PASS shared shell native action semantics and nested-child exclusion",
    page.viewportSize()?.width,
  );
}
