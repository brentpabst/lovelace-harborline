import assert from "node:assert/strict";
import { makeDemo } from "../scripts/make-demo.ts";
import { resolveExample } from "../scripts/release-model.ts";
import { standaloneArtifacts } from "../scripts/package-card.ts";

export type Config = Record<string, unknown>;
function collect(input: unknown): Config[] {
  if (Array.isArray(input)) return input.flatMap(collect);
  if (!input || typeof input !== "object") return [];
  const value = input as Config;
  return [
    ...(typeof value.type === "string" &&
    value.type.startsWith("custom:harborline-")
      ? [value]
      : []),
    ...[
      "views",
      "sections",
      "cards",
      "card",
      "drawer",
      "slots",
      "status",
      "actions",
    ].flatMap((key) => collect(value[key])),
  ];
}

export function editorFormCases() {
  const source = collect(
    resolveExample(makeDemo(), "/local/harborline/assets"),
  );
  const cases = new Map<string, Config>();
  const add = (config: Config) => {
    const clean = { ...config };
    delete clean.visibility;
    delete clean.grid_options;
    const key = [
      clean.type,
      clean.presentation ?? clean.kind ?? clean.period ?? clean.variant ?? "",
      clean.responsive === true ? "responsive" : "",
      (clean.card as Config | undefined)?.type ?? "",
      clean.drawer ? "drawer" : "",
      clean.status_items ? "status_items" : "",
      clean.compact === true ? "compact" : "",
      clean.clock ? "clock" : "",
      clean.slots
        ? JSON.stringify(Object.keys(clean.slots as object).sort())
        : "",
    ].join(":");
    cases.set(key, clean);
  };
  source.forEach(add);
  add({
    type: "custom:harborline-card",
    variant: "standard",
    title: "Synthetic embedded card",
    card: { type: "markdown", content: "Synthetic nested text" },
  });
  const team = source.find(
    (config) => config.type === "custom:harborline-team-scoreboard",
  );
  assert(team, "The demo includes the scoreboard config");
  for (const presentation of ["pill", "card"]) add({ ...team, presentation });
  for (const variant of ["accent", "pill"])
    add({
      type: "custom:harborline-card",
      variant,
      title: "Synthetic " + variant,
      details: "Synthetic description",
      ...(variant === "pill"
        ? {
            icon: "mdi:microphone",
            pill_entity: "sensor.harborline_example_weather_pill",
            wide_card: { type: "markdown", content: "Original wide card" },
            tap_action: {
              action: "assist",
              pipeline_id: "preferred",
              start_listening: false,
            },
          }
        : {}),
    });
  add({
    type: "custom:harborline-header",
    title: "Demo station",
    status_items: [
      {
        entity: "sensor.harborline_example_station_battery",
        presentation: "value",
        label: "Battery",
      },
    ],
  });
  add({
    type: "custom:harborline-air-quality",
    aqi_standard: "us",
    aqi_entity: "sensor.harborline_example_outdoor_aqi",
    pm25_entity: "sensor.harborline_example_outdoor_pm25",
    pm10_entity: "sensor.harborline_example_outdoor_pm10",
    ozone_entity: "sensor.harborline_example_outdoor_ozone",
  });
  for (const { tag } of standaloneArtifacts) {
    assert(
      [...cases.values()].some((config) => config.type === "custom:" + tag),
      "Missing standalone editor fixture " + tag,
    );
  }

  return [...cases.entries()].map(([key, card], index) => ({
    index,
    key,
    card,
  }));
}
export type EditorFormCase = ReturnType<typeof editorFormCases>[number];
export type EditorFormBatch = { route: string; cases: EditorFormCase[] };

export function editorFormWorkers(value?: string): 1 | 2 {
  if (value === undefined || value === "1") return 1;
  assert.equal(value, "2", "Unknown editor worker count");
  return 2;
}

export function editorFormBatches(workers: 1 | 2) {
  assert(workers === 1 || workers === 2);
  const cases = editorFormCases();
  const batches: EditorFormBatch[] = Array.from(
    { length: workers },
    (_, worker) => ({
      route:
        workers === 1
          ? "harborline-editor-matrix"
          : "harborline-editor-matrix-" + worker,
      cases: cases.filter(({ index }) => index % workers === worker),
    }),
  );
  assert(
    batches.every((batch) => batch.cases.length),
    "Empty editor batch",
  );
  return batches;
}

export function expectedEditorFormProof(workers: 1 | 2) {
  return {
    workers,
    batches: editorFormBatches(workers).map(({ route, cases }) => ({
      route,
      completed: cases.map(({ index, key }) => ({ index, key })),
    })),
  };
}

export function verifyEditorFormProof(
  workers: 1 | 2,
  proof: unknown,
  files: string[],
) {
  assert.deepEqual(
    proof,
    expectedEditorFormProof(workers),
    "Incomplete or mismatched editor form proof",
  );
  assert.deepEqual(
    files.filter((name) => /^editor-[0-9]+\.png$/.test(name)).sort(),
    editorFormCases()
      .map(({ index }) => "editor-" + index + ".png")
      .sort(),
    "Incomplete or duplicated editor form screenshots",
  );
}
