/** Offline migration only. Never reads or writes a live Home Assistant instance. */
import { readFileSync, writeFileSync } from "node:fs";
import { parse, stringify } from "yaml";
import { runningAsScript } from "./release-model.ts";
import { calendarChild } from "./calendar-child.ts";

type Config = Record<string, unknown>;
type Bindings = Record<
  string,
  {
    camera?: string;
    battery?: string;
    voltage?: string;
    data_available?: string;
  }
>;
const object = (input: unknown): Config =>
  input && typeof input === "object" && !Array.isArray(input)
    ? (input as Config)
    : {};
const simple: Record<string, string> = {
  "harborline-ui-home-desktop-climate": "harborline-climate",
  "harborline-ui-home-security": "harborline-security-summary",
  "harborline-ui-security-alarm-panel": "harborline-security-alarm",
  "harborline-ui-security-entry-points": "harborline-security-entry",
  "harborline-appliance-cycle-card": "harborline-appliances",
  "harborline-ui-station-forecast": "harborline-weather-forecast",
  "harborline-ui-station-rain": "harborline-weather-rain",
  "harborline-ui-station-history": "harborline-weather-history",
  "harborline-weather-trend": "harborline-weather-details",
  "harborline-ui-home-weather-alert-banner": "harborline-weather-alerts",
  "harborline-page-heading": "harborline-header",
};
const canonical = new Set([
  "harborline-card",
  "harborline-header",
  "harborline-climate",
  "harborline-security-summary",
  "harborline-security-alarm",
  "harborline-security-entry",
  "harborline-security-timeline",
  "harborline-security-cameras",
  "harborline-appliances",
  "harborline-weather",
  "harborline-weather-details",
  "harborline-weather-forecast",
  "harborline-weather-rain",
  "harborline-weather-history",
  "harborline-weather-alerts",
  "harborline-team-scoreboard",
]);
const publicType = (value: string) => "custom:" + value;
const outerKeys = [
  "grid_options",
  "visibility",
  "view_layout",
  "layout_options",
  "card_mod",
];
const take = (config: Config, keys: string[]) =>
  Object.fromEntries(
    keys
      .filter((key) => config[key] !== undefined)
      .map((key) => [key, config[key]]),
  );
const without = (config: Config, keys: string[]) =>
  Object.fromEntries(
    Object.entries(config).filter(([key]) => !keys.includes(key)),
  );

export function migrateCards(input: unknown, bindings: Bindings = {}): unknown {
  let count = 0;
  function visit(value: unknown, path: string): unknown {
    if (Array.isArray(value))
      return value.map((item, index) => visit(item, path + "[" + index + "]"));
    if (!value || typeof value !== "object") return value;
    const cfg = Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        visit(item, path + "." + key),
      ]),
    );
    if (
      typeof cfg.type !== "string" ||
      !cfg.type.startsWith("custom:harborline-")
    )
      return cfg;
    const oldType = cfg.type.slice(7);
    if (canonical.has(oldType)) return cfg;
    if (++count > 100000) throw Error("Migration limit exceeded");
    const change = (tag: string, rest: Config = cfg) => ({
      ...rest,
      type: publicType(tag),
    });
    const fail = (reason: string): never => {
      throw Error(path + " (" + oldType + "): " + reason);
    };
    if (simple[oldType]) return change(simple[oldType]);
    const outer = take(cfg, outerKeys);
    const payload = without(cfg, [...outerKeys, "type", "presentation"]);
    const mapped = (key: keyof Bindings[string]) => {
      const anchor = cfg.station_device ?? cfg.station_entity ?? cfg.device;
      if (typeof anchor !== "string") return undefined;
      return bindings[anchor]?.[key];
    };
    const heading = (kind: unknown): Config => {
      switch (kind) {
        case "home":
          return change("harborline-header", {
            ...outer,
            title: cfg.title ?? "Home",
            clock: {
              greeting: cfg.greeting !== false,
              ...take(cfg, [
                "eyebrow",
                "sun_entity",
                "quote_entity",
                "quote_attribute",
                "author_attribute",
              ]),
            },
            ...take(cfg, [
              "sections_style",
              "drawer",
              "slots",
              "fallbacks",
              "subtitle",
              "status_items",
            ]),
          });
        case "security":
          return change("harborline-header", {
            ...outer,
            title: cfg.title ?? "Security",
            ...take(cfg, [
              "sections_style",
              "drawer",
              "fallbacks",
              "subtitle",
              "status_items",
            ]),
            slots: {
              ...object(cfg.slots),
              ...(cfg.activity ? { actions: cfg.activity } : {}),
            },
          });
        case "weather": {
          const station = object(cfg.entities),
            binary = object(cfg.binary_entities);
          const available = binary.data_available ?? mapped("data_available");
          const battery = station.battery ?? mapped("battery");
          const voltage = station.voltage ?? mapped("voltage");
          if (
            (cfg.station_device || cfg.station_entity) &&
            (!available || !battery || (cfg.show_voltage === true && !voltage))
          )
            fail(
              "Provide verified station entity bindings for status, battery and optional voltage.",
            );
          const status_items = [
            ...(available
              ? [
                  {
                    entity: available,
                    presentation: "binary",
                    label: "Station",
                    on_label: "online",
                    off_label: "offline",
                  },
                ]
              : []),
            ...(battery
              ? [
                  {
                    entity: battery,
                    presentation: "value",
                    icon: "mdi:battery",
                  },
                ]
              : []),
            ...(cfg.show_voltage === true && voltage
              ? [{ entity: voltage, presentation: "value", icon: "mdi:flash" }]
              : []),
          ];
          return change("harborline-header", {
            ...outer,
            title: cfg.title ?? "Weather",
            subtitle:
              cfg.subtitle ??
              [cfg.eyebrow, cfg.location].filter(Boolean).join(" · "),
            sections_style: cfg.sections_style ?? "even-gutters",
            status_items: [
              ...(Array.isArray(cfg.status_items) ? cfg.status_items : []),
              ...status_items,
            ],
            ...take(cfg, ["drawer", "slots", "fallbacks"]),
          });
        }
        case "section":
          return cfg.subtitle
            ? change("harborline-header", {
                ...outer,
                title: cfg.title ?? "Section",
                subtitle: cfg.subtitle,
              })
            : { ...outer, type: "heading", heading: cfg.title ?? "Section" };
        case "appliances":
          return change("harborline-header", {
            ...payload,
            ...outer,
            title: cfg.title ?? "Appliances",
          });
        default:
          return fail("Unknown page presentation: " + String(kind));
      }
    };
    switch (oldType) {
      case "harborline-page":
        return heading(cfg.presentation);
      case "harborline-ui-live-heading":
        return heading("home");
      case "harborline-ui-security-navigation":
        return heading("security");
      case "harborline-ui-station-heading":
        return heading("weather");
      case "harborline-ui-home-section-title":
        return heading("section");
      case "harborline-ui-home-weather":
      case "harborline-ui-station-local":
      case "harborline-weather-feature": {
        if (
          oldType === "harborline-weather-feature" &&
          !["glimpse", "local"].includes(String(cfg.presentation))
        )
          return fail("Unknown weather presentation.");
        return change("harborline-weather", {
          ...payload,
          ...outer,
          ...((oldType === "harborline-ui-station-local" ||
            cfg.presentation === "local") &&
          cfg.show_details === undefined &&
          !cfg.details_path
            ? { show_details: false }
            : {}),
        });
      }
      case "harborline-ui-home-team-tracker":
      case "harborline-ui-home-team-scoreboard":
      case "harborline-hockey-feature": {
        const presentation =
          oldType === "harborline-ui-home-team-tracker"
            ? "pill"
            : (cfg.presentation ?? "card");
        if (!["pill", "card", "auto"].includes(String(presentation)))
          return fail("Unknown sports presentation.");
        return change("harborline-team-scoreboard", { ...cfg, presentation });
      }
      case "harborline-ui-home-assist":
        return change("harborline-card", {
          ...outer,
          variant: "pill",
          title: cfg.title ?? "Assist",
          details: "Open Home Assistant Assist",
          icon: "mdi:microphone",
          tap_action: {
            action: "assist",
            pipeline_id: cfg.pipeline_id ?? "preferred",
            start_listening: cfg.start_listening === true,
          },
        });
      case "harborline-ui-station-camera": {
        const entity = cfg.entity ?? mapped("camera");
        if (typeof entity !== "string" || !/^camera\.[a-z0-9_]+$/.test(entity))
          return fail(
            "Provide the verified native camera entity for this device.",
          );
        return change("harborline-card", {
          ...outer,
          title: cfg.title ?? "Sky camera",
          content_inset: "full-bleed",
          card: {
            type: "picture-entity",
            entity,
            camera_view: "live",
            show_name: false,
            show_state: false,
          },
        });
      }
      case "harborline-ui-home-calendar": {
        const safeId =
          "calendar-" +
          path
            .replace(/[^a-z0-9]+/gi, "-")
            .toLowerCase()
            .replace(/^-|-$/g, "");
        return change("harborline-card", {
          ...outer,
          variant: "accent",
          whole_card_action: cfg.whole_card_action === true,
          ...(cfg.show_heading === false
            ? {}
            : { title: cfg.title ?? "Coming up" }),
          details: cfg.label ?? "Family calendar",
          unavailable_text:
            "Calendar Card Pro is unavailable. Install it separately to show upcoming events.",
          card: calendarChild(cfg),
          drawer: {
            id: safeId,
            title: cfg.label ?? "Family calendar",
            trigger_label: "View calendar",
            unavailable_text:
              "Calendar Card Pro is unavailable. Install it separately to show the agenda.",
            card: calendarChild(cfg, true),
          },
          ...take(cfg, ["sections_style"]),
        });
      }
      default:
        return fail("Unknown retired Harborline tag; review before migration.");
    }
  }
  return visit(input, "$");
}
if (runningAsScript(import.meta.url)) {
  const [, , source, output, bindingFile] = process.argv;
  if (!source || !output || source === output)
    throw Error(
      "Usage: node scripts/migrate-cards.ts INPUT OUTPUT [VERIFIED-BINDINGS.json]. Output must be new.",
    );
  const input = parse(readFileSync(source, "utf8"));
  const migrated = migrateCards(
    input,
    bindingFile ? JSON.parse(readFileSync(bindingFile, "utf8")) : {},
  );
  writeFileSync(
    output,
    output.endsWith(".json")
      ? JSON.stringify(migrated, null, 2) + "\n"
      : stringify(migrated),
    { flag: "wx" },
  );
}
