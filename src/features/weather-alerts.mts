import {
  device,
  entity,
  form,
  normalizedEditor,
  section,
} from "../ui/editor-schema.mjs";
import { escapeHtml as html } from "../ui/markup.mjs";
import { stationEditorOptions } from "./weather-device-roles.mjs";
import type {
  createCurrentWeather,
  WeatherConfig,
} from "./current-weather.mjs";
const icon = () =>
  '<svg width="18" height="18" aria-hidden="true" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>';
const homeAsset = (path) =>
  path.startsWith("data:") ? path : new URL(path, import.meta.url).href;

export function registerWeatherAlert(
  WeatherBase: ReturnType<typeof createCurrentWeather>,
) {
  /* Mobile alert surface: reuses the current weather card's NWS ordering and station observation rules. */
  class HarborlineWeatherAlerts extends WeatherBase {
    static stylesheet = "__HARBORLINE_CSS__weather-alerts-01.css__";
    static extraStylesheets = ["styles/cards/current-weather-day-night.css"];
    static cardSurface = false;
    static rows = 1;
    declare gridItem: Element;
    static getDeviceEditorOptions() {
      return stationEditorOptions(
        ["time_of_last_lightning_strike", "distance_last_lightning_strike"],
        ["data_available", "is_lightning"],
        true,
      );
    }
    static getConfigElement() {
      return normalizedEditor(
        this.getConfigForm(),
        [],
        this.getDeviceEditorOptions(),
      );
    }
    static getStubConfig() {
      return {};
    }
    static getConfigForm() {
      return form(
        [
          entity("nws", ["sensor"]),
          device("station_device", [
            {
              domain: "sensor",
              device_class: ["temperature", "timestamp", "distance"],
            },
          ]),
          section(
            "advanced_sources",
            "Advanced lightning sources",
            [
              device("station_status_device", [{ domain: "binary_sensor" }]),
              entity("station_entity", ["sensor"]),
              section("entities", "Station reading overrides", [
                entity("time_of_last_lightning_strike", ["sensor"]),
                entity("distance_last_lightning_strike", ["sensor"]),
              ]),
              section("binary_entities", "Station status overrides", [
                entity("data_available", ["binary_sensor"]),
                entity("is_lightning", ["binary_sensor"]),
              ]),
            ],
            true,
          ),
        ],
        {
          station_device: "Weather station device",
          station_status_device: "Separate station status device (optional)",
          station_entity: "Legacy station anchor (optional)",
          nws: "Weather alert sensor",
          is_lightning: "Local lightning sensor override",
        },
        {
          nws: "Choose a sensor that provides NWS-style alerts, or select a station for local lightning alerts. No current warnings is normal.",
          station_device:
            "Optional local lightning readings; ambiguous roles can be overridden below.",
        },
      );
    }
    setConfig(cfg: WeatherConfig) {
      super.setConfig({ ...cfg, hide_forecast: true });
    }
    connectedCallback() {
      super.connectedCallback();
      this.update();
    }
    disconnectedCallback() {
      super.disconnectedCallback();
      this.gridItem?.removeAttribute("data-harborline-alert-empty");
      this.gridItem = null;
    }

    showBanner(show: boolean) {
      this.toggleAttribute("data-alert-hidden", !show);
      if (!this.isConnected) return;
      if (!this.gridItem) {
        const host = this as unknown as HTMLElement;
        // Native Sections places the card inside hui-card and its skeleton
        // overlay. Cross only those exact native plumbing elements (and the
        // editor wrapper), not arbitrary composed ancestors or card layouts.
        const placementHosts = new Set([
          "ha-skeleton-overlay",
          "hui-card",
          "hui-card-edit-mode",
          "hui-card-visibility-edit-mode",
        ]);
        for (
          let node: Element | null = host;
          node;
          node =
            node.parentElement ??
            (node.getRootNode() as ShadowRoot).host ??
            null
        ) {
          const root = node.getRootNode() as ShadowRoot;
          if (
            node.matches(".card") &&
            root.host?.localName === "hui-grid-section"
          ) {
            this.gridItem = node;
          } else if (node === host || placementHosts.has(node.localName)) {
            continue;
          } else {
            break;
          }
          if (!root.querySelector("link[data-harborline-banner-grid]")) {
            const link = document.createElement("link");
            link.rel = "stylesheet";
            link.href = homeAsset("__HARBORLINE_CSS__weather-alerts-02.css__");
            link.dataset.harborlineBannerGrid = "";
            root.append(link);
          }
          break;
        }
      }
      this.gridItem?.toggleAttribute("data-harborline-alert-empty", !show);
    }

    alertState() {
      const w = this.weatherData();
      return {
        w,
        primary: w.alerts[0],
        official: w.alerts.length > 0 || w.unknownAlerts,
        lightningLabel: w.lightning?.nearby
          ? this.tr("wx.lightningNearby")
          : this.tr("wx.lightning"),
        lightning: w.lightning,
        lightningText: w.lightning?.stationOnly
          ? ""
          : w.lightning?.detail || "",
      };
    }
    render() {
      const { w, primary, official, lightning, lightningLabel, lightningText } =
        this.alertState();
      const show = official || !!lightning;
      this.showBanner(show);
      if (!show) {
        if (this.dialog.open) this.dialog.close();
        return "";
      }
      const urgent = primary?.kind === "warning";
      const title = official
        ? primary?.title || this.tr("wx.nwsAlertActive")
        : lightningLabel;
      const more =
        w.alerts.length > 1
          ? this.tr("wx.moreAlerts", {
              count: this.format(w.alerts.length - 1, 0),
            })
          : null;
      const meta = official
        ? [primary ? this.until(primary) : "", this.tr("wx.nws"), more]
            .filter(Boolean)
            .join(" · ")
        : lightningText;
      const warn =
        '<svg width="18" height="18" aria-hidden="true" viewBox="0 0 24 24"><path d="M11.1 4.8 3.2 19a1 1 0 0 0 .9 1.5h15.8a1 1 0 0 0 .9-1.5L12.9 4.8a1 1 0 0 0-1.8 0ZM12 9v4m0 3.5h.01"/></svg>';
      const bolt =
        '<svg width="18" height="18" aria-hidden="true" viewBox="0 0 24 24"><path d="m13 2-8 12h6l-1 8 9-12h-6z"/></svg>';
      const body =
        '<span class="mark">' +
        (official ? warn : bolt) +
        '</span><span class="copy"><strong>' +
        html(title) +
        "</strong>" +
        (meta ? "<small>" + html(meta) + "</small>" : "") +
        "</span>" +
        '<span class="open" aria-hidden="true">' +
        icon() +
        "</span>" +
        (official && lightning
          ? '<span class="nearby"><span>' +
            bolt +
            "</span><span><b>" +
            html(lightningLabel) +
            "</b>" +
            (lightningText
              ? " <small>· " + html(lightningText) + "</small>"
              : "") +
            "</span></span>"
          : "");
      return this.action(
        "alert-banner",
        body,
        "alert-banner" + (urgent ? "" : " alert-lightning"),
      );
    }
    details(key) {
      if (key !== "alert-banner") return super.details(key);
      const { official, lightning, lightningLabel, lightningText } =
        this.alertState();
      const nws = official ? super.details("alerts").body : "";
      const observation = lightning
        ? '<section class="wx-alert-list"><h3>' +
          html(lightningLabel) +
          "</h3>" +
          (lightningText ? "<p>" + html(lightningText) + "</p>" : "") +
          "</section>"
        : "";
      return {
        title: this.tr("wx.alerts"),
        focusHeading: true,
        body: nws + observation,
      };
    }
  }

  const tag = "harborline-weather-alerts";
  if (!customElements.get(tag))
    customElements.define(
      tag,
      HarborlineWeatherAlerts as unknown as CustomElementConstructor,
    );
  (
    window as Window & {
      customCards?: {
        type: string;
        name: string;
        preview?: boolean;
        description?: string;
      }[];
    }
  ).customCards ??= [];
  if (
    !(
      window as Window & {
        customCards?: {
          type: string;
          name: string;
          preview?: boolean;
          description?: string;
        }[];
      }
    ).customCards.some((card) => card.type === tag)
  )
    (
      window as Window & {
        customCards?: {
          type: string;
          name: string;
          preview?: boolean;
          description?: string;
        }[];
      }
    ).customCards.push({
      type: tag,
      name: "Harborline Weather Alerts",
      description: "NWS warnings and recent lightning at a glance.",
      preview: false,
    });
}
