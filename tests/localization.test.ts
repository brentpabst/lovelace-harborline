import assert from "node:assert/strict";
import { test } from "node:test";
const {
  resolveLocale,
  catalogLanguage,
  translate,
  itemCount,
  formatNumber,
  measurementUnit,
} = await import(
  new URL("../dist/localization/locale.mjs", import.meta.url).href
);
const { en, cs } = await import(
  new URL("../dist/localization/catalogs.mjs", import.meta.url).href
);
const { escapeHtml } = await import(
  new URL("../dist/ui/markup.mjs", import.meta.url).href
);
test("HA selected locale takes precedence, regional Czech and English fallback", () => {
  assert.equal(
    resolveLocale({ locale: { language: "cs_CZ" }, language: "en" }),
    "cs-CZ",
  );
  assert.equal(
    resolveLocale({ locale: { language: "invalid locale" }, language: "cs" }),
    "cs",
  );
  assert.equal(resolveLocale(), "en-US");
  assert.equal(catalogLanguage("cs-CZ"), "cs");
  assert.equal(translate("fr-FR", "drawer.close"), "Close");
  assert.equal(translate("cs-CZ", "drawer.close"), "Zavřít");
  assert.throws(() => translate("cs", "drawer.missing"));
});
test("translation keys and interpolation placeholders match in both catalogs", () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(cs).sort());
  for (const key of Object.keys(en)) {
    const tokens = (s: string) =>
      [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();
    assert.deepEqual(tokens(en[key]), tokens(cs[key]), key);
  }
  const hostile = '<script>alert("x")</script>';
  const raw = translate("cs", "common.items.one", { count: hostile });
  assert.equal(raw, hostile + " položka");
  assert.equal(
    escapeHtml(raw),
    "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; položka",
  );
});
test("CLDR Czech plural and number formatting, no substituted English phrases", () => {
  assert.equal(itemCount("cs-CZ", 1), "1 položka");
  assert.equal(itemCount("cs-CZ", 3), "3 položky");
  assert.equal(itemCount("cs-CZ", 5), "5 položek");
  assert.equal(itemCount("cs-CZ", 1.5), "1,5 položky");
  assert.equal(itemCount("en-US", 2), "2 items");
  assert.equal(formatNumber("cs-CZ", 12.5), "12,5");
});
test("measurements preserve the bound entity unit over HA defaults", () => {
  for (const unit of [
    "°C",
    "°F",
    "km/h",
    "mph",
    "m/s",
    "kn",
    "mm",
    "in",
    "hPa",
    "mbar",
    "inHg",
    "%",
    "m",
    "ft",
  ]) {
    assert.equal(
      measurementUnit(
        { state: "1", attributes: { unit_of_measurement: unit } },
        "different",
      ),
      unit,
    );
  }
  assert.equal(measurementUnit({ state: "3", attributes: {} }, "mm"), "mm");
  assert.equal(
    measurementUnit({ state: "unknown", attributes: {} }),
    undefined,
  );
});
