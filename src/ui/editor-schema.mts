/** Small declarative helpers for HA's native Lovelace config form.
 * Feature modules own their field list and runtime validation; shared selectors do not
 * discover entities, mutate card configuration or register another card.
 */
type Selector = Record<string, unknown>;
export type EditorField = {
  name: string;
  selector: Selector;
  required?: boolean;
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
export const flag = (name: string) => field(name, { boolean: {} });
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
    computeHelper: ({ name }: { name: string }) => helpers[name],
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
  ...(label ? { label } : {}),
});
