/** Exact geometry with the real optional Mini Graph Card, using a fictional HA instance. */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Page, Locator } from "playwright";

export const shellParityPath = "shared-shell-parity";
export const graphFixtureEntity =
  "sensor.harborline_example_station_temperature";
const shellDetailsEntity = "binary_sensor.harborline_example_sample_contact";

export function shellParityView() {
  return {
    type: "sections",
    path: shellParityPath,
    title: "CardShell comparison",
    max_columns: 2,
    sections: [
      {
        type: "grid",
        cards: [
          {
            type: "custom:harborline-appliance-cycle-card",
            kind: "washer",
            title: "Fixture washer",
            icon: "mdi:washing-machine",
            entity: "sensor.harborline_example_washer",
            phase_entity: "sensor.harborline_example_washer_phase",
            program_entity: "sensor.harborline_example_washer_program",
          },
        ],
      },
      {
        type: "grid",
        cards: [
          {
            type: "custom:harborline-card",
            title: "Fixture temperatures",
            icon: "mdi:thermometer",
            details_entity: shellDetailsEntity,
            content_inset: "full-bleed",
            card: {
              type: "custom:mini-graph-card",
              entities: [graphFixtureEntity],
              name: "Fixture trend",
              hours_to_show: 24,
              height: 50,
              group: false,
              points_per_hour: 6,
              line_width: 2,
              decimals: 1,
              font_size: 95,
              cache: false,
              align_state: "left",
              show: {
                icon: false,
                name: false,
                state: true,
                legend: false,
                points: false,
                labels: false,
                labels_secondary: false,
                fill: "fade",
              },
              tap_action: { action: "more-info" },
            },
          },
        ],
      },
    ],
  };
}

const surface = (card: Locator) =>
  card.locator("ha-card[data-harborline-card]").first();

async function waitForShellInset(
  card: Locator,
  expected: [block: string, inline: string],
) {
  await surface(card).evaluate(async (outer, [block, inline]) => {
    // Home Assistant can transition padding while the dashboard theme mounts.
    const deadline = performance.now() + 5_000;
    while (performance.now() < deadline) {
      const { paddingBlockStart, paddingInlineStart } = getComputedStyle(outer);
      if (paddingBlockStart === block && paddingInlineStart === inline) return;
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => resolve()),
      );
    }
    const { paddingBlockStart, paddingInlineStart } = getComputedStyle(outer);
    throw Error(
      `Shared CardShell on ${outer.getAttribute("aria-label")} did not settle to ${block}/${inline}: ${paddingBlockStart}/${paddingInlineStart}`,
    );
  }, expected);
}

const measure = (card: Locator) =>
  card
    .locator("ha-card[data-harborline-card]")
    .first()
    .evaluate((outer) => {
      const bounds = outer.getBoundingClientRect();
      const styles = getComputedStyle(outer);
      const header = outer.querySelector(
        ':scope > [data-harborline-pattern="card-header"]',
      );
      if (!header)
        throw Error(
          "Missing configured shared header on " +
            outer.getAttribute("aria-label"),
        );
      const title = header.querySelector("[data-harborline-title]");
      const icon = header.querySelector(".card-header__icon");
      const button = header.querySelector<HTMLButtonElement>(
        "button[data-harborline-action]",
      );
      if (!title || !icon || !button)
        throw Error(
          "Expected configured title, icon and action on " +
            outer.getAttribute("aria-label"),
        );
      const box = (el: Element) => {
        const rect = el.getBoundingClientRect();
        return [
          rect.x - bounds.x,
          rect.y - bounds.y,
          rect.width,
          rect.height,
        ].map((n) => Math.round(n * 100) / 100);
      };
      const titleStyle = getComputedStyle(title);
      return {
        border: [
          styles.borderTopWidth,
          styles.borderTopColor,
          styles.borderTopLeftRadius,
        ],
        inset: [styles.paddingBlockStart, styles.paddingInlineStart],
        palette: [styles.backgroundColor, styles.color],
        titleFont: [
          titleStyle.fontFamily,
          titleStyle.fontSize,
          titleStyle.lineHeight,
          titleStyle.fontWeight,
          titleStyle.textTransform,
          titleStyle.letterSpacing,
          titleStyle.color,
        ],
        headerHeight: box(header)[3],
        icon: box(icon),
        titleOrigin: box(title).slice(0, 2),
        triggerFootprint: box(button).slice(2),
        iconTone: getComputedStyle(icon).color,
        declaredActions: header.querySelectorAll(
          "button[data-harborline-action]",
        ).length,
      };
    });

export async function verifyCardShellParity(
  page: Page,
  url: URL,
  proofDirectory: string,
  themed: boolean,
  colorScheme: "dark" | "light",
) {
  // In this visual test only, use a varied 24-hour fixture. The separate standalone
  // graph gate verifies the real loopback HA Recorder request independently.
  const finish = Date.now() - 1000;
  const history = Array.from({ length: 144 }, (_, i) => {
    const ts = new Date(finish - (143 - i) * 600_000).toISOString();
    return {
      entity_id: graphFixtureEntity,
      state: (i === 143
        ? 67
        : 66 + Math.sin(i / 8) * 4 + Math.sin(i * 0.92) * 0.7
      ).toFixed(1),
      last_changed: ts,
      last_updated: ts,
      attributes: { unit_of_measurement: "°F" },
    };
  });
  await page.route("**/api/history/period/**", async (interception) => {
    const request = interception.request();
    const target = new URL(request.url());
    if (
      request.method() === "GET" &&
      target.origin === url.origin &&
      target.searchParams.get("filter_entity_id") === graphFixtureEntity
    ) {
      await interception.fulfill({ json: [history] });
    } else {
      await interception.fallback();
    }
  });
  await page.goto(url.href);
  const washer = page.locator("harborline-appliance-cycle-card");
  const shell = page.locator("harborline-card");
  for (const fixture of [washer, shell])
    await fixture.evaluate((el: HTMLElement) => {
      el.style.inlineSize = "342px";
    });
  const graph = shell.locator("mini-graph-card");
  const state = graph.locator(".state__value").first();
  const svg = graph.locator(".graph__container__svg");
  await washer
    .getByRole("heading", { name: "Fixture washer", exact: true })
    .waitFor();
  await shell
    .getByRole("heading", { name: "Fixture temperatures", exact: true })
    .waitFor();
  await state.waitFor();
  await svg.waitFor();
  const plot = svg.locator("path[stroke][d]").first();
  await plot.waitFor({ state: "attached", timeout: 30_000 });
  assert.match((await plot.getAttribute("d")) ?? "", /^M/);
  assert.equal((await state.innerText()).trim(), "67.0");
  const unit = graph.locator(".state__uom").first();
  await unit.waitFor();
  assert.equal((await unit.innerText()).trim(), "°F");
  assert.equal(
    await graph.getByText("Fixture trend", { exact: true }).count(),
    0,
  );
  assert.equal(await graph.locator(".graph__legend").count(), 0);
  assert.equal(await shell.getByRole("status").isVisible(), false);
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  const width = page.viewportSize()!.width;
  const desktop = width > 1049;
  const inset: [string, string] = desktop ? ["16px", "18px"] : ["11px", "15px"];
  await Promise.all([
    waitForShellInset(washer, inset),
    waitForShellInset(shell, inset),
  ]);
  const appliance = await measure(washer);
  const wrapper = await measure(shell);
  assert.deepEqual(
    wrapper,
    appliance,
    "Visual chrome must match the actual Appliance card",
  );
  assert.deepEqual(wrapper.inset, inset);
  assert.equal(wrapper.headerHeight, 36);
  assert.deepEqual(
    wrapper.icon,
    desktop ? [19, 23.5, 23, 23] : [16, 18.5, 23, 23],
  );
  assert.deepEqual(wrapper.titleOrigin, desktop ? [52, 25] : [49, 20]);
  assert.deepEqual(wrapper.titleFont.slice(1, 6), [
    "13px",
    "20px",
    "500",
    "uppercase",
    "0.585px",
  ]);
  assert.equal(wrapper.declaredActions, 1);
  if (themed) assert.match(wrapper.titleFont[0], /Harborline Lato/);
  const [frame, applianceFrame] = await Promise.all([
    surface(shell).boundingBox(),
    surface(washer).boundingBox(),
  ]);
  const trace = await svg.boundingBox();
  const reading = await state.boundingBox();
  const unitBox = await unit.boundingBox();
  assert(frame && applianceFrame && trace && reading && unitBox);
  assert(
    Math.abs(frame.width - 342) < 2 && Math.abs(applianceFrame.width - 342) < 2,
    `Both surfaces must honor the 342px host width (generic ${frame.width}px, appliance ${applianceFrame.width}px)`,
  );
  assert(
    trace.width >= frame.width - 4,
    "No duplicate child chrome or side inset on the SVG",
  );
  assert(
    Math.abs(trace.x - frame.x - 1) <= 1.5,
    "SVG starts at the 1px interior left edge",
  );
  assert(
    Math.abs(frame.x + frame.width - trace.x - trace.width - 1) <= 1.5,
    "SVG reaches the 1px interior right edge",
  );
  assert(
    unitBox.x >= reading.x + reading.width - 1 &&
      unitBox.y <= reading.y + reading.height,
    "Unit remains inline with the value",
  );
  const readingFontSize = await state.evaluate((node) =>
    Number.parseFloat(getComputedStyle(node).fontSize),
  );
  if (themed) {
    assert.equal(
      wrapper.border[2],
      "22px",
      "Harborline's outer clipping radius",
    );
    assert(
      frame.height >= 151 && frame.height <= 164,
      "The readable state inset intentionally adds height",
    );
    assert(
      Math.abs(trace.height - 34) <= 2,
      "Retain the approved 34px visible plot",
    );
    assert(
      Math.abs(reading.x - frame.x - 17) <= 1.5,
      "17px left readout inset",
    );
    assert(Math.abs(readingFontSize - 32) < 1, "32px reading");
  }
  assert(
    Math.abs(frame.y + frame.height - (trace.y + trace.height)) <= 4,
    "Chart reaches the rounded shell edge",
  );

  const mode = [
    "shared-shell-parity",
    width,
    themed ? "harborline" : "stock",
    colorScheme,
  ].join("-");
  await mkdir(proofDirectory, { recursive: true });
  await page.screenshot({
    path: resolve(proofDirectory, mode + ".png"),
    animations: "disabled",
  });
  await writeFile(
    resolve(proofDirectory, mode + ".json"),
    JSON.stringify(
      {
        width,
        colorScheme,
        appliance,
        wrapper,
        graph: { frame, trace, reading, readingFontSize, unitBox },
      },
      null,
      2,
    ),
  );

  // The real child and wrapper target different read-only entities. Only one action may fire.
  await page.evaluate(() => {
    const taken: string[] = [];
    Reflect.set(window, "harborlineShellParityActions", taken);
    window.addEventListener(
      "hass-more-info",
      (event) => {
        const id = (event as CustomEvent<{ entityId?: string }>).detail
          ?.entityId;
        if (id) taken.push(id);
      },
      { capture: true },
    );
  });
  const getActions = () =>
    page.evaluate(
      () => Reflect.get(window, "harborlineShellParityActions") as string[],
    );
  const info = page.locator("ha-more-info-dialog").getByRole("dialog");
  await state.click();
  await info.waitFor();
  assert.deepEqual(await getActions(), [graphFixtureEntity]);
  await page.keyboard.press("Escape");
  await info.waitFor({ state: "hidden" });
  await shell
    .getByRole("button", {
      name: "Open Fixture temperatures details",
      exact: true,
    })
    .click();
  await info.waitFor();
  assert.deepEqual(await getActions(), [
    graphFixtureEntity,
    shellDetailsEntity,
  ]);
  await page.keyboard.press("Escape");
  await info.waitFor({ state: "hidden" });
  console.log(
    "PASS real Mini Graph and Appliance share exact shell/header",
    mode,
  );
}
