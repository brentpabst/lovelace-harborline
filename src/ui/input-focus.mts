// Browsers can retain :focus-visible after programmatically opening/closing
// a dialog from a touch, particularly when the previously focused element
// was keyboard-visible. Keep semantic focus; gate only its pointer decoration.
const marker = "data-harborline-pointer-focus";
type InputScope = {
  roots: WeakSet<ShadowRoot>;
  pointer: boolean;
  marked?: Element;
};
const scopeKey = Symbol.for("harborline.input-focus");
type ScopedDocument = Document & { [scopeKey]?: InputScope };

function registeredButton(
  scope: InputScope,
  node: EventTarget,
): node is Element {
  const element = node as Element;
  return (
    typeof element?.matches === "function" &&
    typeof element.getRootNode === "function" &&
    scope.roots.has(element.getRootNode() as ShadowRoot) &&
    element.matches('button, a[href], [role="button"], [role="link"]')
  );
}

function clear(scope: InputScope): void {
  scope.marked?.removeAttribute(marker);
  scope.marked = undefined;
}

function mark(scope: InputScope, node?: EventTarget): void {
  if (scope.pointer && scope.marked && scope.marked === node) return;
  clear(scope);
  if (!scope.pointer || !node || !registeredButton(scope, node)) return;
  node.setAttribute(marker, "");
  scope.marked = node;
}

function observeFocus(scope: InputScope, owner: Document | ShadowRoot): void {
  owner.addEventListener(
    "focusin",
    (event) => mark(scope, event.composedPath()[0]),
    true,
  );
  owner.addEventListener(
    "focusout",
    (event) => {
      if (event.composedPath()[0] === scope.marked) clear(scope);
    },
    true,
  );
}
function registerRoot(scope: InputScope, root: ShadowRoot): void {
  if (scope.roots.has(root)) return;
  scope.roots.add(root);
  // Same-root transitions can be retargeted to the same host and never reach
  // the document. Observe locally too, including trigger ↔ drawer dismiss.
  observeFocus(scope, root);
}

/** Track actual interaction modality once per document, across independent
 * Harborline module copies. Never mark a native HA or third-party shadow root;
 * leave text fields, selects and arbitrary focusable content to the browser. */
export function trackHarborlineInput(root: ShadowRoot): void {
  const doc = root.ownerDocument as ScopedDocument;
  let scope = doc[scopeKey];
  if (scope) {
    registerRoot(scope, root);
    return;
  }
  scope = { roots: new WeakSet(), pointer: false };
  registerRoot(scope, root);
  doc[scopeKey] = scope;
  const state = scope;
  const pointer = (event: Event) => {
    if (!event.isTrusted) return;
    state.pointer = true;
    clear(state);
    const target = event
      .composedPath()
      .find((node) => registeredButton(state, node));
    // Re-tapping a focused button may not emit another focus event.
    if (target && registeredButton(state, target) && target.matches(":focus"))
      mark(state, target);
  };
  const keyboard = () => {
    state.pointer = false;
    clear(state);
  };
  doc.addEventListener("pointerdown", pointer, true);
  doc.addEventListener("touchstart", pointer, { capture: true, passive: true });
  doc.addEventListener(
    "keydown",
    (event) => {
      if (event.isTrusted) keyboard();
    },
    true,
  );
  doc.addEventListener(
    "click",
    (event) => {
      // Keyboard and assistive technology may activate a button with a trusted
      // zero-detail click. Synthetic .click() delegation from a pointer tap
      // is untrusted; it must not change modality.
      if (
        event.isTrusted &&
        event.detail === 0 &&
        !(event as PointerEvent).pointerType
      )
        keyboard();
    },
    true,
  );
  observeFocus(state, doc);
}
