import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type * as Chrome from "../src/ui/chrome.mjs";

const { renderCardShell, cardHeader } = (await import(
  new URL("../dist/ui/chrome.mjs", import.meta.url).href
)) as typeof Chrome;

const read = (path: string) =>
  readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("shell variants use one native surface, one optional shared header, and one content slot", () => {
  const header = cardHeader({
    title: "A <title>",
    icon: 'mdi:alarm" data-bad="unsafe',
    action: "details",
    actionLabel: 'View "details"',
  });
  for (const variant of ["standard", "hero", "media"] as const) {
    const shell = renderCardShell(
      { variant, label: "A <card>", activation: "card", header },
      "<p>Contents</p>",
    );
    assert.match(shell, /^<ha-card data-harborline-card /);
    assert(shell.includes('data-harborline-surface="' + variant + '"'));
    assert(shell.includes('data-harborline-activation="card"'));
    assert.match(shell, /aria-label="A &lt;card&gt;"/);
    assert.match(shell, /A &lt;title&gt;<\/h2>/);
    assert.doesNotMatch(shell, /data-bad="unsafe"/);
    assert.match(
      shell,
      /aria-label="View &quot;details&quot;" aria-haspopup="dialog"/,
    );
    assert.equal(
      shell.match(/data-harborline-pattern="card-header"/g)?.length,
      1,
    );
    assert.equal(shell.match(/data-harborline-action\b/g)?.length, 1);
    assert.match(
      shell,
      /<\/header><div data-harborline-card-content><p>Contents<\/p>/,
    );
  }
});

test("empty/status-only headers have no gap or fake action, and routes are not dialogs", () => {
  assert.equal(cardHeader(), "");
  assert.equal(cardHeader({ title: " " }), "");
  const readonly = cardHeader({
    title: "Conditions",
    action: "details",
    actionLabel: "Open",
    disabled: true,
  });
  assert.match(readonly, /Conditions/);
  assert.doesNotMatch(readonly, /button|ha-icon/);
  const navigation = cardHeader({
    action: "navigate",
    actionLabel: "Open Weather",
    popup: false,
  });
  assert.match(navigation, /data-action="navigate"/);
  assert.doesNotMatch(navigation, /aria-haspopup|card-header__copy/);
  const titleAction = cardHeader({
    title: "Accessible title",
    action: "navigate",
    actionLabel: "Open",
    showChevron: false,
  });
  assert.match(
    titleAction,
    /h2[^>]*><button[^>]+>Accessible title<\/button><\/h2>/,
  );
  assert.doesNotMatch(titleAction, /card-surface__trigger|<svg/);
  const fullBleed = renderCardShell({ variant: "media" }, "<p>Frame</p>");
  assert.match(fullBleed, /data-harborline-inset="full-bleed"/);
  assert.doesNotMatch(fullBleed, /card-header|card-surface__trigger/);
});

test("the shared shell controls feedback, not feature-specific overlays and styles", () => {
  const css = read("src/styles/theme.css");
  assert.match(css, /data-harborline-activation="card"\]:hover/);
  assert.match(css, /\[data-harborline-action\]:focus-visible/);
  assert.match(css, /font: var\(--ds-standard-title\);/);
  assert.doesNotMatch(
    css,
    /--ds-standard-title\) !important|\.card-surface__trigger::after/,
  );
  assert.doesNotMatch(
    read("src/styles/appliance-card.css"),
    /card-title|\.more:(?:hover|focus-visible)/,
  );
  assert.doesNotMatch(
    read("src/styles/extracted/security-cameras-01.css"),
    /\.head\s+h2/,
  );
  assert.doesNotMatch(
    read("src/styles/extracted/activity-01.css"),
    /h2\.card-title|\.card-title\s*\{/,
  );
  assert.doesNotMatch(
    read("src/features/appliances.mts"),
    /this\.root\.addEventListener\("click"/,
  );
});

test("standard shells opt into compact header rhythm while roomy shells keep their approved geometry", () => {
  const header = cardHeader({ title: "Conditions" });
  const normal = renderCardShell({ header }, "");
  const roomy = renderCardShell({ header, headerDensity: "roomy" }, "");
  assert.match(normal, /data-harborline-header-density="compact"/);
  assert.match(roomy, /data-harborline-header-density="roomy"/);
  const css = read("src/styles/theme.css");
  assert.match(css, /--ds-card-header-compact-height:\s*20px/);
  assert.match(css, /data-harborline-header-density="compact"/);
  assert.doesNotMatch(
    read("src/styles/extracted/security-entry-01.css"),
    /\.entry-alarm-card\s*\{[^}]*background-image\s*:/,
  );
});

test("paired pills retain separate logo and matchup separator spacing", () => {
  const css = read("src/styles/theme.css");
  assert.match(css, /\.embedded-pill-logo-group\s*\{[^}]*\bgap:\s*5px;/);
  assert.match(
    css,
    /\.embedded-pill-logo-separator\s*\{[^}]*margin-inline:\s*4px;/,
  );
});
