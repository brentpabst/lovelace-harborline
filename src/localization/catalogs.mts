// Harborline-owned presentation strings only. Configuration keys and entity data
// are not translatable. Keep both catalogs in sync; add context-specific keys
// when the same English word serves different grammatical roles.
export const en = {
  "drawer.close": "Close",
  "drawer.closeDetails": "Close details",
  "drawer.content": "Details content",
  "common.unavailable": "Unavailable",
  "common.items.one": "{count} item",
  "common.items.other": "{count} items",
  "common.items.few": "{count} items",
  "common.items.many": "{count} items",
} as const;

export type TranslationKey = keyof typeof en;
export const cs = {
  "drawer.close": "Zavřít",
  "drawer.closeDetails": "Zavřít podrobnosti",
  "drawer.content": "Obsah podrobností",
  "common.unavailable": "Nedostupné",
  "common.items.one": "{count} položka",
  "common.items.other": "{count} položek",
  "common.items.few": "{count} položky",
  "common.items.many": "{count} položky",
} satisfies Record<TranslationKey, string>;
