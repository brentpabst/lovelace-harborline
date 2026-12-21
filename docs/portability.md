# Card and theme contract

Harborline cards must function on any Lovelace dashboard with Home Assistant's
default theme. The optional Harborline YAML should make native and custom
elements look related, not enable a control or change its behavior.

| Layer | Owns |
|---|---|
| Home Assistant | Entity state and supported actions; semantic background, text, accent and border tokens |
| Shared Harborline UI | Card and drawer layout, keyboard/focus behavior, touch targets, overflow, and a usable first paint |
| Optional Harborline theme | Palette, typography, visual radii, and other presentation tokens |
| Feature adapters | Calendar, hockey, appliance and other domain-specific data and capabilities |
| Example dashboard | Card placement, explicit navigation, and fictional entity bindings |

Use Home Assistant semantic tokens as card defaults. Read optional Harborline
tokens only for presentation. Keep drawer content inside the card's theme
scope, and keep the native dialog top layer. Do not check a theme name or
dashboard slug to decide if a card, drawer, focus target, or readiness guard
works. Do not change the rest of a dashboard from a card unless the dashboard
author explicitly opted in to a layout feature. Reuse the existing shell,
drawer, metric and progress patterns before adding a new one.

## Release gate

Run `npm run check` and the browser smoke test (`npm run test:browser`
after `npx playwright install chromium`). The smoke test uses fictional
data and verifies the shared drawer appearance and dismissal on both the
sample dashboard route and an arbitrary route.

Before shipping changes, also run the full disposable-HA browser suite
on every view at phone and desktop widths, with stock light/dark, a non-Harborline
theme, and Harborline light/dark. Check first paint, text contrast, keyboard and
touch interaction, drawer overflow, empty/unavailable states, scope to the
current view, and errors. The smoke test is not a substitute for that matrix.
### Shared base card

Use the shared native card shell for a full-size card. Choose a standard,
hero, or media surface and supply feature content; do not redefine card
chrome in an appliance, calendar, or weather renderer. A card that opens
details gets a single real button with a larger hit area: the arrow responds
to hovering anywhere on the card, keyboard focus stays visible, and inline
actions remain separately clickable. Compact pills, page headings, and
drawer contents are distinct patterns, not alternate full-size card shells.

Review each change twice: first for duplicated behavior and styling across
features, then in a separate functional and responsive regression pass.
A clean lint run or a screenshot of one card does not replace that comparison.
