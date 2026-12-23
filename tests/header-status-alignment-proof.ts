import assert from "node:assert/strict";
import type { Locator } from "playwright";

/** An inline-block zero-height marker's top is its actual rendered text baseline. */
export async function statusBaselineGeometry(card: Locator) {
  await card.locator("header").waitFor({ state: "visible" });
  return card.evaluate(async (host) => {
    await document.fonts.ready;
    // Native child layout and ResizeObserver measurements settle through paint.
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
    );
    const root = host.shadowRoot!;
    const frame = root.querySelector("header")!;
    const title = frame.querySelector("h1")!;
    const status = frame.querySelector(".page-heading-status-items")!;
    const captions = [
      ...status.querySelectorAll<HTMLElement>(
        ".page-heading-status-item > span:last-child",
      ),
    ];
    const baseline = (el: Element) => {
      const probe = document.createElement("span");
      probe.style.cssText =
        "display:inline-block;inline-size:0;block-size:0;vertical-align:baseline";
      el.append(probe);
      const y = probe.getBoundingClientRect().top;
      probe.remove();
      return y;
    };
    const frameRect = frame.getBoundingClientRect();
    const titleRect = title.getBoundingClientRect();
    const statusRect = status.getBoundingClientRect();
    const relative = (el: Element) => {
      const rect = el.getBoundingClientRect();
      return [
        rect.left - frameRect.left,
        rect.top - frameRect.top,
        rect.width,
        rect.height,
      ];
    };
    return {
      width: host.getBoundingClientRect().width,
      titleBaseline: baseline(title) - frameRect.top,
      statusBaselines: captions.map((el) => baseline(el) - frameRect.top),
      title: relative(title),
      status: relative(status),
      slots: [
        ...frame.querySelectorAll(":scope > .page-heading-slot:not([hidden])"),
      ].map(relative),
      clock:
        frame.querySelector(".clock") &&
        getComputedStyle(frame.querySelector(".clock")!).display !== "none"
          ? relative(frame.querySelector(".clock")!)
          : null,
      frameHeight: frameRect.height,
      font: getComputedStyle(title).fontFamily,
      inSameRow:
        statusRect.top < titleRect.bottom - 1 &&
        statusRect.bottom > titleRect.top + 1,
      overflow: host.scrollWidth - host.clientWidth,
    };
  });
}

export async function verifyHeaderStatusAlignment(
  center: Locator,
  baseline: Locator,
  { wide, label }: { wide: boolean; label: string },
) {
  const a = await statusBaselineGeometry(center);
  const b = await statusBaselineGeometry(baseline);
  const display = label + " " + JSON.stringify({ center: a, baseline: b });
  assert(
    a.overflow <= 2 && b.overflow <= 2,
    display + " no horizontal overflow",
  );
  if (wide) {
    assert(a.inSameRow && b.inSameRow, display + " inline desktop status");
    assert(
      Math.abs(a.titleBaseline - a.statusBaselines[0]) > 8,
      display + " default center unchanged",
    );
    assert(
      b.statusBaselines.every((y) => Math.abs(b.titleBaseline - y) <= 1.5),
      display + " actual text baseline aligned",
    );
  } else if (b.inSameRow) {
    // A narrow desktop rail may fit the status group but wrap adjacent native controls.
    assert(
      Math.abs(b.titleBaseline - b.statusBaselines[0]) <= 1.5,
      display + " first inline text baseline stays aligned",
    );
  }
  assert.equal(b.inSameRow, a.inSameRow, display + " same wrapping behavior");
  assert.deepEqual(b.title, a.title, display + " title position unchanged");
  assert.deepEqual(b.slots, a.slots, display + " native slots unchanged");
  return { center: a, baseline: b };
}
