import assert from "node:assert/strict";

export type SharedPageTitleBox = {
  insetInlineStart: number;
  offsetBlockStart: number;
};

export function sharedPageTitleBox(host: HTMLElement): SharedPageTitleBox {
  const frame = host.shadowRoot?.querySelector(".harborline-page-heading");
  const title = frame?.querySelector("h1");
  assert.ok(frame && title, "header frame and title must be present");
  const frameRect = frame.getBoundingClientRect();
  const titleRect = title.getBoundingClientRect();
  return {
    insetInlineStart: titleRect.left - frameRect.left,
    offsetBlockStart: titleRect.top - frameRect.top,
  };
}

export function verifySharedPageTitleBoxes(
  boxes: SharedPageTitleBox[],
  display: string,
  tolerance = 1,
): SharedPageTitleBox[] {
  assert.ok(boxes.length >= 2, display + " needs at least two headers");
  const [reference, ...rest] = boxes;
  for (const box of rest) {
    assert.ok(
      Math.abs(box.insetInlineStart - reference.insetInlineStart) <= tolerance,
      `${display} title inset aligned within ${tolerance}px: ${JSON.stringify({ reference, box })}`,
    );
    assert.ok(
      Math.abs(box.offsetBlockStart - reference.offsetBlockStart) <= tolerance,
      `${display} title block offset aligned within ${tolerance}px: ${JSON.stringify({ reference, box })}`,
    );
  }
  return boxes;
}

export function verifySharedPageTitleAlignment(
  hosts: HTMLElement[],
  display: string,
  tolerance = 1,
): SharedPageTitleBox[] {
  return verifySharedPageTitleBoxes(
    hosts.map(sharedPageTitleBox),
    display,
    tolerance,
  );
}
