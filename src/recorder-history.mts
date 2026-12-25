type HistoryOptions = {
  end?: number;
  minimalResponse?: "" | "1";
  noAttributes?: "" | "1";
  significantChangesOnly?: "0" | "1";
  includeStartTimeState?: "0";
  encodeStart?: boolean;
};

type HistoryRow = {
  entity_id?: string;
  state: string;
  last_changed?: string;
  last_updated?: string;
  attributes?: Record<string, unknown>;
};

/** Build the single REST endpoint path; callers own their wire flags and window. */
export function recorderHistoryPath(
  start: number,
  entities: readonly string[],
  options: HistoryOptions = {},
): string {
  const date = new Date(start).toISOString();
  const params = new URLSearchParams({ filter_entity_id: entities.join(",") });
  if (options.end !== undefined)
    params.set("end_time", new Date(options.end).toISOString());
  if (options.minimalResponse !== undefined)
    params.set("minimal_response", options.minimalResponse);
  if (options.noAttributes !== undefined)
    params.set("no_attributes", options.noAttributes);
  if (options.significantChangesOnly !== undefined)
    params.set("significant_changes_only", options.significantChangesOnly);
  if (options.includeStartTimeState !== undefined)
    params.set("include_start_time_state", options.includeStartTimeState);
  return `history/period/${options.encodeStart ? encodeURIComponent(date) : date}?${params}`;
}

function isHistoryRow(row: unknown): row is HistoryRow {
  if (!row || typeof row !== "object" || !("state" in row)) return false;
  return typeof row.state === "string";
}

/** Preserve group positions and Recorder order, including unavailable states. */
export function recorderHistoryGroups(response: unknown): HistoryRow[][] {
  return Array.isArray(response)
    ? Array.from(response, (group: unknown) =>
        Array.isArray(group) ? group.filter(isHistoryRow) : [],
      )
    : [];
}
