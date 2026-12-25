import type { HomeAssistant } from "../types.js";
import { resolveLocale, catalogLanguage } from "../localization/locale.mjs";
import { editorCopy } from "../localization/editor-copy.mjs";

/** Small declarative helpers for HA's native Lovelace config form.
 * Feature modules own their field list and runtime validation; shared selectors do not
 * discover entities, mutate card configuration or register another card.
 */
type Selector = Record<string, unknown>;
export type EditorField = {
  name: string;
  selector: Selector;
  required?: boolean;
  default?: unknown;
};
export type EditorSection = {
  name: string;
  type: "expandable";
  title: string;
  schema: EditorNode[];
  flatten?: boolean;
  expanded?: boolean;
};
export type EditorNode = EditorField | EditorSection;

export const field = (
  name: string,
  selector: Selector,
  required = false,
): EditorField => ({
  name,
  selector,
  ...(required ? { required: true } : {}),
});
export const text = (name: string) => field(name, { text: {} });
export const flag = (name: string, defaultValue?: boolean): EditorField => ({
  ...field(name, { boolean: {} }),
  ...(defaultValue === undefined ? {} : { default: defaultValue }),
});
export const entity = (
  name: string,
  domains: string[] = [],
  required = false,
  multiple = false,
) =>
  field(
    name,
    {
      entity: {
        ...(domains.length
          ? { filter: domains.map((domain) => ({ domain })) }
          : {}),
        ...(multiple ? { multiple: true } : {}),
      },
    },
    required,
  );
export type DeviceSelectorEntityFilter = {
  domain?: string | readonly string[];
  device_class?: string | readonly string[];
  integration?: string;
  unit_of_measurement?: string | readonly string[];
  supported_features?: number;
};

export const device = (
  name: string,
  filters: readonly DeviceSelectorEntityFilter[] = [],
  required = false,
) =>
  field(name, { device: filters.length ? { entity: filters } : {} }, required);

export const choice = (
  name: string,
  options: { value: string; label: string }[],
  required = false,
) => field(name, { select: { mode: "list", options } }, required);
export const number = (name: string, min: number, max: number, step = 1) =>
  field(name, { number: { min, max, step, mode: "box" } });
export const section = (
  name: string,
  title: string,
  schema: EditorNode[],
  flatten = false,
): EditorSection => ({ name, title, schema, type: "expandable", flatten });
export function form(
  schema: EditorNode[],
  labels: Record<string, string> = {},
  helpers: Record<string, string> = {},
) {
  return {
    schema,
    computeLabel: ({ name }: { name: string }) =>
      labels[name] ??
      name.replace(/_/g, " ").replace(/^[a-z]/, (first) => first.toUpperCase()),
    computeHelper: ({ name }: { name: string }): string | undefined =>
      helpers[name],
  };
}

/** Native HA object selector with an editable, reorderable row for each binding. */
export function records(
  name: string,
  fields: Record<
    string,
    { selector: Selector; label?: string; required?: boolean }
  >,
  labelField: string,
  required = false,
) {
  return field(
    name,
    {
      object: {
        multiple: true,
        reorder: true,
        label_field: labelField,
        fields,
      },
    },
    required,
  );
}
export const asObjectField = (item: EditorField, label?: string) => ({
  selector: item.selector,
  ...(item.required ? { required: true } : {}),
  ...("default" in item ? { default: item.default } : {}),
  ...(label ? { label } : {}),
});

type ConfigObject = Record<string, unknown>;
type FormPath = readonly string[];
export type EditorAdapter = {
  path: FormPath;
  project(value: unknown): unknown;
  restore?(value: unknown): unknown;
};
type EditorDefinition = ReturnType<typeof form>;

/** Translate only schema presentation metadata. Config names, native selector
 * tokens/filters, option values, and user data never traverse this boundary. */
export function localizeEditorDefinition(
  definition: EditorDefinition,
  locale: string,
): EditorDefinition {
  if (catalogLanguage(locale) === "en") return definition;
  const localizedSelector = (selector: Selector): Selector => {
    const result = { ...selector };
    if (own(selector.select) && Array.isArray(selector.select.options)) {
      result.select = {
        ...selector.select,
        options: selector.select.options.map((option) =>
          own(option) && typeof option.label === "string"
            ? { ...option, label: editorCopy(locale, option.label) }
            : option,
        ),
      };
    }
    if (own(selector.object) && own(selector.object.fields)) {
      result.object = {
        ...selector.object,
        fields: Object.fromEntries(
          Object.entries(selector.object.fields).map(([name, item]) => {
            if (!own(item)) return [name, item];
            return [
              name,
              {
                ...item,
                ...(typeof item.label === "string"
                  ? { label: editorCopy(locale, item.label) }
                  : {}),
                ...(own(item.selector)
                  ? { selector: localizedSelector(item.selector) }
                  : {}),
              },
            ];
          }),
        ),
      };
    }
    return result;
  };
  const localizedNodes = (schema: EditorNode[]): EditorNode[] =>
    schema.map((node) =>
      "schema" in node
        ? {
            ...node,
            title: editorCopy(locale, node.title),
            schema: localizedNodes(node.schema),
          }
        : { ...node, selector: localizedSelector(node.selector) },
    );
  return {
    schema: localizedNodes(definition.schema),
    computeLabel: (node) => editorCopy(locale, definition.computeLabel(node)),
    computeHelper: (node) => {
      const copy = definition.computeHelper(node);
      return copy && editorCopy(locale, copy);
    },
  };
}

export type EditorCommit = (context: {
  original: ConfigObject;
  next: ConfigObject;
  hass?: HomeAssistant;
  projected?: ConfigObject;
  changed?: ConfigObject;
}) => ConfigObject;
export type EditorOptions = {
  /** Optional editor-only projection of legacy storage into logical fields. */
  project?: (config: ConfigObject) => ConfigObject;
  commit?: EditorCommit;
  describe?: (config: ConfigObject, hass?: HomeAssistant) => readonly string[];
};
export type EditorOptionsSource =
  | EditorCommit
  | EditorOptions
  | { forConfig: (config: ConfigObject) => EditorOptions };

const own = (value: unknown): value is ConfigObject =>
  !!value && typeof value === "object" && !Array.isArray(value);
const get = (root: ConfigObject, path: FormPath): unknown =>
  path.reduce<unknown>(
    (value, key) => (own(value) ? value[key] : undefined),
    root,
  );
const set = (root: ConfigObject, path: FormPath, value: unknown) => {
  let parent = root;
  for (const key of path.slice(0, -1)) {
    if (!own(parent[key])) parent[key] = {};
    parent = parent[key] as ConfigObject;
  }
  const key = path[path.length - 1];
  if (value === undefined) delete parent[key];
  else parent[key] = structuredClone(value);
};
function equals(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((item, i) => equals(item, b[i]));
  if (!own(a) || !own(b)) return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.hasOwn(b, key) && equals(a[key], b[key]))
  );
}
function paths(schema: EditorNode[], prefix: FormPath = []): FormPath[] {
  return schema.flatMap((node) =>
    "schema" in node
      ? paths(node.schema, node.flatten ? prefix : [...prefix, node.name])
      : [[...prefix, node.name]],
  );
}

/** Convert legacy shapes only for the editor. Never mutate the stored YAML. */
function editorDefaults(
  root: ConfigObject,
  schema: EditorNode[],
  prefix: FormPath = [],
) {
  for (const node of schema) {
    if ("schema" in node) {
      const next = node.flatten ? prefix : [...prefix, node.name];
      if (node.flatten || own(get(root, next)))
        editorDefaults(root, node.schema, next);
    } else if (
      "default" in node &&
      get(root, [...prefix, node.name]) === undefined
    ) {
      set(root, [...prefix, node.name], node.default);
    }
  }
}
export function projectEditorConfig(
  config: ConfigObject,
  adapters: EditorAdapter[],
) {
  const projected = structuredClone(config);
  for (const adapter of adapters) {
    const value = get(config, adapter.path);
    if (value !== undefined)
      set(projected, adapter.path, adapter.project(value));
  }
  return projected;
}

/** Apply only changed modeled fields. Preserve unknown data and untouched legacy shapes. */
export function commitEditorConfig(
  original: ConfigObject,
  previous: ConfigObject,
  changed: ConfigObject,
  schema: EditorNode[],
  adapters: EditorAdapter[],
) {
  const next = structuredClone(original);
  for (const path of paths(schema)) {
    const before = get(previous, path);
    const after = get(changed, path);
    if (equals(before, after)) continue;
    const adapter = adapters.find((entry) => equals(entry.path, path));
    set(next, path, adapter?.restore ? adapter.restore(after) : after);
  }
  return next;
}
export const entityRows = (path: FormPath): EditorAdapter => ({
  path,
  project: (value) =>
    Array.isArray(value)
      ? value.map((entry) =>
          typeof entry === "string" ? { entity: entry } : entry,
        )
      : value,
});

/** A single native HA form adapter for existing mixed/legacy config shapes.
 * Native selectors remain responsible for rendering all field controls.
 */
export function normalizedEditor(
  definition: EditorDefinition | ((config: ConfigObject) => EditorDefinition),
  adapters: EditorAdapter[] | ((config: ConfigObject) => EditorAdapter[]),
  options: EditorOptionsSource = {},
) {
  const tag = "harborline-normalized-editor";
  interface FormElement extends HTMLElement {
    hass?: HomeAssistant;
    data: ConfigObject;
    schema: EditorNode[];
    computeLabel: EditorDefinition["computeLabel"];
    computeHelper: EditorDefinition["computeHelper"];
  }
  class NativeEditor extends HTMLElement {
    private fieldForm = document.createElement("ha-form") as FormElement;
    private status = document.createElement("ul");
    private hassValue?: HomeAssistant;
    private optionsSource: EditorOptionsSource = {};
    private options: EditorOptions = {};
    private original: ConfigObject = {};
    private projected: ConfigObject = {};
    private definition?: EditorDefinition;
    private editorLocale = "en-US";
    private definitionSource?:
      EditorDefinition | ((config: ConfigObject) => EditorDefinition);
    private adapterSource:
      EditorAdapter[] | ((config: ConfigObject) => EditorAdapter[]) = [];
    private adapters: EditorAdapter[] = [];
    constructor() {
      super();
      this.status.setAttribute("aria-label", "Device assignments");
      this.status.setAttribute("aria-live", "polite");
      this.status.hidden = true;
      this.attachShadow({ mode: "open" }).append(this.fieldForm, this.status);
      this.fieldForm.addEventListener("value-changed", (event) => {
        event.stopPropagation();
        const data = (event as CustomEvent<{ value: ConfigObject }>).detail
          .value;
        if (!this.definition || !own(data)) return;
        let next = commitEditorConfig(
          this.original,
          this.projected,
          data,
          this.definition.schema,
          this.adapters,
        );
        if (
          this.options.commit &&
          (!equals(this.original, next) ||
            (this.options.project && !equals(this.projected, data)))
        )
          next = this.options.commit({
            original: this.original,
            next,
            hass: this.hassValue,
            projected: this.projected,
            changed: data,
          });
        if (equals(this.original, next)) return;
        this.setConfig(next);
        this.dispatchEvent(
          new CustomEvent("config-changed", {
            bubbles: true,
            composed: true,
            detail: { config: next },
          }),
        );
      });
    }
    configure(
      definition:
        EditorDefinition | ((config: ConfigObject) => EditorDefinition),
      adapters: EditorAdapter[] | ((config: ConfigObject) => EditorAdapter[]),
      options: EditorOptionsSource,
    ) {
      this.optionsSource = options;
      this.definitionSource = definition;
      this.adapterSource = adapters;
      this.setConfig(this.original);
    }
    setConfig(config: ConfigObject) {
      this.original = structuredClone(config);
      this.options =
        typeof this.optionsSource === "function"
          ? { commit: this.optionsSource }
          : "forConfig" in this.optionsSource
            ? this.optionsSource.forConfig(config)
            : this.optionsSource;
      const definition =
        typeof this.definitionSource === "function"
          ? this.definitionSource(config)
          : this.definitionSource;
      this.adapters =
        typeof this.adapterSource === "function"
          ? this.adapterSource(config)
          : this.adapterSource;
      if (definition && definition !== this.definition) {
        this.definition = definition;
        this.renderDefinition();
      }
      this.projected = projectEditorConfig(config, this.adapters);
      if (this.options.project)
        this.projected = this.options.project(this.projected);
      if (this.definition)
        editorDefaults(this.projected, this.definition.schema);
      this.fieldForm.data = this.projected;
      this.renderStatus();
    }
    set hass(value: HomeAssistant | undefined) {
      this.hassValue = value;
      this.fieldForm.hass = value;
      const locale = resolveLocale(value);
      if (locale !== this.editorLocale) {
        this.editorLocale = locale;
        this.renderDefinition();
      }
      this.renderStatus();
    }
    private renderDefinition() {
      if (!this.definition) return;
      const localized = localizeEditorDefinition(
        this.definition,
        this.editorLocale,
      );
      this.fieldForm.schema = localized.schema;
      this.fieldForm.computeLabel = localized.computeLabel;
      this.fieldForm.computeHelper = localized.computeHelper;
      this.status.setAttribute(
        "aria-label",
        editorCopy(this.editorLocale, "Device assignments"),
      );
    }
    private renderStatus() {
      const messages =
        this.options.describe?.(this.original, this.hassValue) ?? [];
      if (
        equals(
          messages,
          Array.from(this.status.children, (item) => item.textContent),
        )
      )
        return;
      this.status.replaceChildren(
        ...messages.map((line) => {
          const item = document.createElement("li");
          item.textContent = line;
          return item;
        }),
      );
      this.status.hidden = !messages.length;
    }
  }
  if (!customElements.get(tag)) customElements.define(tag, NativeEditor);
  const editor = document.createElement(tag) as NativeEditor;
  editor.configure(definition, adapters, options);
  return editor;
}

export const headingClockFields = (greeting = false) => [
  flag("greeting", greeting),
  text("eyebrow"),
  entity("sun_entity", ["sun"]),
  entity("quote_entity", ["sensor", "input_text"]),
  text("quote_attribute"),
  text("author_attribute"),
];
// Reuse the same read-only action choices wherever a native child is embedded.
const safeChildAction = (name: string) =>
  field(name, {
    ui_action: {
      actions: ["none", "more-info", "navigate"],
      default_action: "more-info",
    },
  });

export const timelineRangeHours = [6, 12, 24, 48];
export const timelineRoleDomains = Object.freeze({
  alarm: ["alarm_control_panel"],
  lock: ["lock"],
  garage: ["cover"],
  door: ["binary_sensor"],
  window: ["binary_sensor"],
  smart: ["event"],
  motion: ["event", "binary_sensor"],
  doorbell: ["event", "binary_sensor"],
  package: ["event"],
});
export const timelineRangeAdapter = (path: FormPath): EditorAdapter => ({
  path,
  project: (value) => String(value),
  restore: (value) => (value === undefined ? undefined : Number(value)),
});
export const timelineEditorFields = () => [
  records(
    "sources",
    {
      device: asObjectField(
        device("device", [
          { domain: "alarm_control_panel" },
          { domain: "lock" },
          { domain: "cover", device_class: "garage" },
          {
            domain: "binary_sensor",
            device_class: [
              "door",
              "opening",
              "garage_door",
              "window",
              "motion",
              "doorbell",
            ],
          },
          { domain: "event" },
        ]),
        "Source device",
      ),
      role: asObjectField(
        choice(
          "role",
          Object.keys(timelineRoleDomains).map((value) => ({
            value,
            label: value[0].toUpperCase() + value.slice(1),
          })),
        ),
        "Event role (when not uniquely identified)",
      ),
      entity: asObjectField(
        entity("entity", [
          ...new Set(Object.values(timelineRoleDomains).flat()),
        ]),
        "Entity override (optional)",
      ),
      label: asObjectField(text("label"), "Display label (optional)"),
      point: asObjectField(text("point"), "Related location (optional)"),
    },
    "label",
    true,
  ),
  number("page_size", 4, 30),
  choice(
    "range_hours",
    timelineRangeHours.map((hours) => ({
      value: String(hours),
      label: hours + " hours",
    })),
  ),
];

export const statusCardFields = () => [
  choice("type", [
    { value: "tile", label: "Native Tile" },
    { value: "custom:mushroom-entity-card", label: "Mushroom entity card" },
  ]),
  entity("entity"),
  text("name"),
  field("icon", { icon: {} }),
  safeChildAction("tap_action"),
  safeChildAction("icon_tap_action"),
  safeChildAction("hold_action"),
  safeChildAction("double_tap_action"),
];
export const actionCardFields = () => [
  choice("type", [
    { value: "button", label: "Native button" },
    {
      value: "custom:harborline-security-timeline",
      label: "Security activity",
    },
  ]),
  text("title"),
  text("name"),
  entity("entity"),
  field("icon", { icon: {} }),
  safeChildAction("tap_action"),
  safeChildAction("hold_action"),
  safeChildAction("double_tap_action"),
  ...timelineEditorFields().map((field) => ({ ...field, required: false })),
];

export const mapRows = (
  path: FormPath,
  key: string,
  value: string,
): EditorAdapter => ({
  path,
  project: (input) =>
    own(input)
      ? Object.entries(input).map(([k, v]) => ({ [key]: k, [value]: v }))
      : input,
  restore: (input) =>
    Array.isArray(input)
      ? Object.fromEntries(
          input
            .filter(
              (entry) =>
                own(entry) && typeof entry[key] === "string" && entry[key],
            )
            .map((entry) => [entry[key], entry[value]]),
        )
      : input,
});
export function teamColorFields() {
  return [
    flag("team_colors", true),
    records(
      "color_overrides",
      {
        abbreviation: asObjectField(
          { ...text("abbreviation"), required: true },
          "Team abbreviation",
        ),
        color: asObjectField(
          field("color", { text: { type: "color" } }, true),
          "Color",
        ),
      },
      "abbreviation",
    ),
  ];
}
