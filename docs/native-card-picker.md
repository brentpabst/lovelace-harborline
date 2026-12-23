# Native Home Assistant card picker

Harborline supplies a name and description for every public suite card, with 16 canonical types and no retired aliases. Cards with a safe, useful unconfigured state render that state in Home Assistant's native preview. The representative forecast uses the existing default forecast period; Weather Details starts with Wind, which can be changed in the editor. The preview never writes an entity binding. No component inspects Home Assistant's private DOM to infer the picker.

[Home Assistant's documented picker API](https://contributors.home-assistant.io/frontend/custom-ui/card-editor/#show-up-in-the-card-picker) shows either the native preview or the description, not both. It has no separate thumbnail image or preview-configuration field. The same stub used for the native preview seeds the real card. Harborline does not use fictional stub entities or feed the host mock states.

The automatic preview is off for cameras (no automatic feed), the alarm panel (requires an alarm binding), desktop climate (requires configured zones), appliance cycles (require type and status), the Weather alert banner (intentionally hidden with no alert). These entries show descriptive copy instead. The existing Security Cameras picker may suggest an available camera from the Home Assistant instance; its description-only picker does not start a feed. A real card preview is deliberately not simulated with a private editor hook or fake live values.

The test catalog exercises the actual picker on synthetic Home Assistant at mobile/desktop widths in stock and optional Harborline light and dark mode and checks every registry entry, including description fallbacks. Existing standalone artifact tests continue to exercise independent registrations and assets.
