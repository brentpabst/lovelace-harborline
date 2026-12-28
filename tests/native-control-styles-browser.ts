import assert from "node:assert/strict";
import type { Page } from "playwright";

/** Synthetic native element tree. The disposable HA test exercises real HA
 * cards separately; this contract catches opt-in scope/lifecycle regressions. */
export async function checkNativeControlStyles(
  page: Page,
  width: number,
  palette: "light" | "dark",
) {
  await page.evaluate(() => {
    const registry = customElements;
    type Config = {
      type: string;
      name?: string;
      harborline_presentation?: string;
      features?: Config[];
      cards?: Config[];
      card?: Config;
    };
    const shadowMarkup = (tag: string, markup: string) => {
      if (registry.get(tag)) return;
      registry.define(
        tag,
        class extends HTMLElement {
          constructor() {
            super();
            this.attachShadow({ mode: "open" }).innerHTML = markup;
          }
        },
      );
    };
    shadowMarkup(
      "ha-tile-container",
      '<style>:host{display:block}.container{display:flex;gap:8px;padding:10px}.row{display:flex;gap:4px}.content{display:block}</style><div class="container"><div class="row"><slot name="icon"></slot><slot name="info"></slot></div><div class="content"><slot name="features"></slot></div></div>',
    );
    shadowMarkup(
      "ha-control-select",
      '<div class="container"><button class="option selected">Pool</button><button class="option">Spa</button></div>',
    );
    shadowMarkup(
      "hui-select-options-card-feature",
      "<ha-control-select></ha-control-select>",
    );
    shadowMarkup("hui-card-feature", "<slot></slot>");
    shadowMarkup("hui-card-features", "<slot></slot>");
    shadowMarkup("ha-markdown", "<hr>");
    class FakeTile extends HTMLElement {
      _config?: Config;
      setConfig(config: Config) {
        this._config = config;
        const root = this.shadowRoot ?? this.attachShadow({ mode: "open" });
        root.innerHTML =
          '<style>:host{display:block}ha-card{display:block;box-sizing:border-box;background:transparent;min-height:44px}ha-tile-icon,ha-tile-info{display:block}</style><ha-card><ha-tile-container><ha-tile-icon slot="icon">icon</ha-tile-icon><ha-tile-info slot="info"><button>label</button></ha-tile-info>' +
          (config.features?.length
            ? '<hui-card-features slot="features"><hui-card-feature>' +
              (config.features[0]?.type === "select-options"
                ? "<hui-select-options-card-feature></hui-select-options-card-feature>"
                : "<button>Temperature</button>") +
              "</hui-card-feature></hui-card-features>"
            : "") +
          "</ha-tile-container></ha-card>";
        root.querySelector("ha-tile-info button")!.textContent =
          config.name ?? "Native";
      }
    }
    registry.define("hui-tile-card", FakeTile);
    const create = (config: Config): HTMLElement => {
      const child = document.createElement(
        "hui-" + config.type + "-card",
      ) as HTMLElement & { setConfig(c: Config): void };
      child.setConfig(config);
      return child;
    };
    class NativeContainer extends HTMLElement {
      setConfig(config: Config) {
        const root = this.shadowRoot ?? this.attachShadow({ mode: "open" });
        const surface = document.createElement("div");
        if (config.type === "grid" || config.type === "horizontal-stack") {
          surface.style.display = "grid";
          surface.style.gridTemplateColumns = "repeat(2,minmax(0,1fr))";
        }
        surface.style.gap = "8px";
        for (const child of config.cards ?? []) surface.append(create(child));
        root.replaceChildren(surface);
      }
    }
    for (const tag of [
      "hui-vertical-stack-card",
      "hui-horizontal-stack-card",
      "hui-grid-card",
    ]) {
      registry.define(tag, class extends NativeContainer {});
    }
    class NativeCondition extends HTMLElement {
      setConfig(config: Config) {
        const root = this.shadowRoot ?? this.attachShadow({ mode: "open" });
        root.replaceChildren();
        if (config.card) root.append(create(config.card));
      }
    }
    registry.define("hui-conditional-card", NativeCondition);
    registry.define(
      "hui-markdown-card",
      class extends HTMLElement {
        setConfig() {
          (this.shadowRoot ?? this.attachShadow({ mode: "open" })).innerHTML =
            "<ha-markdown></ha-markdown>";
        }
      },
    );
    // An opaque installed custom child with its own native-looking element
    // must not inherit the adapter's shadow-root patches.
    registry.define(
      "fixture-opaque",
      class extends HTMLElement {
        setConfig() {
          const root = this.shadowRoot ?? this.attachShadow({ mode: "open" });
          root.replaceChildren(create({ type: "tile", name: "Opaque child" }));
        }
      },
    );
    const prior = (
      window as unknown as {
        loadCardHelpers: () => Promise<{
          createCardElement(c: Config): HTMLElement;
        }>;
      }
    ).loadCardHelpers;
    (
      window as unknown as {
        loadCardHelpers: () => Promise<{
          createCardElement(c: Config): HTMLElement;
        }>;
      }
    ).loadCardHelpers = async () => ({
      createCardElement: (config) =>
        config.type.startsWith("custom:")
          ? (() => {
              const el = document.createElement(
                config.type.slice(7),
              ) as HTMLElement & { setConfig(c: Config): void };
              el.setConfig(config);
              return el;
            })()
          : create(config),
    });
    const inactive = {
      tap_action: { action: "none" },
      icon_tap_action: { action: "none" },
    };
    const tile = (name: string, config: object = {}) => ({
      type: "tile",
      name,
      ...config,
    });
    const children = {
      type: "vertical-stack",
      cards: [
        tile("Selector", {
          ...inactive,
          features: [{ type: "select-options" }],
          harborline_presentation: "features-only",
        }),
        {
          type: "horizontal-stack",
          cards: [
            tile("Actuator", {
              tap_action: {
                action: "toggle",
                confirmation: { text: "Confirm?" },
              },
            }),
            tile("Read-only", {
              ...inactive,
              harborline_presentation: "read-only",
            }),
          ],
        },
        { type: "markdown", content: "---" },
        tile("Setpoint", {
          ...inactive,
          features_position: "inline",
          features: [{ type: "target-temperature" }],
          harborline_presentation: "inline",
        }),
        {
          type: "grid",
          cards: [
            tile("Other"),
            { type: "conditional", card: tile("Initial conditional") },
          ],
        },
      ],
    };
    type Shell = HTMLElement & { setConfig(c: object): void; hass: object };
    const mount = (id: string, config: object) => {
      const el = document.createElement("harborline-card") as Shell;
      el.id = id;
      el.setConfig(config);
      el.hass = { states: {} };
      document.querySelector("main")!.append(el);
      return el;
    };
    mount("styled-controls", {
      title: "Native controls",
      native_controls: true,
      card: children,
    });
    mount("plain-tile", { title: "Unstyled", card: tile("Plain") });
    mount("opaque-card", {
      title: "Opaque",
      native_controls: true,
      card: { type: "custom:fixture-opaque" },
    });
    for (const tone of ["info", "warning", "danger"])
      mount("tone-" + tone, {
        title: "A long alert title for compact status presentation",
        variant: "pill",
        tone,
        details: "Fixture",
      });
    // Preserve previous fixture helper for cleanup without changing test inputs.
    (
      window as unknown as { priorNativeHelpers: typeof prior }
    ).priorNativeHelpers = prior;
  });
  const styled = page.locator("#styled-controls");
  await styled.locator("hui-tile-card").first().waitFor({ state: "visible" });
  const first = styled.locator("hui-tile-card").first();
  await first
    .locator("style[data-harborline-native-controls]")
    .first()
    .waitFor({ state: "attached" });
  const tiles = styled.locator("hui-tile-card");
  assert.equal(await tiles.count(), 6);
  const values = await styled.evaluate((el) => {
    const roots = (root: Document | Element | ShadowRoot): Element[] =>
      Array.from(root.querySelectorAll("*")).flatMap((node) => [
        node,
        ...(node.shadowRoot ? roots(node.shadowRoot) : []),
      ]);
    const all = roots(el.shadowRoot!);
    const tiles = all.filter((x) => x.localName === "hui-tile-card");
    const surface = (n: number) =>
      tiles[n]!.shadowRoot!.querySelector("ha-card")!;
    const info = (n: number) =>
      tiles[n]!.shadowRoot!.querySelector("ha-tile-info")!;
    return {
      regular: getComputedStyle(surface(1)).backgroundColor,
      selector: getComputedStyle(surface(0)).backgroundColor,
      hiddenIdentity: getComputedStyle(info(0)).display,
      inlineIdentity: getComputedStyle(info(3)).display,
      readOnly: getComputedStyle(surface(2)).opacity,
      selectBorder: getComputedStyle(
        all
          .find((x) => x.localName === "ha-control-select")!
          .shadowRoot!.querySelector(".option")!,
      ).borderTopStyle,
      divider: getComputedStyle(
        all
          .find((x) => x.localName === "ha-markdown")!
          .shadowRoot!.querySelector("hr")!,
      ).borderTopStyle,
      confirmation: (
        tiles[1] as HTMLElement & { _config?: { tap_action?: object } }
      )._config!.tap_action,
      overflow: el.scrollWidth <= el.clientWidth + 1,
    };
  });
  assert.notEqual(values.regular, "rgba(0, 0, 0, 0)");
  assert.equal(values.selector, "rgba(0, 0, 0, 0)");
  assert.equal(values.hiddenIdentity, "none");
  assert.notEqual(values.inlineIdentity, "none");
  assert.equal(values.readOnly, "0.66");
  assert.equal(values.selectBorder, "solid");
  assert.equal(values.divider, "solid");
  assert.deepEqual(values.confirmation, {
    action: "toggle",
    confirmation: { text: "Confirm?" },
  });
  assert(values.overflow);
  for (const id of ["#plain-tile", "#opaque-card"]) {
    const other = page.locator(id).locator("hui-tile-card");
    await other.waitFor({ state: "visible" });
    assert.equal(
      await other.locator("style[data-harborline-native-controls]").count(),
      0,
    );
  }
  await styled.locator("hui-conditional-card").evaluate((el) => {
    (el as HTMLElement & { setConfig(c: object): void }).setConfig({
      card: { type: "tile", name: "New conditional" },
    });
  });
  const conditional = styled.locator("hui-conditional-card hui-tile-card");
  await conditional.getByText("New conditional").waitFor({ state: "visible" });
  await conditional
    .locator("style[data-harborline-native-controls]")
    .first()
    .waitFor({ state: "attached" });
  const paletteColors = ["#2048ae", "#c26714", "#b43838"];
  for (const [i, tone] of ["info", "warning", "danger"].entries()) {
    const host = page.locator("#tone-" + tone);
    await host.evaluate((el, colors) => {
      el.style.setProperty("--info-color", colors[0]!);
      el.style.setProperty("--warning-color", colors[1]!);
      el.style.setProperty("--error-color", colors[2]!);
      el.style.setProperty("--ha-card-background", "#fffdfa");
    }, paletteColors);
    const surface = host.locator("ha-card.embedded-card");
    await surface.waitFor({ state: "visible" });
    const border = await surface.evaluate(
      (el) => getComputedStyle(el).borderTopColor,
    );
    const rgb = paletteColors[i]!.slice(1)
      .match(/../g)!
      .map((v) => parseInt(v, 16));
    assert.equal(border, `rgb(${rgb.join(", ")})`);
  }
  await page.screenshot({
    path: `.local/render-proof/native-controls-${width}-${palette}.png`,
    fullPage: true,
  });
  // Reconfiguration removes our opt-in; new native child remains untouched.
  await styled.evaluate((el) => {
    (el as HTMLElement & { setConfig(c: object): void }).setConfig({
      title: "No style",
      card: { type: "tile", name: "Reconfigured" },
    });
  });
  await styled.getByText("Reconfigured").waitFor({ state: "visible" });
  assert.equal(
    await styled.locator("style[data-harborline-native-controls]").count(),
    0,
  );
  await page.evaluate(() => {
    const globals = window as unknown as {
      loadCardHelpers: unknown;
      priorNativeHelpers: unknown;
    };
    globals.loadCardHelpers = globals.priorNativeHelpers;
  });
}
