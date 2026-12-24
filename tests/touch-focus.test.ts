import assert from "node:assert/strict";
import { test } from "node:test";

type Listener = (
  event: Partial<Event> & { detail?: number; pointerType?: string },
) => void;
const build = new URL("../dist/ui/input-focus.mjs", import.meta.url).href;
test("pointer focus is marked only in registered shadow roots and keyboard/AT restores visible focus", async () => {
  const { trackHarborlineInput } = await import(build);
  const listeners = new Map<string, Listener>();
  const doc = {
    addEventListener: (type: string, listener: Listener) => {
      assert(!listeners.has(type), "One capture listener per document");
      listeners.set(type, listener);
    },
  };
  const local = new Map<string, Listener>();
  const root = {
    ownerDocument: doc,
    getRootNode: () => root,
    addEventListener: (type: string, listener: Listener) => {
      assert(!local.has(type), "One listener per registered root");
      local.set(type, listener);
    },
  };
  const unrelated = { ownerDocument: doc };
  function button(owner: object, type = "button") {
    const attrs = new Set<string>();
    const element = {
      getRootNode: () => owner,
      matches: (selector: string) =>
        selector === ":focus" ||
        (type === "button" && selector.includes("button")),
      setAttribute: (key: string) => attrs.add(key),
      removeAttribute: (key: string) => attrs.delete(key),
    };
    return {
      element,
      marked: () => attrs.has("data-harborline-pointer-focus"),
    };
  }
  const trigger = button(root);
  const dismiss = button(root);
  const native = button(unrelated);
  const input = button(root, "input");
  function emit(
    type: string,
    target: object,
    options: {
      detail?: number;
      pointerType?: string;
      isTrusted?: boolean;
    } = {},
  ) {
    listeners.get(type)!({
      type,
      composedPath: () => [target] as EventTarget[],
      isTrusted: true,
      ...options,
    });
  }
  trackHarborlineInput(root);
  trackHarborlineInput(root);
  // Browser composed paths include non-Element nodes (e.g. a registered
  // ShadowRoot whose getRootNode() returns itself).
  emit("pointerdown", root);
  emit("focusin", root);
  emit("pointerdown", trigger.element);
  emit("focusin", trigger.element);
  assert(trigger.marked(), "Pointer-focused button must be marked");
  // Focus transitions inside one shadow tree do not necessarily cross the
  // boundary: relatedTarget is retargeted to the same host.
  local.get("focusout")!({
    composedPath: () => [trigger.element] as unknown as EventTarget[],
  });
  local.get("focusin")!({
    composedPath: () => [dismiss.element] as unknown as EventTarget[],
  });
  assert(!trigger.marked());
  assert(dismiss.marked(), "Programmatic dismissal focus inherits modality");
  emit("pointerdown", dismiss.element);
  emit("focusout", dismiss.element);
  emit("focusin", trigger.element);
  assert(
    trigger.marked(),
    "Restored pointer focus must not become keyboard-visible",
  );
  emit("keydown", trigger.element);
  assert(
    !trigger.marked(),
    "Keyboard navigation restores visible focus immediately",
  );
  emit("focusin", dismiss.element);
  assert(!dismiss.marked());
  emit("pointerdown", trigger.element);
  emit("click", trigger.element, { detail: 0, isTrusted: false });
  emit("focusin", dismiss.element);
  assert(
    dismiss.marked(),
    "Delegated programmatic click preserves pointer modality",
  );
  emit("click", trigger.element, { detail: 0 });
  assert(
    !dismiss.marked(),
    "Trusted assistive/keyboard synthetic click clears marker",
  );
  emit("focusin", trigger.element);
  assert(!trigger.marked());
  emit("pointerdown", native.element);
  emit("focusin", native.element);
  assert(
    !native.marked(),
    "Native HA controls outside registered roots are untouched",
  );
  emit("focusin", input.element);
  assert(!input.marked(), "Typing controls retain their focus styling");
});
