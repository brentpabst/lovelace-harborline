/** Shared geometry assertion for standalone ZIP and actual native HA heading. */
import assert from "node:assert/strict";
import type { Locator } from "playwright";

export async function verifyClockContainer(
  card: Locator,
  {
    rail,
    clockVisible,
    label,
  }: { rail: boolean; clockVisible: boolean; label: string },
) {
  await card.locator("header").waitFor({ state: "visible" });
  const shape = await card.evaluate(async (host) => {
    await document.fonts.ready;
    const frame = host.shadowRoot!.querySelector("header")!;
    const h1 = frame.querySelector("h1")!;
    const clock = frame.querySelector<HTMLElement>(".clock")!;
    const clockRow = clock.querySelector(".clock-row")!;
    const hostRect = host.getBoundingClientRect();
    const titleRect = h1.getBoundingClientRect();
    const clockRect = clock.getBoundingClientRect();
    const rowRect = clockRow.getBoundingClientRect();
    const headingText = document.createRange();
    headingText.selectNodeContents(h1);
    const textRect = headingText.getBoundingClientRect();
    const lineHeight = parseFloat(getComputedStyle(h1).lineHeight);
    return {
      hostWidth: hostRect.width,
      hostLeft: hostRect.left,
      hostRight: hostRect.right,
      scrollWidth: host.scrollWidth,
      clientWidth: host.clientWidth,
      titleWidth: titleRect.width,
      titleTop: titleRect.top,
      titleBottom: titleRect.bottom,
      titleHeight: titleRect.height,
      titleRight: titleRect.right,
      titleTextWidth: textRect.width,
      titleTextLeft: textRect.left,
      titleTextRight: textRect.right,
      lineHeight,
      clockTop: clockRect.top,
      clockRight: clockRect.right,
      clockLeft: clockRect.left,
      clockRowRight: rowRect.right,
      clockDisplay: getComputedStyle(clock).display,
      frameHeight: frame.getBoundingClientRect().height,
    };
  });
  const proof = label + " " + JSON.stringify(shape);
  assert(
    shape.scrollWidth <= shape.clientWidth + 2,
    proof + " horizontal overflow",
  );
  assert(
    shape.titleTextLeft >= shape.hostLeft - 1 &&
      shape.titleTextRight <= shape.hostRight + 1,
    proof + " heading text clipped",
  );
  assert(
    shape.titleHeight / shape.lineHeight <= 3.1,
    proof + " excessive greeting line breaks",
  );
  assert.equal(
    shape.clockDisplay !== "none",
    clockVisible,
    proof + " clock visibility",
  );
  if (rail) {
    assert(
      shape.titleWidth >= shape.hostWidth - 40,
      proof + " heading needs nearly full rail width",
    );
    assert(shape.frameHeight < 380, proof + " rail masthead unexpectedly tall");
    if (clockVisible)
      assert(
        shape.clockTop >= shape.titleBottom - 1,
        proof + " rail clock must follow title",
      );
  }
  if (clockVisible) {
    assert(
      shape.clockLeft >= shape.hostLeft - 1 &&
        shape.clockRight <= shape.hostRight + 1 &&
        shape.clockRowRight <= shape.hostRight + 1,
      proof + " clock clipped",
    );
    if (!rail)
      assert(
        shape.clockTop < shape.titleBottom,
        proof + " wide masthead must retain side-by-side clock",
      );
  }
  return shape;
}
