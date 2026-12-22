import assert from "node:assert/strict";
import { test } from "node:test";

interface Lifecycle {
  bindDrawerLifecycle(
    dialog: HTMLDialogElement,
    options: {
      backdrop?:
        "outside" | "surface" | false | (() => "outside" | "surface" | false);
      onClose: () => HTMLElement | void;
    },
  ): void;
  showDrawer(dialog: HTMLDialogElement, initialFocus?: HTMLElement): boolean;
}
const { bindDrawerLifecycle, showDrawer } = (await import(
  new URL("../dist/ui/drawers.mjs", import.meta.url).href
)) as Lifecycle;

class TestDialog extends EventTarget {
  open = false;
  isConnected = true;
  hasAttribute() {
    return false;
  }
  getBoundingClientRect() {
    return { left: 10, right: 40, top: 10, bottom: 40 };
  }
  showModal() {
    this.open = true;
  }
  close() {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  }
  click(clientX: number, clientY: number) {
    this.dispatchEvent(Object.assign(new Event("click"), { clientX, clientY }));
  }
  get dialog() {
    return this as unknown as HTMLDialogElement;
  }
}
function trigger(isConnected = true) {
  const calls: FocusOptions[] = [];
  return {
    calls,
    element: {
      isConnected,
      focus(options: FocusOptions) {
        calls.push(options);
      },
    } as HTMLElement,
  };
}

test("drawer background clicks inside its bounds do not dismiss it", () => {
  const panel = new TestDialog();
  const focus = trigger();
  const initial = trigger();
  let cleanups = 0;
  bindDrawerLifecycle(panel.dialog, {
    backdrop: "outside",
    onClose() {
      cleanups++;
      return focus.element;
    },
  });
  assert(showDrawer(panel.dialog, initial.element));
  assert.equal(showDrawer(panel.dialog, initial.element), false);
  assert.deepEqual(initial.calls, [{ preventScroll: true }]);
  panel.click(12, 12);
  assert(panel.open);
  panel.click(9, 12);
  assert.equal(panel.open, false);
  assert.equal(cleanups, 1);
  assert.deepEqual(focus.calls, [{ preventScroll: true }]);
});

test("legacy surface dismissal and nested native dismissal remain selectable", () => {
  const panel = new TestDialog();
  const removedTarget = trigger(false);
  let mode: "surface" | false = false;
  let cleanups = 0;
  bindDrawerLifecycle(panel.dialog, {
    backdrop: () => mode,
    onClose() {
      cleanups++;
      return removedTarget.element;
    },
  });
  assert(showDrawer(panel.dialog));
  panel.click(0, 0);
  panel.dispatchEvent(new Event("close")); // queued close from a discarded session
  assert(panel.open);
  assert.equal(cleanups, 0);
  panel.close();
  assert.equal(cleanups, 1);
  assert.deepEqual(removedTarget.calls, []);
  mode = "surface";
  assert(showDrawer(panel.dialog));
  panel.click(12, 12);
  assert.equal(panel.open, false);
  assert.equal(cleanups, 2);
  panel.isConnected = false;
  assert.equal(showDrawer(panel.dialog), false);
});
