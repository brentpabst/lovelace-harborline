import { en, cs, type TranslationKey } from "./catalogs.mjs";
import type { HomeAssistant, EntityState } from "../types.js";

type LocaleSource = Pick<HomeAssistant, "locale" | "language">;
const FALLBACK = "en-US";
export function resolveLocale(hass?: LocaleSource): string {
  for (const candidate of [hass?.locale?.language, hass?.language]) {
    if (!candidate || typeof candidate !== "string") continue;
    try {
      const [locale] = Intl.getCanonicalLocales(candidate.replace(/_/g, "-"));
      if (Intl.NumberFormat.supportedLocalesOf([locale]).length) return locale;
    } catch {
      // A corrupt locale must not prevent a card from rendering.
    }
  }
  return FALLBACK;
}
export function catalogLanguage(locale: string): "en" | "cs" {
  try {
    return new Intl.Locale(locale).language === "cs" ? "cs" : "en";
  } catch {
    return "en";
  }
}

type Substitutions = Readonly<Record<string, string | number>>;
export function translate(
  locale: string,
  key: TranslationKey,
  substitutions: Substitutions = {},
): string {
  const catalog = catalogLanguage(locale) === "cs" ? cs : en;
  const message = catalog[key] ?? en[key];
  if (message === undefined)
    throw new Error("Unknown localization key: " + key);
  // Plain text only: HTML callers must escape the entire result once, while
  // textContent and setAttribute need the raw string.
  return message.replace(/\{([a-zA-Z][a-zA-Z0-9_]*)\}/g, (placeholder, name) =>
    Object.hasOwn(substitutions, name)
      ? String(substitutions[name])
      : placeholder,
  );
}

export function itemCount(locale: string, count: number): string {
  const language = catalogLanguage(locale);
  const category = new Intl.PluralRules(language).select(count);
  const key = ("common.items." + category) as TranslationKey;
  return translate(
    locale,
    Object.hasOwn(en, key) ? key : "common.items.other",
    {
      count: formatNumber(locale, count),
    },
  );
}
export function formatNumber(
  locale: string,
  value: number,
  options?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat(
    resolveLocale({ language: locale }),
    options,
  ).format(value);
}

/** Never infer a measurement's unit from an unrelated entity or append a default
 * imperial unit. HA sensors report their raw unit in unit_of_measurement. If
 * an entity explicitly omits it, use only the relevant HA configured unit. */
export function measurementUnit(
  entity: EntityState | undefined,
  configuredUnit?: string,
): string | undefined {
  const native = entity?.attributes?.unit_of_measurement;
  const unit =
    typeof native === "string" && native.trim() ? native : configuredUnit;
  return typeof unit === "string" && unit.trim() ? unit : undefined;
}

/** Respect a user's explicit HA clock preference, otherwise the selected locale. */
export function hourFormat(hass?: LocaleSource): Intl.DateTimeFormatOptions {
  switch (hass?.locale?.time_format) {
    case "12":
      return { hour12: true };
    case "24":
      return { hour12: false };
    case "system": {
      const hourCycle = new Intl.DateTimeFormat(undefined, {
        hour: "numeric",
      }).resolvedOptions().hourCycle;
      return hourCycle ? { hourCycle } : {};
    }
    default:
      return {};
  }
}
