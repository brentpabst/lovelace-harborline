# Visual editor localization

Harborline's native `ha-form` adapters select the displayed language from Home Assistant's `hass.locale.language`, with `hass.language` as fallback. English is the source and fallback language; the built-in Czech catalog covers currently supported schema labels, section titles, select choices, row labels, and instructional helpers for all 18 cards and their documented and conditional configurations. Home Assistant itself supplies native entity, device, and action selector labels and interaction behavior.

The English-source keys in `src/localization/editor-copy.mts` are presentation-only and accompanied by a typed Czech catalog. Localize only at the native form boundary, leaving stored values, field names, entity and device IDs, arbitrary nested YAML, entered labels, friendly names, selector filters, required markers, and defaults intact. Locale changes redraw the form schema, not saved configuration. Device-assignment diagnostics translate owned role labels and explanations separately from friendly names and explicit user labels.

Add translations when new editor labels or helpers are introduced. The editor-localization test enumerates all public card schemas against documentation examples, native editor fixtures, and explicit conditional variants; it rejects uncovered labels or options and checks underlying selector values/filters. It also exercises the native editor factory with a fake `ha-form` to verify language switching and config events. Hosted native Home Assistant UI verification is a separate release gate.

The visual editor catalog does not translate integration-provided strings, arbitrary user content, or runtime card display text; those have independent localization boundaries.

The globally registered Add Card picker names and descriptions remain English because registration occurs before a per-user Home Assistant language context is available; the editor and card instance use the supplied locale.
