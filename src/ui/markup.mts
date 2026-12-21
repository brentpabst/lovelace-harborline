// For HTML text and quoted attribute values only. This does not validate URLs.
const HTML_ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (char) => HTML_ENTITIES[char]);
}

/** Decorative HA icon with an MDI name (without the mdi: prefix). */
export function decorativeMdi(name: string): string {
  return `<ha-icon icon="mdi:${escapeHtml(name)}" aria-hidden="true"></ha-icon>`;
}
