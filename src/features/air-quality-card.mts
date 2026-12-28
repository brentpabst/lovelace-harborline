import { hourFormat } from "../localization/locale.mjs";
import type { TranslationKey } from "../localization/catalogs.mjs";
import { HarborlineCard, localDate } from "../ui/lovelace-card.mjs";
import { renderCardShell } from "../ui/chrome.mjs";
import { escapeHtml as html } from "../ui/markup.mjs";
import {
  choice,
  entity,
  field,
  flag,
  form,
  normalizedEditor,
  section,
} from "../ui/editor-schema.mjs";
import { readOutdoorAqi } from "./outdoor-air-quality.mjs";

const categoryKeys = [
  "aq.good",
  "aq.moderate",
  "aq.sensitive",
  "aq.unhealthy",
  "aq.veryUnhealthy",
  "aq.hazardous",
] as const;
const categoryRanges = [
  "0–50",
  "51–100",
  "101–150",
  "151–200",
  "201–300",
  "301+",
] as const;
const meaningKeys = [
  "aq.goodMeaning",
  "aq.moderateMeaning",
  "aq.sensitiveMeaning",
  "aq.unhealthyMeaning",
  "aq.veryUnhealthyMeaning",
  "aq.hazardousMeaning",
] as const;
const pollutantKeys: Readonly<Record<string, TranslationKey>> = {
  "PM2.5": "aq.pm25",
  PM10: "aq.pm10",
  Ozone: "aq.ozone",
};
const decorate = (label: string, value: string) =>
  '<div class="wx-aq-reading"><span>' +
  html(label) +
  "</span><strong>" +
  html(value) +
  "</strong></div>";
const shell = (
  card: HarborlineCard,
  title: string,
  sub: string,
  inside: string,
  cls: string,
) =>
  renderCardShell(
    {
      className: "card " + cls,
      label: title,
      header: card.cardHeader({
        title,
        subtitle: sub,
        action: "air-quality",
        actionLabel: card.t("aq.details"),
        popup: true,
      }),
      activation: "button",
    },
    inside,
  );
const aqSelector = (name: string, deviceClass: string, required = false) =>
  field(
    name,
    { entity: { filter: [{ domain: "sensor", device_class: deviceClass }] } },
    required,
  );

export function airQualityEditorCommit({
  original,
  next,
}: {
  original: Record<string, unknown>;
  next: Record<string, unknown>;
}) {
  // Fresh setups persist the sole supported standard; do not silently
  // bless a previously invalid or explicitly different legacy standard.
  if (
    original.aqi_standard === undefined &&
    !original.aqi_entity &&
    next.aqi_entity
  )
    next.aqi_standard = "us";
  return next;
}
class AirQualityCard extends HarborlineCard {
  static stylesheet = "styles/cards/air-quality.css";
  static getStubConfig() {
    return { aqi_standard: "us" };
  }
  static getConfigElement() {
    return normalizedEditor((config) => this.getConfigForm(config), [], {
      commit: airQualityEditorCommit,
    });
  }
  static getConfigForm(config: Record<string, unknown> = {}) {
    return form(
      [
        aqSelector("aqi_entity", "aqi", true),
        ...(config.aqi_entity && config.aqi_standard !== "us"
          ? [
              choice(
                "aqi_standard",
                [{ value: "us", label: "US EPA outdoor AQI" }],
                true,
              ),
            ]
          : []),
        section(
          "advanced",
          "Advanced observations and pollutants",
          [
            entity("aq_observation_entity", ["sensor"]),
            aqSelector("pm25_entity", "pm25"),
            aqSelector("pm10_entity", "pm10"),
            entity("ozone_entity", ["sensor"]),
            entity("reporting_station_entity", ["sensor"]),
            flag("pollutants_estimated", false),
            flag("observations_preliminary", false),
            flag("show_source", true),
          ],
          true,
        ),
      ],
      {
        aqi_entity: "Outdoor US EPA AQI sensor",
        aqi_standard:
          "Confirm the US EPA standard for this legacy configuration",
        aq_observation_entity: "Observation timestamp sensor (optional)",
        pm25_entity: "PM2.5 concentration sensor (optional)",
        pm10_entity: "PM10 concentration sensor (optional)",
        ozone_entity: "Ozone concentration sensor (optional)",
        reporting_station_entity: "Reporting station sensor (optional)",
        pollutants_estimated: "Pollutant concentrations are estimates",
        observations_preliminary: "Observations are preliminary",
        show_source: "Show source on card (also in details)",
      },
      {
        aqi_entity:
          "Select an outdoor sensor using the US EPA AQI standard. Indoor relative indexes are not supported. The sensor must provide a fresh observation time, or configure its timestamp below.",
        pm25_entity:
          "Measured or provider-estimated concentration in µg/m³, not pollutant AQI.",
        pm10_entity:
          "Measured or provider-estimated concentration in µg/m³, not pollutant AQI.",
        ozone_entity: "A compatible ozone concentration in ppm, ppb or µg/m³.",
      },
    );
  }
  observed(aq: ReturnType<typeof readOutdoorAqi>) {
    return aq.observedAt === null
      ? ""
      : this.t("aq.observed", {
          date: localDate(
            new Date(aq.observedAt),
            this.timezone,
            {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
              ...hourFormat(this.hass),
            },
            this.locale,
          ),
        });
  }
  readings(aq: ReturnType<typeof readOutdoorAqi>) {
    return aq.pollutants.length
      ? (this.cfg.pollutants_estimated === true
          ? '<span class="wx-aq-estimate">' +
            html(this.t("aq.estimated")) +
            "</span>"
          : "") +
          '<div class="wx-aq-pollutants">' +
          aq.pollutants
            .map((p) =>
              decorate(
                Object.hasOwn(pollutantKeys, p.label)
                  ? this.t(pollutantKeys[p.label])
                  : p.label,
                new Intl.NumberFormat(this.locale, {
                  maximumFractionDigits: 3,
                }).format(p.value) +
                  " " +
                  p.unit,
              ),
            )
            .join("") +
          "</div>"
      : "";
  }
  activate(key: string) {
    if (key === "air-quality") this.open(key);
  }
  details() {
    const aq = readOutdoorAqi(this.cfg, this.hass);
    const rows = categoryRanges
      .map(
        (range, i) =>
          '<li class="wx-aq-level" data-aqi-level="' +
          i +
          '"' +
          (aq.level === i ? ' aria-current="true"' : "") +
          "><div><strong>" +
          html(this.t(categoryKeys[i])) +
          "</strong><span>" +
          html(range) +
          (aq.level === i ? " · " + html(this.t("aq.current")) : "") +
          "</span></div><p>" +
          html(this.t(meaningKeys[i])) +
          "</p></li>",
      )
      .join("");
    const metadata = [
      [this.t("aq.source"), aq.source],
      [this.t("aq.station"), aq.reportingStation],
      [this.t("aq.observation"), this.observed(aq)],
    ]
      .filter(([, value]) => value)
      .map(([key, value]) => decorate(key!, value!))
      .join("");
    return {
      title: this.t("aq.details"),
      focusHeading: true,
      body:
        '<div class="wx-aq-details"><p>' +
        (aq.value === null
          ? html(this.t("aq.currentUnavailable"))
          : html(
              this.t("aq.currentValue", {
                value: aq.value,
                category: this.t(categoryKeys[aq.level!]),
              }),
            )) +
        '</p><ol class="wx-aq-levels" aria-label="' +
        html(this.t("aq.categories")) +
        '">' +
        rows +
        "</ol>" +
        this.readings(aq) +
        "<p>" +
        html(this.t("aq.pollutantExplanation")) +
        "</p>" +
        (this.cfg.pollutants_estimated === true && aq.pollutants.length
          ? "<p>" + html(this.t("aq.estimatedExplanation")) + "</p>"
          : "") +
        (metadata ? '<div class="wx-aq-metadata">' + metadata + "</div>" : "") +
        (this.cfg.observations_preliminary === true
          ? "<p>" + html(this.t("aq.preliminaryExplanation")) + "</p>"
          : "") +
        "<p>" +
        html(this.t("aq.standardExplanation")) +
        "</p></div>",
    };
  }
  render() {
    const aq = readOutdoorAqi(this.cfg, this.hass);
    const footer = [
      ...(this.cfg.show_source !== false
        ? [aq.source, aq.reportingStation]
        : []),
    ]
      .filter(Boolean)
      .map(html)
      .join(" · ");
    if (aq.value === null || aq.level === null) {
      return shell(
        this,
        this.t("aq.title"),
        this.observed(aq),
        '<div class="wx-aq"><strong class="wx-aq-unavailable">' +
          html(this.t("common.unavailable")) +
          "</strong><span>" +
          html(this.t("aq.noObservation")) +
          "</span>" +
          (footer ? "<small>" + footer + "</small>" : "") +
          "</div>",
        "wx-aq-panel",
      );
    }
    const category = html(this.t(categoryKeys[aq.level]));
    const lower = [0, 51, 101, 151, 201, 301][aq.level];
    const upper = [50, 100, 150, 200, 300, 500][aq.level];
    const marker = ((aq.value - lower) / (upper - lower)) * 100;
    const band = categoryRanges
      .map(
        (range, i) =>
          '<span class="wx-aq-segment" data-aqi-level="' +
          i +
          '" title="' +
          html(this.t(categoryKeys[i]) + " · " + range) +
          '"' +
          (i === aq.level
            ? ' aria-current="true" style="--wx-aq-marker:' +
              marker.toFixed(2) +
              '%"'
            : "") +
          '><span class="wx-aq-band"></span><span class="wx-aq-range">' +
          html(range) +
          "</span></span>",
      )
      .join("");
    const gauge =
      '<div class="wx-aq-heading"><strong class="wx-aq-value" data-aqi-level="' +
      aq.level +
      '">' +
      html(aq.value) +
      '</strong><div><strong class="wx-aq-category">' +
      category +
      "</strong><span>" +
      html(this.t("aq.usAqi")) +
      '</span></div></div><div class="wx-aq-scale" role="img" aria-label="' +
      html(
        this.t("aq.gaugeName", {
          value: aq.value,
          category: this.t(categoryKeys[aq.level]),
        }),
      ) +
      '">' +
      band +
      "</div>";
    return shell(
      this,
      this.t("aq.title"),
      this.observed(aq),
      '<div class="wx-aq"><div class="wx-aq-summary">' +
        gauge +
        (aq.pollutants.length
          ? '<div class="wx-aq-metric-group">' + this.readings(aq) + "</div>"
          : "") +
        "</div>" +
        (footer ? "<small>" + footer + "</small>" : "") +
        "</div>",
      "wx-aq-panel",
    );
  }
}
export function registerAirQualityCard() {
  const tag = "harborline-air-quality";
  if (!customElements.get(tag)) customElements.define(tag, AirQualityCard);
  window.customCards ??= [];
  if (!window.customCards.some((card) => card.type === tag))
    window.customCards.push({
      type: tag,
      name: "Harborline Air Quality",
      description:
        "Optional US outdoor AQI, concentration readings and observation time.",
      preview: true,
    });
}
