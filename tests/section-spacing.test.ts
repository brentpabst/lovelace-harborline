import assert from "node:assert/strict";
import { test } from "node:test";

const { attachSectionsSpacing } = (await import(
  new URL("../dist/ui/assets.mjs", import.meta.url).href
)) as {
  attachSectionsSpacing(host: unknown): (() => void) | undefined;
};

test("one opted-in stylesheet is shared and removed only after its last owner leaves", (t) => {
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  type Link = {
    rel: string;
    href: string;
    dataset: Record<string, string>;
    remove(): void;
  };
  class Root {
    children: Link[] = [];
    host = { localName: "hui-sections-view", getRootNode: () => null };
    append(link: Link) {
      this.children.push(link);
    }
  }
  const root = new Root();
  Object.defineProperties(globalThis, {
    ShadowRoot: { configurable: true, value: Root },
    document: {
      configurable: true,
      value: {
        createElement() {
          const link: Link = {
            rel: "",
            href: "",
            dataset: {},
            remove() {
              root.children = root.children.filter((child) => child !== link);
            },
          };
          return link;
        },
      },
    },
  });
  t.after(() => {
    for (const name of ["ShadowRoot", "document"]) {
      const descriptor = previous[name];
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  });
  const owner = { getRootNode: () => root };
  const first = attachSectionsSpacing(owner);
  const second = attachSectionsSpacing(owner);
  assert(first && second);
  assert.equal(root.children.length, 1);
  assert.match(root.children[0].href, /sections-gutters.css$/);
  first();
  first();
  assert.equal(root.children.length, 1, "The other card retains spacing");
  second();
  assert.equal(root.children.length, 0);
  const another = attachSectionsSpacing(owner);
  assert(another);
  assert.equal(root.children.length, 1);
  another();
  assert.equal(root.children.length, 0);
  assert.equal(attachSectionsSpacing({ getRootNode: () => null }), undefined);
});
