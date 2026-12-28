import assert from "node:assert/strict";
import type { Page } from "playwright";

export async function verifyWaterConditions(page: Page) {
  const host = await page.evaluateHandle(() => {
    const card = document.createElement("harborline-card") as HTMLElement & {
      setConfig(config: unknown): void;
      hass: unknown;
    };
    card.setConfig({
      title: "Water Conditions",
      water_conditions: { temperature_entity: "sensor.fixture_water" },
    });
    card.style.width = "min(100%, 480px)";
    document.querySelector("main")!.append(card);
    return card;
  });
  const hero = page
    .locator("harborline-card")
    .last()
    .locator(".water-conditions");
  const set = async (
    state: string,
    unit: string,
    circulating: boolean | null,
    heating: boolean,
    language = "en",
  ) => {
    await host.evaluate(
      (node, input) => {
        (node as HTMLElement & { hass: unknown }).hass = {
          language: input.language,
          locale: { language: input.language },
          states: {
            "sensor.fixture_water": {
              state: input.state,
              attributes: {
                unit_of_measurement: input.unit,
                circulating: input.circulating,
                heating: input.heating,
                estimate: "Heating estimate: ~45 min",
              },
            },
          },
        };
      },
      { state, unit, circulating, heating, language },
    );
  };
  await set("55.3", "°F", true, false);
  await hero.waitFor({ state: "visible" });
  assert.equal(await hero.getAttribute("data-water-tone"), "cool");
  assert.equal(await hero.locator(".water-reading").textContent(), "55.3°F");
  const metrics = await hero.evaluate((el) => {
    const reading = el.querySelector(".water-reading")!;
    const art = el.querySelector(".water-art")!;
    const unit = reading.querySelector("small")!;
    return {
      gap:
        art.getBoundingClientRect().left -
        reading.getBoundingClientRect().right,
      topUnit: getComputedStyle(unit).verticalAlign,
      durations: [...el.querySelectorAll(".water-wave-lines path")].map(
        (path) => getComputedStyle(path).animationDuration,
      ),
    };
  });
  assert(metrics.gap >= 0, "Hero reading and art do not overlap");
  assert.equal(metrics.topUnit, "top");
  assert.equal(new Set(metrics.durations).size, 4);
  const wave = await hero.locator(".water-waves").elementHandle();
  await set("72.2", "°F", true, true);
  assert.equal(await hero.getAttribute("data-water-tone"), "moderate");
  assert.equal(await hero.locator(".water-heat").isVisible(), true);
  assert.equal(await hero.locator(".water-heat path").count(), 3);
  assert.equal(
    await hero.locator(".water-estimate").textContent(),
    "Heating estimate: ~45 min",
  );
  assert(
    await wave!.evaluate((el) => el.isConnected),
    "Animation nodes persist across updates",
  );
  await set("33.9", "°C", true, true, "cs");
  assert.equal(await hero.getAttribute("data-water-tone"), "warm");
  assert.match(
    (await hero.locator(".water-reading").textContent()) ?? "",
    /33,9°C/,
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(
    await hero
      .locator(".water-wave-lines path")
      .first()
      .evaluate((el) => getComputedStyle(el).animationName),
    "none",
  );
  assert.equal(
    await hero
      .locator(".water-heat path")
      .first()
      .evaluate((el) => getComputedStyle(el).animationName),
    "none",
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await set("72.2", "°F", false, true);
  assert.equal(await hero.getAttribute("data-water-presentation"), "still");
  assert.equal(await hero.locator(".water-reading").isVisible(), false);
  assert.equal(await hero.locator(".water-heat").isVisible(), false);
  assert.equal(await hero.locator(".water-estimate").isVisible(), false);
  assert.equal(await hero.locator(".water-flat-lines").isVisible(), true);
  assert.equal(await hero.locator(".water-flat-lines path").count(), 3);
  assert.equal(
    await hero
      .locator(".water-flat-lines path")
      .first()
      .evaluate((el) => getComputedStyle(el).animationName),
    "none",
  );
  await set("72.2", "°F", null, true);
  assert.equal(
    await hero.getAttribute("data-water-presentation"),
    "unavailable",
  );
  assert.equal(await hero.locator(".water-reading").isVisible(), false);
  assert.equal(await hero.locator(".water-art").isVisible(), false);
  await host.evaluate((el) => el.remove());
}
