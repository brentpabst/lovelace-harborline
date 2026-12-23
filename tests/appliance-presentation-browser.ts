/** Exercise the shipped cycle card and its drawer with fictional device data. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parse } from "yaml";
import type { Browser } from "playwright";
import type { HomeAssistant, LovelaceCard } from "../src/types.js";

const fixtures = [
  ["washer", "running", "on", "washing"],
  ["dryer", "running", "on", "drying"],
  ["dishwasher", "running", "in_use", "main wash"],
  ["washer", "paused", "on", "paused"],
  ["washer", "delayed", "on", "delay set"],
  ["washer", "finished", "on", "finished"],
  ["dryer", "idle", "idle", "-"],
  ["dishwasher", "unavailable", "unavailable", "-"],
  ["washer", "running", "on", "washing", false],
  ["washer", "running", "on", "washing"], // Non-staged course
  ["washer", "running", "on", "washing"], // Long current course/settings
  ["washer", "idle", "on", "-", false], // Remote-ready, cycle selection and start available
  ["washer", "delayed", "on", "delay set"], // Standard short schedule and three settings
  ["washer", "delayed", "on", "delay set", false], // Unknown schedule and settings
] as const;

type Palette = Record<string, string>;
export async function checkAppliancePresentation(
  browser: Browser,
  url: URL,
  options: { artifacts?: string; standalone?: boolean } = {},
) {
  const themePath = process.env.HARBORLINE_APPLIANCE_THEME_FILE;
  const installed = themePath
    ? (parse(await readFile(themePath, "utf8")).Harborline as {
        modes: Record<"light" | "dark", Palette>;
        [key: string]: unknown;
      })
    : undefined;
  const widths = options.standalone
    ? [
        [1366, 760],
        [390, 358],
      ]
    : [
        [1366, 760],
        [1366, 300],
        [1366, 340],
        [1366, 344],
        [601, 360],
        [600, 360],
        [390, 358],
        [320, 288],
      ];
  const failures: string[] = [];
  let count = 0;
  const matrix = widths.flatMap(([viewport, width]) =>
    (["light", "dark"] as const).flatMap((scheme) =>
      [false, true].map((themed) => ({ viewport, width, scheme, themed })),
    ),
  );

  for (const { viewport, width, scheme, themed } of matrix) {
    const profile = [
      viewport,
      width,
      themed ? "harborline" : "stock",
      scheme,
    ].join("-");
    const tag = "harborline-appliances";
    const dark = scheme === "dark";
    const stock = {
      "primary-text-color": dark ? "#eee" : "#181818",
      "secondary-text-color": dark ? "#bbb" : "#4b5c74",
      "primary-color": dark ? "#79bbf9" : "#176498",
      "ha-card-background": dark ? "#202020" : "#fff",
      "ha-card-border-radius": "17px",
    };
    const harborline = {
      "primary-text-color": dark ? "#f5f3ee" : "#17263a",
      "secondary-text-color": dark ? "#bfcee0" : "#4b5c74",
      "primary-color": dark ? "#b9d3f9" : "#203a60",
      "ha-card-background": dark ? "#1b283a" : "#fffdfa",
      "harborline-radius-card": "22px",
    };
    const palette =
      themed && installed
        ? Object.fromEntries(
            Object.entries({ ...installed, ...installed.modes[scheme] }).filter(
              (entry): entry is [string, string] =>
                typeof entry[1] === "string",
            ),
          )
        : themed
          ? harborline
          : stock;
    const page = await browser.newPage({
      viewport: { width: viewport, height: 850 },
      colorScheme: scheme,
      hasTouch: viewport <= 601,
    });
    page.setDefaultTimeout(8000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    await page.route("**/*", (route) =>
      new URL(route.request().url()).origin === url.origin
        ? route.continue()
        : route.abort(),
    );
    try {
      await page.goto(url.href);
      await page.waitForFunction(
        (tag) => Boolean(customElements.get(tag)),
        tag,
      );
      await page.evaluate(
        ({ fixtures, tag, dark, width, palette }) => {
          const main = document.querySelector("main")!;
          Object.assign(main.style, {
            width: width + "px",
            display: "grid",
            gap: "12px",
          });
          for (const [key, value] of Object.entries(palette))
            document.documentElement.style.setProperty("--" + key, value);
          document.body.style.background =
            "var(--primary-background-color, var(--ha-card-background))";
          const now = Date.now();
          const fixtureTimeZone =
            new Date(now).getUTCHours() >= 21 ? "America/Los_Angeles" : "UTC";
          const time = (min: number) =>
            new Date(now + min * 60000).toISOString();
          for (const [
            index,
            [kind, mode, state, phase, estimate = true],
          ] of fixtures.entries()) {
            const device = "sensor.harborline_example_appliance";
            const phaseEntity = "sensor.harborline_example_appliance_phase";
            const start = "sensor.harborline_example_dishwasher_start";
            const end = "sensor.harborline_example_dishwasher_end";
            const elapsed = "sensor.harborline_example_dishwasher_elapsed";
            const water = "sensor.harborline_example_dishwasher_water";
            const controls = {
              course: "select.harborline_example_course",
              start: "button.harborline_example_start",
              pause: "button.harborline_example_pause",
            };
            const card = document.createElement(tag) as LovelaceCard;
            card.setAttribute("data-appliance-fixture", String(index));
            card.setConfig({
              title:
                index === 3
                  ? "An unusually long laundry room appliance name"
                  : "Demo " + kind,
              kind,
              entity: device,
              phase_entity: phaseEntity,
              start_entity: start,
              end_entity: end,
              elapsed_entity: elapsed,
              water_entity: water,
              controls,
              time_zone: fixtureTimeZone,
            });
            let writeCalls = 0;
            const hass: HomeAssistant = {
              states: {
                [device]: {
                  state,
                  last_changed: time(-4),
                  last_updated: time(0),
                  attributes: {
                    remote_start: "on",
                    current_course:
                      index === 4 || index === 10
                        ? "DelicatesLongWithoutSpacesInTheReportedProgramName"
                        : index === 9
                          ? "Whites"
                          : "Normal",
                    run_state: phase,
                    start_time: time(-20),
                    ...(estimate
                      ? { end_time: time(25), remain_time: "00:25:00" }
                      : {}),
                    initial_time: "00:45:00",
                    reserve_time: index === 13 ? "unknown" : "02:00:00",
                    water_temp:
                      mode === "paused" || index === 10 || index === 4
                        ? "AnUnusuallyLongReportedWaterTemperatureSetting"
                        : index === 13
                          ? "unknown"
                          : "Warm",
                    spin_speed:
                      index === 13
                        ? "not available"
                        : index === 12
                          ? "High"
                          : "Medium",
                    turbo_wash: index === 4 || index === 12 ? "on" : "off",
                    pre_wash: index === 4 ? "on" : "off",
                    steam: index === 4 ? "on" : "off",
                    dry_level: "Normal",
                    temp_control: "High",
                  },
                },
                [phaseEntity]: {
                  state: phase,
                  last_changed: time(-4),
                  attributes: {},
                },
                [start]: { state: time(-20), attributes: {} },
                [end]: { state: time(25), attributes: {} },
                [elapsed]: {
                  state: "20",
                  attributes: { unit_of_measurement: "min" },
                },
                [controls.course]: {
                  state: "Normal",
                  attributes: { options: ["Normal", "Delicates"] },
                },
                [controls.start]: { state: "unknown", attributes: {} },
                [controls.pause]: { state: "unknown", attributes: {} },
                [water]: {
                  state: "3.2",
                  attributes: { unit_of_measurement: "gal" },
                },
              },
              themes: { darkMode: dark },
              config: { time_zone: fixtureTimeZone },
              callApi: async <T>() => [] as T,
              callService: async () => {
                writeCalls++;
                main.dataset.commandCalls = String(writeCalls);
                throw Error(
                  "A visual regression fixture must not operate an appliance",
                );
              },
            };
            card.hass = hass;
            main.append(card);
          }
        },
        { fixtures, tag, dark, width, palette },
      );
      await page.waitForFunction(() =>
        [...document.querySelectorAll("[data-appliance-fixture]")].every(
          (node) =>
            node.shadowRoot?.querySelector(".cycle-card[data-mode]") &&
            [
              ...node.shadowRoot.querySelectorAll<HTMLLinkElement>("link"),
            ].every((link) => link.sheet),
        ),
      );
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise<void>((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done())),
        );
      });
      const result = await page.evaluate(() => {
        return [...document.querySelectorAll("[data-appliance-fixture]")].map(
          (node) => {
            const root = node.shadowRoot!;
            const card = root.querySelector<HTMLElement>("ha-card")!;
            const foot = root.querySelector<HTMLElement>(".foot")!;
            const bar = foot.querySelector<HTMLProgressElement>("progress");
            const body = card.querySelector<HTMLElement>(".body")!;
            const labels = foot.querySelector<HTMLElement>(".countdown-labels");
            const firstDetail = foot.firstElementChild;
            const trigger = card.querySelector<HTMLElement>(
              ".card-surface__trigger",
            )!;
            const domBar = document.createElement("progress");
            root.append(domBar);
            const nativeAppearance = getComputedStyle(domBar).appearance;
            domBar.remove();
            const facts = [...foot.querySelectorAll<HTMLDListElement>("dl")];
            const pairs = facts.flatMap((list) =>
              [...list.children].map((pair) => {
                const bounds = pair.getBoundingClientRect();
                const label = pair.querySelector("dt")!;
                const value = pair.querySelector("dd")!;
                return {
                  label: label.textContent,
                  value: value.textContent,
                  top: bounds.top,
                  fits:
                    label.scrollWidth <= label.clientWidth + 1 &&
                    value.scrollWidth <= value.clientWidth + 1,
                };
              }),
            );
            return {
              mode: card.dataset.mode,
              progress: bar
                ? {
                    width: bar.getBoundingClientRect().width,
                    height: bar.getBoundingClientRect().height,
                    appearance: getComputedStyle(bar).appearance,
                    accessible: bar.getAttribute("aria-valuetext"),
                    value: bar.value,
                  }
                : null,
              foot: foot.clientWidth,
              cardHeight: card.getBoundingClientRect().height,
              bodyHeight: body.getBoundingClientRect().height,
              detailGap: firstDetail
                ? firstDetail.getBoundingClientRect().top -
                  body.getBoundingClientRect().bottom
                : 0,
              labelHeight: labels?.getBoundingClientRect().height ?? 0,
              labelCount: labels?.childElementCount ?? 0,
              triggerHeight: trigger.getBoundingClientRect().height,
              overflow:
                card.scrollWidth > card.clientWidth + 1 ||
                document.documentElement.scrollWidth > innerWidth,
              facts: facts.map((list) => ({
                layout: getComputedStyle(list).display,
                flexible: list.classList.contains("cycle-facts-settings"),
                columns: getComputedStyle(list).gridTemplateColumns,
                values: [...list.querySelectorAll<HTMLElement>("dd")].map(
                  (cell) => [
                    getComputedStyle(cell).marginInlineStart,
                    cell.scrollWidth <= cell.clientWidth + 1,
                  ],
                ),
              })),
              pairs,
              details: foot.innerText,
              nativeAppearance,
              activeStage: Boolean(
                card.querySelector(".track [aria-current='step']"),
              ),
              copy: card.innerText,
            };
          },
        );
      });

      for (const [index, record] of result.entries()) {
        const [kind, mode, , , estimate = true] = fixtures[index];
        const failure = (message: string) =>
          failures.push(`${profile} ${kind}/${mode}/${index}: ${message}`);
        const active = mode === "running" && estimate;
        if (record.mode !== mode || record.overflow)
          failure("mode or layout changed: " + JSON.stringify(record));
        if (record.nativeAppearance === "none")
          failure("unrelated native progress was restyled");
        if (
          record.facts.some(
            (l) =>
              l.layout !==
                (mode === "delayed" && l.flexible ? "flex" : "grid") ||
              l.values.some(
                ([gutter, contained]) => gutter !== "0px" || !contained,
              ),
          )
        )
          failure(
            "definition lists still use browser spacing or overflow: " +
              JSON.stringify(record.facts),
          );
        if (active) {
          const p = record.progress;
          if (
            !p ||
            p.appearance !== "none" ||
            Math.abs(p.width - record.foot) > 1 ||
            p.height > 10 ||
            p.height < 3 ||
            !p.accessible?.includes("25 min") ||
            Math.abs(p.value - 556) > 1
          )
            failure(
              "unstyled or inaccurate progress: " +
                JSON.stringify(p) +
                ", footer=" +
                record.foot,
            );
          if (
            !/20 min\s+elapsed/i.test(record.details) ||
            !/25 min\s+(remaining|left)/i.test(record.details)
          )
            failure("the meter lacks compact elapsed/remaining labels");
          // The progress label is the single visible remaining-time readout:
          // redundant estimates and fixed body/footer whitespace add about
          // 30px to ordinary (non-staged) running cards.
          const remainingCopies =
            record.copy.match(/\b25 min\b/gi)?.length ?? 0;
          if (remainingCopies !== 1)
            failure(
              "duplicate or missing remaining-time readout: " + record.copy,
            );
          if (record.detailGap > 9)
            failure("excess body-to-progress gap: " + record.detailGap);
          if (
            index !== 10 &&
            (record.labelCount !== 2 || record.labelHeight > 29)
          )
            failure("elapsed/remaining labels do not fit one visual row");
          if (index <= 2 && record.bodyHeight > 75)
            failure("oversized running summary: " + record.bodyHeight);
          if (index === 9 && width >= 344 && record.cardHeight > 225)
            failure(
              "non-staged active card exceeds compact 225px target: " +
                record.cardHeight,
            );
          if (viewport <= 601 && record.triggerHeight < 43)
            failure("details trigger is smaller than the touch target");
        } else if (record.progress)
          failure("non-running/unknown state fabricated a progress bar");
        if (index === 0 && !record.activeStage)
          failure("normal washer stages must be retained");
        if (mode === "delayed") {
          if (!record.pairs.every((pair) => pair.fits))
            failure(
              "delayed settings overlap or clip: " +
                JSON.stringify(record.pairs),
            );
          const labels = record.pairs.map((pair) => pair.label);
          if (index === 12) {
            if (
              labels.join("|") !==
                "Est. start|Est. finish|Water|Spin speed|TurboWash" ||
              !/Water\s+Warm\s+Spin speed\s+High\s+TurboWash\s+On/.test(
                record.details,
              )
            )
              failure(
                "delayed values were dropped or reordered: " + record.details,
              );
            if (width >= 340) {
              const schedule = record.pairs.slice(0, 2);
              const settings = record.pairs.slice(2);
              if (
                !schedule.every(
                  (pair) => Math.abs(pair.top - schedule[0].top) < 1,
                ) ||
                !settings.every(
                  (pair) => Math.abs(pair.top - settings[0].top) < 1,
                ) ||
                settings[0].top <= schedule[0].top
              )
                failure(
                  "normal delayed schedule/settings should occupy two separate rows: " +
                    JSON.stringify(record.pairs),
                );
              if (
                viewport >= 1000 &&
                width <= 344 &&
                Math.abs(record.cardHeight - 207) > 6
              )
                failure(
                  "normal delayed card misses compact 207px reference ±6px: " +
                    record.cardHeight,
                );
            }
          } else if (index === 13) {
            if (
              labels.join("|") !== "Est. start" ||
              !record.details.includes("Not reported")
            )
              failure(
                "unknown settings should not be fabricated: " + record.details,
              );
          } else if (
            index === 4 &&
            labels.join("|") !==
              "Est. start|Est. finish|Water|Spin speed|TurboWash|Pre-wash|Steam"
          )
            failure("long delayed details were lost: " + record.details);
        }
        const expected = {
          delayed: "Delayed start",
          finished: "Last cycle finished",
          paused: "Paused",
          idle: "Idle",
          unavailable: "Unavailable",
        }[mode as string];
        if (expected && !record.copy.includes(expected))
          failure("lost state copy: " + expected);
      }
      if (viewport === 1366 && [340, 344].includes(width)) {
        // Font metrics differ between Chromium hosts and installed HA themes.
        // Exercise both system and tighter native font stacks at the reference width.
        const delayed = page.locator('[data-appliance-fixture="12"]');
        const fontProof = await delayed.evaluate((host) => {
          const element = host as HTMLElement;
          const original = element.style.getPropertyValue(
            "--harborline-font-body",
          );
          const root = element.shadowRoot!;
          const card = root.querySelector("ha-card")!;
          try {
            return [
              "system-ui, sans-serif",
              "Arial, sans-serif",
              '"Liberation Sans", sans-serif',
              '"DejaVu Sans", sans-serif',
              "Lato, sans-serif",
              "sans-serif",
            ].map((font) => {
              element.style.setProperty("--harborline-font-body", font);
              const groups = Array.from(card.querySelectorAll(".cycle-facts"));
              return {
                font,
                cardHeight: card.getBoundingClientRect().height,
                rowHeights: groups.map(
                  (group) => group.getBoundingClientRect().height,
                ),
                singleRows: groups.every((group) => {
                  const pairs = Array.from(group.children);
                  const top = pairs[0].getBoundingClientRect().top;
                  return pairs.every(
                    (pair) =>
                      Math.abs(pair.getBoundingClientRect().top - top) < 1,
                  );
                }),
                metricsFit: groups.every((group) =>
                  Array.from(group.querySelectorAll("dt, dd")).every(
                    (cell) => cell.scrollWidth <= cell.clientWidth + 1,
                  ),
                ),
              };
            });
          } finally {
            if (original)
              element.style.setProperty("--harborline-font-body", original);
            else element.style.removeProperty("--harborline-font-body");
          }
        });
        for (const proof of fontProof) {
          if (
            Math.abs(proof.cardHeight - 207) > 6 ||
            !proof.singleRows ||
            !proof.metricsFit ||
            proof.rowHeights.length !== 2 ||
            proof.rowHeights.some((height) => height < 18 || height > 20)
          )
            failures.push(
              profile + " delayed font layout: " + JSON.stringify(proof),
            );
        }
      }
      if (width === 760) {
        // Check the painted fill as well as the CSS contract to catch a native
        // green browser value even if the size and outer track look correct.
        const bar = page.locator('[data-appliance-fixture="0"] progress');
        const png = await bar.screenshot();
        const painted = await bar.evaluate(async (meter, base64) => {
          const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
          const image = await createImageBitmap(
            new Blob([bytes], { type: "image/png" }),
          );
          const canvas = document.createElement("canvas");
          canvas.width = image.width;
          canvas.height = image.height;
          const ctx = canvas.getContext("2d")!;
          ctx.drawImage(image, 0, 0);
          const pixels = [0.25, 0.75].map((x) => [
            ...ctx.getImageData(
              Math.round(x * image.width),
              Math.floor(image.height / 2),
              1,
              1,
            ).data,
          ]);
          const style = getComputedStyle(meter);
          const expected = ["--progress-fill", "--progress-track"].map(
            (token) => {
              ctx.clearRect(0, 0, 1, 1);
              ctx.fillStyle = "transparent";
              ctx.fillStyle = style.getPropertyValue(token).trim();
              ctx.fillRect(0, 0, 1, 1);
              return [...ctx.getImageData(0, 0, 1, 1).data];
            },
          );
          return { pixels, expected };
        }, png.toString("base64"));
        if (
          painted.expected.some(
            (rgba, p) =>
              rgba[3] !== 255 ||
              rgba.some(
                (channel, n) => Math.abs(channel - painted.pixels[p][n]) > 3,
              ),
          )
        )
          failures.push(
            profile +
              " progress paint differs from its theme: " +
              JSON.stringify(painted),
          );
      }
      // The two style users must actually receive the same native progress contract.
      // Cycle details only: no controls or history buttons are invoked.
      for (const index of [count % 3, 3 + (count % 5), 11, 12]) {
        const card = page.locator(`[data-appliance-fixture="${index}"]`);
        const trigger = card.locator(".card-surface__trigger");
        await trigger.click();
        const drawer = card.getByRole("dialog");
        await drawer.waitFor({ state: "visible" });
        const proof = await drawer.evaluate((dialog) => {
          const progress =
            dialog.querySelector<HTMLProgressElement>("progress");
          const summary = dialog.querySelector(".sheet-summary")!;
          const body = dialog.querySelector<HTMLElement>(".sheet-layout")!;
          const controls = dialog.querySelector(".sheet-controls")!;
          const controlSection = controls.parentElement!;
          const progressSection =
            dialog.querySelector(".sheet-timeline")?.parentElement;
          const controlAboveProgress = progressSection
            ? Boolean(
                controlSection.compareDocumentPosition(progressSection) &
                Node.DOCUMENT_POSITION_FOLLOWING,
              )
            : null;
          return {
            width: progress?.getBoundingClientRect().width ?? 0,
            innerWidth:
              summary.clientWidth -
              parseFloat(getComputedStyle(summary).paddingInlineStart) -
              parseFloat(getComputedStyle(summary).paddingInlineEnd),
            appearance: progress && getComputedStyle(progress).appearance,
            accessibility: progress?.getAttribute("aria-valuetext"),
            values: [...dialog.querySelectorAll("dd")].map(
              (dd) => getComputedStyle(dd).marginInlineStart,
            ),
            noOverflow: body.scrollWidth <= body.clientWidth + 1,
            controlAboveProgress,
            action:
              controls.querySelector(".sheet-action")?.textContent ?? null,
            cycleOptions: controls.querySelector("select")?.options.length ?? 0,
            note:
              controls.querySelector(".sheet-unavailable")?.textContent ?? null,
            controlsFit: controls.scrollWidth <= controls.clientWidth + 1,
          };
        });
        if (
          !proof.controlsFit ||
          (index < 2 &&
            (proof.action !== "Pause cycle" ||
              proof.controlAboveProgress !== true)) ||
          (index === 2 &&
            (proof.action !== null ||
              proof.note !== "Read-only in Home Assistant" ||
              proof.controlAboveProgress !== false)) ||
          (index === 11 &&
            (proof.action !== "Start cycle" || proof.cycleOptions !== 2)) ||
          (index === 3 && proof.action !== "Resume cycle") ||
          ((index === 4 || index === 12) &&
            (proof.action !== null ||
              proof.note !== "Controls locked during delayed start"))
        )
          failures.push(
            `${profile} fixture ${index} controls ordering/safety: ${JSON.stringify(proof)}`,
          );
        if (
          !proof.noOverflow ||
          proof.values.some((margin) => margin !== "0px") ||
          (index < 3
            ? proof.appearance !== "none" ||
              Math.abs(proof.width - proof.innerWidth) > 1 ||
              !proof.accessibility?.includes("25 min")
            : proof.width !== 0)
        )
          failures.push(
            `${profile} fixture ${index} drawer: ${JSON.stringify(proof)}`,
          );
        if (
          options.artifacts &&
          themed &&
          [760, 358].includes(width) &&
          (index < 3 || index === 4)
        ) {
          await drawer.screenshot({
            path: resolve(
              options.artifacts,
              `appliance-drawer-${profile}-${fixtures[index][0]}-${fixtures[index][1]}.png`,
            ),
          });
        }
        await page.keyboard.press("Escape");
        await drawer.waitFor({ state: "hidden" });
        if (
          !(await trigger.evaluate(
            (el) =>
              el.getRootNode() instanceof ShadowRoot &&
              (el.getRootNode() as ShadowRoot).activeElement === el,
          ))
        )
          failures.push(
            `${profile} fixture ${index} did not restore details focus`,
          );
      }
      if (
        errors.length ||
        (await page.locator("main[data-command-calls]").count())
      )
        failures.push(
          `${profile} unexpected errors or device actions: ${errors.join(", ")}`,
        );
      if (
        options.artifacts &&
        themed &&
        (width === 760 || width === 340 || width === 358)
      ) {
        for (const index of [0, 1, 2, 4, 5, 6, 11, 12, 13]) {
          await page.locator(`[data-appliance-fixture="${index}"]`).screenshot({
            path: resolve(
              options.artifacts,
              `appliance-presentation-${profile}-${fixtures[index][0]}-${fixtures[index][1]}-${index}.png`,
            ),
          });
        }
      }
      count++;
    } finally {
      await page.close();
    }
  }
  assert.equal(failures.length, 0, failures.slice(0, 14).join("\n"));
  console.log(
    `PASS appliance presentation: ${fixtures.length} stages/conditions across ${count} profiles (${options.standalone ? "standalone ZIP" : "Marketplace module"})`,
  );
}
