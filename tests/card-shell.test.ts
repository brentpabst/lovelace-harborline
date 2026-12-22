import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const { renderCardShell, cardTrigger } = (await import(
  new URL("../dist/ui/chrome.mjs", import.meta.url).href
)) as {
  renderCardShell(
    options: {
      className?: string;
      label?: string;
      variant?: "standard" | "hero";
      opensOnClick?: boolean;
    },
    markup: string,
  ): string;
  cardTrigger(label: string, action?: string): string;
};
const read = (path: string) =>
  readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("hero and standard cards use one native shell and one labeled drawer trigger", () => {
  const trigger = cardTrigger('View "details"', "details");
  for (const variant of ["standard", "hero"] as const) {
    const shell = renderCardShell(
      { variant, label: "A <card>", opensOnClick: true },
      "<h2>Contents</h2>" + trigger,
    );
    assert.match(shell, /^<ha-card data-harborline-card /);
    assert(shell.includes('data-harborline-surface="' + variant + '"'));
    assert.match(shell, /class=" card-surface" aria-label="A &lt;card&gt;"/);
    assert.match(
      shell,
      /aria-label="View &quot;details&quot;" aria-haspopup="dialog"/,
    );
    assert.equal(shell.match(/class="card-surface__trigger"/g)?.length, 1);
    assert.match(shell, /<h2>Contents<\/h2>/);
  }
  assert.doesNotMatch(
    renderCardShell({}, "<p>Status only</p>"),
    /card-surface/,
  );
});

test("whole-surface cards share interaction styles instead of defining feature-specific hover", () => {
  const css = read("src/styles/theme.css");
  assert.match(css, /\.card-surface:hover \.card-surface__trigger/);
  assert.match(css, /\.card-surface__trigger:focus-visible/);
  assert.match(css, /:not\(\.card-surface__trigger\)\s*\{[\s\S]*?z-index:\s*2/);
  assert.doesNotMatch(
    read("src/styles/appliance-card.css"),
    /\.more:(?:hover|focus-visible)/,
  );
  assert.doesNotMatch(
    read("src/assets/dashboard/styles/cards/card-surface-v3.css"),
    /\.card-surface__trigger/,
  );
  assert.doesNotMatch(
    read("src/features/appliances.mts"),
    /isCardSurfaceClick|this\.root\.addEventListener\("click"/,
  );
});

test("shared header roles own typography and trigger feedback", () => {
  const shared = read("src/styles/theme.css");
  const local = read("src/assets/dashboard/styles/cards/card-header.css");
  assert.match(shared, /font: var\(--ds-standard-title\);/);
  assert.doesNotMatch(shared, /--ds-standard-title\) !important/);
  assert.doesNotMatch(local, /card-header__title|!important/);
  assert.match(shared, /\.card-surface__trigger:is\(:focus-visible, :active\)/);
});
