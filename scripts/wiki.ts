/** Generate wiki-ready pages from the actual public card/editor registry. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { assertWikiRuntimeTree } from "./wiki-provenance.ts";
import {
  mkdir,
  readFile,
  writeFile,
  readdir,
  copyFile,
} from "node:fs/promises";
import { resolve, join } from "node:path";
import { parseArgs } from "node:util";
import { format } from "prettier";
import { parse, stringify } from "yaml";
import { standaloneArtifacts } from "./package-card.ts";
import { assertPngDimensions } from "./png-dimensions.ts";
import {
  wikiCards,
  wikiImageKey,
  deviceQuickExamples,
} from "./wiki-catalog.ts";

type ObjectValue = Record<string, unknown>;
type SelectorNode = {
  name: string;
  label?: string;
  required?: boolean;
  default?: unknown;
  selector?: ObjectValue;
  schema?: SelectorNode[];
  flatten?: boolean;
};
type Definition = {
  schema: SelectorNode[];
  computeLabel?: (field: { name: string }) => string;
  computeHelper?: (field: { name: string }) => string | undefined;
};
type Card = { getConfigForm?: (config?: ObjectValue) => Definition };
const elements = new Map<string, Card>();
const registry: { type: string; preview?: boolean; description?: string }[] =
  [];
Object.defineProperties(globalThis, {
  HTMLElement: { configurable: true, value: class {} },
  window: { configurable: true, value: { customCards: registry } },
  customCards: { configurable: true, value: registry },
  document: { configurable: true, value: { getElementById: () => true } },
  customElements: {
    configurable: true,
    value: {
      get: (tag: string) => elements.get(tag),
      define: (tag: string, ctor: Card) => elements.set(tag, ctor),
      whenDefined: (tag: string) => Promise.resolve(elements.get(tag)),
    },
  },
});
await import(new URL("../dist/harborline.js", import.meta.url).href);
const known = new Set(wikiCards.map((card) => card.tag));
const registered = [...elements.keys()].filter(
  (tag) => tag.startsWith("harborline-") && !tag.endsWith("-editor"),
);
assert.deepEqual(
  [...known].sort(),
  registered.sort(),
  "Update card docs for every added/removed public registration",
);
assert.deepEqual(
  [...new Set(registry.map((card) => card.type))].sort(),
  [...known].sort(),
  "Picker registration differs from the documented public catalog",
);
assert(
  standaloneArtifacts.every((artifact) => known.has(artifact.tag)),
  "Standalone registration lacks documentation",
);

const { values } = parseArgs({
  options: { check: { type: "boolean" }, stage: { type: "string" } },
});
const directory = resolve("docs/wiki");
const tableEscape = (value: string) =>
  value.replaceAll("|", "\\|").replaceAll("\n", " ");
const fallback = (x: unknown) =>
  x === undefined ? "Not set" : JSON.stringify(x);
const fileName = (tag: string) => tag.replace(/^harborline-/, "") + ".md";
const distinctExamples = <T extends { config: ObjectValue }>(
  examples: readonly T[],
): T[] => {
  const seen = new Set<string>();
  return examples.filter((example) => {
    const key = JSON.stringify(example.config);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};
const yamlExamples = (card: (typeof wikiCards)[number]) =>
  distinctExamples([
    ...(deviceQuickExamples[card.tag] ?? []),
    ...card.examples,
  ]);
const nameFor = (tag: string) =>
  wikiCards.find((card) => card.tag === tag)?.name ?? tag;

const descriptions: Record<string, string> = {
  title: "Display title for the card or heading.",
  subtitle: "Optional secondary heading text.",
  details: "Optional explanatory text shown below the card title.",
  details_entity:
    "Optional entity whose native Home Assistant more-info dialog opens from the card header.",
  "tap_action.action":
    "Header or surface action: none, entity more-info, or same-origin navigation.",
  "tap_action.entity":
    "Entity opened by the more-info action; overrides the details entity when present.",
  "tap_action.navigation_path":
    "Same-origin dashboard route or fragment for navigation.",
  "water_conditions.temperature_entity":
    "Water temperature sensor and its actual unit of measurement.",
  "water_conditions.circulating_entity":
    "Optional on/off sensor for confirmed water circulation.",
  "water_conditions.heating_entity":
    "Optional heater on/off or climate hvac_action source.",
  "water_conditions.status_entity": "Optional human-readable status source.",
  "water_conditions.estimate_entity":
    "Optional human-readable heating estimate source.",
  content_inset:
    "Padded child area or full bleed with preserved header padding.",
  show_chevron:
    "Show the corner action; when false the title retains the configured action.",
  unavailable_text: "Message shown when the optional child cannot load.",
  label: "Display text or source label.",
  name: "Display name override.",
  entity:
    "Primary entity whose state or attributes provide this feature’s data.",
  station_entity:
    "Legacy reference sensor for station entity resolution; use explicit readings when names differ.",
  station_device:
    "Home Assistant station device registry identifier; discover compatible readings from it.",
  station_status_device:
    "Optional separate station status device; use when the integration exposes status on a different device.",
  device:
    "Home Assistant device registry identifier; compatible entity roles resolve from the selected device.",
  alarm_device: "Device containing the intended alarm panel.",
  read_only:
    "Suppress remote device actions; checks and confirmations still apply if enabled.",
  compact: "Use the compact presentation instead of the standard card.",
  entity_id: "Entity ID in Home Assistant.",
  days_to_show: "Number of days to query from configured calendars.",
  preview_days:
    "Optional shorter lookahead window for the three-event compact calendar.",
  show_heading: "Show the visible card heading.",
  show_time: "Show event time.",
  show_location: "Show the event’s location when supplied.",
  whole_card_action: "Allow clicking the card surface to open details.",
  sections_style:
    "Adjust native Sections gutters without requiring another card.",
  greeting: "Enable the clock/greeting presentation.",
  eyebrow: "Small heading label.",
  sun_entity: "HA sun entity for daylight/sunrise/sunset context.",
  quote_entity: "Optional sensor or input text containing a quote.",
  quote_attribute: "Read quote from this attribute instead of the state.",
  author_attribute: "Optional author attribute.",
  pipeline_id:
    "Assist pipeline to open; preferred uses HA’s preferred pipeline.",
  start_listening: "Request immediate native Assist listening when opened.",
  start_row: "Request a new row for the compact pill in native Sections.",
  team_colors: "Use colors supplied by compatible team data when available.",
  color_overrides:
    "Explicit team abbreviation-to-color map (edited as rows in the visual editor).",
  abbreviation: "The historic configuration map key (team abbreviation).",
  color: "Optional display color.",
  sources: "Ordered Recorder source definitions.",
  role: "Event classification; the selected role must match the entity domain.",
  point: "Optional related place or device grouping.",
  range_hours: "Recorder time window in hours.",
  page_size: "Recorded events loaded per page.",
  groups: "Locks, doors and windows grouped by role.",
  locks: "Ordered lock rows; use the lock domain.",
  doors: "Ordered door-contact or cover rows.",
  windows: "Ordered window contacts.",
  alarm: "Configured HA alarm-control-panel entity.",
  obstruction:
    "Explicit obstruction sensor for a cover; closing fails closed if state is missing or obstructed.",
  lock: "Optional lock paired with the given entry.",
  health: "Optional binary sensor health states associated with the entry.",
  default_filter: "Initial entry-point list filter.",
  cameras: "Ordered camera configurations; string IDs remain compatible.",
  motion: "Motion sensor(s) to associate with the camera.",
  detections: "Detection event/entity rows for automatic camera selection.",
  priority: "Ring takes precedence over typical detections.",
  labels: "Optional human-readable event-type labels.",
  event: "The event type reported by the configured entity.",
  auto_select:
    "Automatically choose the camera based on configured detections.",
  event_hold_seconds:
    "Retain an automatically selected camera for this many seconds.",
  forecast_entity: "Optional separate HA weather forecast source.",
  nws: "Weather warning feed sensor; select a provider compatible with the alert metadata.",
  summary_entity: "Optional text sensor providing an outlook summary.",
  hide_forecast: "Suppress forecast content.",
  ambient_motion: "Enable ambient condition animation.",
  show_alert_badges: "Show alert indicators when available.",
  details_path:
    "Optional dashboard/navigation destination for the compact card.",
  location: "User-supplied station location label.",
  show_voltage: "Also show station voltage when measured.",
  period: "Select hourly or daily forecast presentation.",
  presentation: "Choose which shared card presentation applies.",
  kind: "Select the appliance category before binding cycle information.",
  phase_entity: "Sensor for reported cycle stage.",
  program_entity: "Sensor or select entity for the cycle/program name.",
  completed_entity: "Sensor indicating completion.",
  start_entity: "Sensor or input_datetime indicating cycle start.",
  remaining_entity: "Sensor containing remaining cycle duration.",
  end_entity: "Sensor or input_datetime giving the expected end.",
  elapsed_entity: "Sensor for elapsed cycle duration.",
  water_entity: "Sensor reporting water usage.",
  energy_entity: "Sensor reporting energy usage.",
  time_zone: "Optional IANA timezone override for interpreting time data.",
  course: "Explicit remote cycle selector.",
  start: "Explicit start/resume button; never auto-inferred.",
  pause: "Explicit pause button; never auto-inferred.",
  rinse_aid: "Dishwasher rinse aid level sensor.",
  powerdisk: "Dishwasher detergent PowerDisk sensor.",
  zones: "Thermostat zone rows.",
  show_details: "Show additional game details.",
  icon: "Optional Material Design icon ID.",
  temperature: "Temperature reading.",
  feels_like: "Feels-like temperature.",
  apparent_temperature: "Perceived/apparent temperature.",
  wind: "Wind speed.",
  wind_speed: "Wind speed.",
  wind_gust: "Wind gust speed.",
  wind_lull: "Wind lull speed.",
  wind_direction: "Wind direction in degrees.",
  wind_cardinal: "Cardinal wind direction.",
  humidity: "Relative humidity.",
  dew_point: "Dew point temperature.",
  sea_level_pressure: "Sea-level pressure.",
  pressure_trend: "Pressure trend reading.",
  rain_today: "Precipitation total today.",
  rain: "Current precipitation rate.",
  rain_intensity: "Reported precipitation intensity.",
  precipitation_rate: "Current precipitation rate.",
  precipitation_today: "Precipitation total today.",
  precipitation_yesterday: "Precipitation total yesterday.",
  lightning_time: "Most recent local lightning timestamp.",
  lightning_distance: "Distance of most recent local lightning.",
  time_of_last_lightning_strike: "Most recent lightning timestamp.",
  distance_last_lightning_strike: "Distance of most recent lightning.",
  lightning_strikes_last_hour:
    "Number of detected lightning strikes in the last hour.",
  lightning_strikes_last_3_hours:
    "Number of detected lightning strikes in the last three hours.",
  uv_index: "UV index.",
  illuminance: "Visible light measurement.",
  solar_radiation: "Solar radiation reading.",
  cloud_base: "Cloud-base altitude.",
  visibility: "Visibility distance reading.",
  battery: "Battery level or percentage.",
  voltage: "Reported station voltage.",
  data_available: "Binary availability indication from the station.",
  is_raining: "Binary station rain indication.",
  is_freezing: "Binary station freezing indication.",
  is_lightning: "Binary local lightning detection.",
  lightning: "Binary lightning indication.",
  tap_action:
    "HA action for ordinary tap; only supported safe actions are exposed by the visual editor.",
  icon_tap_action: "HA action for the child icon.",
  hold_action: "HA action for holding the control.",
  double_tap_action: "HA action for double tap.",
};
const runtimeDefaults: Record<string, string> = {
  "harborline-security-timeline.range_hours": "24",
  "harborline-security-timeline.page_size": "12",
  "harborline-security-cameras.event_hold_seconds": "40",
  "harborline-weather-forecast.period": "daily",
};
function kind(node: SelectorNode, path: string): string {
  if (path.endsWith("color_overrides")) return "map (team: color)";
  if (path.endsWith("range_hours")) return "number (6, 12, 24, 48)";
  if (/entities\[\]\.(show_time|show_location)$/.test(path))
    return "boolean or omitted (inherit)";
  const [key, value] = Object.entries(node.selector ?? {})[0] ?? [
    "unknown",
    {},
  ];
  const cfg = value as ObjectValue;
  switch (key) {
    case "entity": {
      const domains =
        (cfg.filter as { domain?: string | string[] }[] | undefined)?.flatMap(
          (f) => f.domain ?? [],
        ) ?? [];
      return (
        (cfg.multiple ? "list of entity IDs" : "entity ID") +
        (domains.length
          ? " (" + domains.map((d) => "`" + d + "`").join(", ") + ")"
          : "")
      );
    }
    case "device":
      return "device ID" + (cfg.multiple ? " list" : "");
    case "boolean":
      return "boolean";
    case "number":
      return (
        "number" +
        (cfg.min !== undefined
          ? " (" + String(cfg.min) + "–" + String(cfg.max) + ")"
          : "")
      );
    case "select":
      return (cfg.options as { value: string } | undefined)
        ? "choice: " +
            (cfg.options as { value: string }[])
              .map((o) => "`" + (typeof o === "string" ? o : o.value) + "`")
              .join(", ")
        : "choice";
    case "object":
      return cfg.multiple ? "list of objects" : "object";
    case "ui_action":
      return (
        "HA action object (" +
        (cfg.actions as string[] | undefined)?.join(", ") +
        ")"
      );
    case "navigation":
      return "navigation path";
    case "icon":
      return "icon ID";
    case "timezone":
      return "timezone string";
    case "assist_pipeline":
      return "pipeline ID";
    case "text":
      return cfg.type === "color" ? "color string" : "string";
    default:
      return key;
  }
}
type Row = { path: string; node: SelectorNode; description: string };
function flatten(
  schema: SelectorNode[],
  prefix: string,
  definition: Definition,
): Row[] {
  return schema.flatMap((node) => {
    const path = prefix + node.name;
    if (node.schema)
      return flatten(
        node.schema,
        node.flatten ? prefix : path + ".",
        definition,
      );
    const label =
      node.label ??
      definition.computeLabel?.(node) ??
      node.name.replaceAll("_", " ");
    const helper = definition.computeHelper?.(node);
    let description =
      descriptions[path] ?? descriptions[node.name] ?? label + ".";
    if (path.endsWith("entities") && node.name === "entities")
      description = "Calendar source rows (or legacy string entity IDs).";
    if (path.includes("entities.") || path.includes("binary_entities."))
      description = "Explicit reading override: " + description;
    if (helper && !description.includes(helper)) description += " " + helper;
    const fields = (node.selector?.object as ObjectValue | undefined)
      ?.fields as Record<string, Omit<SelectorNode, "name">> | undefined;
    return [
      { path, node, description },
      ...(fields
        ? flatten(
            Object.entries(fields).map(([name, field]) => ({ name, ...field })),
            path + "[].",
            definition,
          )
        : []),
    ];
  });
}
function table(tag: string, definition: Definition) {
  const rows = flatten(definition.schema, "", definition);
  assert(rows.length, tag + " has no documented options");
  return [
    "| YAML key | Type / accepted values | Editor default or requirement | What it does |",
    "| --- | --- | --- | --- |",
    ...rows
      .map(({ path, node, description }) =>
        [
          "`" + path + "`",
          kind(node, path),
          node.required
            ? "Required in editor"
            : (runtimeDefaults[tag + "." + path] ?? fallback(node.default)),
          tag === "harborline-weather" && path === "show_details"
            ? "Show the Weather details or navigation action; disable on a dedicated view."
            : tag === "harborline-tv" && path === "show_details"
              ? "Opens a drawer with supported source and sound mode controls when available."
              : description,
        ]
          .map(tableEscape)
          .join(" | "),
      )
      .map((row) => "| " + row + " |"),
  ].join("\n");
}
const wikiLink = (tag: string) =>
  "[" + nameFor(tag) + "](" + fileName(tag) + ")";
const pages = new Map<string, string>();
for (const card of wikiCards) {
  const configType = "custom:" + card.tag;
  const images = card.examples
    .map((example) => {
      const key = wikiImageKey(card.tag, example.label);
      return (
        "### " +
        example.label +
        "\n\n![Synthetic " +
        example.label +
        " light](images/" +
        key +
        "-light.png)\n\n![Synthetic " +
        example.label +
        " dark](images/" +
        key +
        "-dark.png)"
      );
    })
    .join("\n\n");
  const ctor = elements.get(card.tag);
  const schema = ctor?.getConfigForm?.();
  const forms = new Map<string, { labels: string[]; definition: Definition }>();
  if (schema)
    for (const [label, definition] of [
      ["Default or legacy", schema] as const,
      ...distinctExamples(card.examples).map(
        (example) =>
          [example.label, ctor?.getConfigForm?.(example.config)] as const,
      ),
    ]) {
      if (!definition) continue;
      const key = JSON.stringify(definition.schema);
      const same = forms.get(key);
      if (same) same.labels.push(label);
      else forms.set(key, { labels: [label], definition });
    }
  const compatibility = card.alias
    ? Object.entries(card.alias)
        .map(
          ([name, tag]) =>
            "- `" +
            name +
            "`: " +
            wikiLink(tag) +
            " (all options from that card).",
        )
        .join("\n")
    : "";
  const standalone = standaloneArtifacts.find((item) => item.tag === card.tag);
  const options = schema
    ? forms.size === 1
      ? table(card.tag, schema)
      : [...forms.values()]
          .map(
            ({ labels, definition }) =>
              "### " +
              labels.join(" / ") +
              "\n\n" +
              table(card.tag, definition),
          )
          .join("\n\n")
    : "| YAML key | Type | Required | What it does |\n| --- | --- | --- | --- |\n| `presentation` | " +
      Object.keys(card.alias ?? {})
        .map((x) => "`" + x + "`")
        .join(", ") +
      " | Yes | Select the inner presentation. |\n\n" +
      compatibility;
  if (!schema)
    assert(
      card.alias,
      card.tag + " lacks an editor schema or compatibility map",
    );
  pages.set(
    fileName(card.tag),
    [
      "<!-- Generated by scripts/wiki.ts; edit the catalog or editor schema, not this page. -->",
      "# " + card.name,
      card.description,
      "**Card type:** `" + configType + "`.",
      "**Availability:** " +
        (standalone
          ? "Marketplace suite or separately packaged manual archive. See [Standalone resources](https://github.com/brentpabst/lovelace-harborline/blob/main/docs/standalone-cards.md)."
          : "Marketplace suite. No separate standalone archive."),
      "**Add card dialog:** " +
        (registry.find((entry) => entry.type === card.tag)?.preview
          ? "Native preview of the safe unconfigured card; choose your own entities in the editor."
          : "Descriptive entry; automatic preview is disabled because setup or live data is required."),
      "## Setup and behavior",
      card.notes.map((note) => "- " + note).join("\n"),
      "## Visual examples",
      "Actual Harborline component renders in a disposable fictional Home Assistant using the committed public Harborline Theme YAML, its locally bundled Libre Baskerville and Lato font faces, and real native HA icon/card elements. Each screenshot waits for styles, fonts and visible native icons. These illustrations are not live device data or a guarantee of your camera feed or capabilities; another HA theme may look different.",
      images,
      "## Examples",
      "Replace each fictional `harborline_example_*` device or entity identifier with real choices in Home Assistant. Start with the device-first quick setup where applicable; the illustrated configurations include optional explicit mappings as advanced examples. If a configuration includes an optional list or slot, remove it when not needed." +
        (card.tag === "harborline-appliance-cycle-card"
          ? " Active, idle and delayed illustrations use the same configuration with different fictional HA states; no additional card is needed."
          : ""),
      ...yamlExamples(card).map(
        (example) =>
          "### " +
          example.label +
          "\n\n```yaml\n" +
          stringify(
            { type: configType, ...example.config },
            { lineWidth: 0 },
          ).trimEnd() +
          "\n```",
      ),
      "## Configuration",
      "All fields below are derived from the native editor schema. Dot paths indicate nesting; `[]` denotes each list row. 'Not set' means no explicit editor default is injected; runtime fallbacks are described in Setup. Conditional fields may apply only to a selected presentation. Existing advanced YAML not represented in a form is retained on unrelated editor changes.",
      options,
      "[All cards and installation](Home.md)",
    ].join("\n\n") + "\n",
  );
}
const groups = [...new Set(wikiCards.map((card) => card.group))];
pages.set(
  "Home.md",
  [
    "<!-- Generated by scripts/wiki.ts; edit the catalog, not this page. -->",
    "# Harborline card guide",
    "Harborline is a collection of reusable Lovelace dashboard controls. Install the suite from Home Assistant Marketplace, or extract an independently packaged card for manual use. The optional [Harborline Theme](https://github.com/brentpabst/lovelace-harborline-theme) is separate; the cards work with the active Home Assistant theme.",
    "## Getting started",
    "1. Read [Install and roll back](https://github.com/brentpabst/lovelace-harborline/blob/main/docs/install.md). Install Dashboard (not Theme) through native Marketplace, reload your browser, and start on a test dashboard. The ZIP is a multi-file Marketplace package, not a single-file legacy HACS resource. Keep the entire versioned dependency directory with its entry: replacing individual files can cause a mixed-version load.",
    "2. In your dashboard’s edit mode choose **Add card**, search for Harborline, and use the visual editor to bind your own devices/entities. Pick a presentation or appliance kind first where relevant, then select the device; compatible registry readings are derived without saving guessed IDs. Use explicit overrides for ambiguous roles or legacy configurations. [Device-first setup](https://github.com/brentpabst/lovelace-harborline/blob/main/docs/device-assignment.md). Home Assistant shows the native unconfigured preview where safe, or a descriptive entry otherwise. It does not show both. No fictional entity is inserted into your real dashboard. [Card picker behavior](https://github.com/brentpabst/lovelace-harborline/blob/main/docs/native-card-picker.md).",
    "3. Choose native Sections for layout. Configure width, rows, and visibility in HA’s layout editor; those are not Harborline-specific fields. Test the same card at the sizes and theme modes you use. Use one card configuration per dashboard placement across desktop and mobile. Let native Sections and the card’s responsive content adapt at smaller widths; do not duplicate entity mappings for each breakpoint. See the [responsive card guide](https://github.com/brentpabst/lovelace-harborline/blob/main/docs/responsive-cards.md).",
    "4. Where a card needs a data source, configure the integration separately and select its actual entities. Unavailable data stays unavailable. Keep equipment actions read-only until you have explicitly verified bindings, capability and confirmations. The screenshots and examples contain invented fixture data.",
    "This guide follows the per-card reference format of [Mushroom](https://github.com/piitaya/lovelace-mushroom), with appearance, setup, YAML examples and option tables. It uses Home Assistant’s [native custom card editor](https://contributors.home-assistant.io/frontend/custom-ui/card-editor/) and [Sections](https://www.home-assistant.io/dashboards/sections/); optional external cards are not required.",
    "## Card inventory",
    ...groups.map(
      (group) =>
        "### " +
        group +
        "\n\n" +
        wikiCards
          .filter((card) => card.group === group)
          .map((card) => "- " + wikiLink(card.tag) + " — " + card.description)
          .join("\n"),
    ),
    "## More help",
    "- [Home Assistant dashboard actions](https://www.home-assistant.io/dashboards/actions/)\n- [Standalone card manual resources and dependency map](https://github.com/brentpabst/lovelace-harborline/blob/main/docs/standalone-cards.md)\n- [Optional integrations and dependency fallbacks](https://github.com/brentpabst/lovelace-harborline/blob/main/docs/install.md#optional-dashboard-add-ons)\n- [Contributor and test guidance](https://github.com/brentpabst/lovelace-harborline/blob/main/AGENTS.md)",
    "## Documentation version",
    "This reference reflects the source revision that produced it; consult the matching release tag for the version installed in your dashboard. [Illustration provenance](https://github.com/brentpabst/lovelace-harborline/blob/main/docs/wiki/illustration-manifest.json) records the exact Theme revision and loaded fonts. It does not document unmerged features or imply that a future release has been published.",
  ].join("\n\n") + "\n",
);
pages.set(
  "_Sidebar.md",
  [
    "[Home](Home.md)",
    ...groups.map(
      (group) =>
        "**" +
        group +
        "**\n\n" +
        wikiCards
          .filter((card) => card.group === group)
          .map((card) => "- " + wikiLink(card.tag))
          .join("\n"),
    ),
  ].join("\n\n") + "\n",
);
if (!values.check) await mkdir(directory, { recursive: true });
for (const card of wikiCards) {
  const page = pages.get(fileName(card.tag))!;
  const configs = [...page.matchAll(/```yaml\n([\s\S]*?)\n```/g)].map((match) =>
    parse(match[1]),
  );
  assert.deepEqual(
    configs,
    yamlExamples(card).map((example) => ({
      type: "custom:" + card.tag,
      ...example.config,
    })),
    card.tag + " example YAML must round-trip",
  );
}
for (const [name, source] of pages) {
  const path = join(directory, name);
  const content = await format(source, { filepath: path });
  if (values.check)
    assert.equal(
      await readFile(path, "utf8"),
      content,
      name + " wiki documentation is stale; run npm run docs:wiki",
    );
  else await writeFile(path, content);
}
const assets = new Set(
  wikiCards.flatMap((card) =>
    card.examples.flatMap((example) =>
      ["light", "dark"].map(
        (palette) =>
          wikiImageKey(card.tag, example.label) + "-" + palette + ".png",
      ),
    ),
  ),
);
if (values.check || values.stage) {
  const manifest = JSON.parse(
    await readFile(join(directory, "illustration-manifest.json"), "utf8"),
  ) as {
    themeRevision: string;
    cardsRevision: string;
    runtimeTree: string;
    captureEnvironment: string;
    fontAssets: Record<string, string>;
    captures: Array<{
      file: string;
      width: number;
      height: number;
      hash: string;
      loadedFonts: Array<Array<{ status: string }>>;
    }>;
  };
  assert.match(manifest.themeRevision, /^[a-f0-9]{40,64}$/);
  assert.match(manifest.cardsRevision, /^[a-f0-9]{40,64}$/);
  assert.match(manifest.runtimeTree, /^[a-f0-9]{40,64}$/);
  assertWikiRuntimeTree(manifest.runtimeTree);
  assert.equal(
    manifest.captureEnvironment,
    "disposable-home-assistant",
    "Published illustrations must use actual native HA elements",
  );
  assert.equal(
    Object.keys(manifest.fontAssets).length,
    6,
    "Exact offline font assets required",
  );
  assert.deepEqual(
    manifest.captures.map((capture) => capture.file).sort(),
    [...assets].sort(),
    "Illustration provenance must cover every screenshot",
  );
  for (const name of assets) {
    const png = await readFile(join(directory, "images", name));
    const capture = manifest.captures.find(
      (snapshot) => snapshot.file === name,
    )!;
    assert.equal(
      createHash("sha256").update(png).digest("hex"),
      capture.hash,
      name + " screenshot does not match its verified capture",
    );
    assert(
      capture.loadedFonts.length === 5 &&
        capture.loadedFonts.every((faces) =>
          faces.some((face) => face.status === "loaded"),
        ),
      name + " did not prove all five font roles",
    );
    assert(png.length > 100, name + " screenshot missing or invalid");
    assertPngDimensions(png, capture, name);
  }
  assert.deepEqual(
    (await readdir(join(directory, "images"))).filter(
      (name) => name.endsWith(".png") && !assets.has(name),
    ),
    [],
    "Remove orphaned screenshot assets",
  );
  const others = (await readdir(directory)).filter(
    (name) => name.endsWith(".md") && !pages.has(name),
  );
  assert.deepEqual(others, [], "Remove orphaned generated card pages");
}
if (values.stage) {
  const out = resolve(values.stage);
  assert.notEqual(out, directory, "Stage into a separate wiki checkout");
  await mkdir(join(out, "images"), { recursive: true });
  for (const name of pages.keys()) {
    const source = await readFile(join(directory, name), "utf8");
    // GitHub wiki page links address the page name, not the Markdown filename.
    await writeFile(
      join(out, name),
      source.replace(/\]\(([A-Za-z0-9_-]+)\.md\)/g, "]($1)"),
    );
  }
  for (const name of assets)
    await copyFile(join(directory, "images", name), join(out, "images", name));
  await copyFile(
    join(directory, "illustration-manifest.json"),
    join(out, "illustration-manifest.json"),
  );
}
console.log(
  "Wiki reference:",
  wikiCards.length,
  "cards;",
  pages.size,
  "pages;",
  assets.size,
  "illustrations" + (values.check ? " verified" : " expected"),
);
