import { HarborlineCard, localDate } from "../ui/lovelace-card.mjs";
import { renderCardShell } from "../ui/chrome.mjs";
import { escapeHtml as html } from "../ui/markup.mjs";
import { choice, entity, field, form } from "../ui/editor-schema.mjs";
import { readOutdoorAqi } from "./outdoor-air-quality.mjs";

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
      header: card.cardHeader({ title, subtitle: sub }),
    },
    inside,
  );
const aqSelector = (name: string, deviceClass: string, required = false) =>
  field(
    name,
    { entity: { filter: [{ domain: "sensor", device_class: deviceClass }] } },
    required,
  );

class AirQualityCard extends HarborlineCard {
  static stylesheet = "styles/cards/air-quality.css";
  static getStubConfig() {
    return { aqi_standard: "us" };
  }
  static getConfigForm() {
    return form(
      [
        choice(
          "aqi_standard",
          [{ value: "us", label: "US EPA outdoor AQI" }],
          true,
        ),
        aqSelector("aqi_entity", "aqi", true),
        entity("aq_observation_entity", ["sensor"]),
        aqSelector("pm25_entity", "pm25"),
        aqSelector("pm10_entity", "pm10"),
        entity("ozone_entity", ["sensor"]),
      ],
      {
        aqi_standard: "Air quality standard",
        aqi_entity: "Outdoor AQI sensor",
        aq_observation_entity: "Observation timestamp sensor (optional)",
        pm25_entity: "PM2.5 concentration sensor (optional)",
        pm10_entity: "PM10 concentration sensor (optional)",
        ozone_entity: "Ozone concentration sensor (optional)",
      },
    );
  }
  render() {
    const aq = readOutdoorAqi(this.cfg, this.hass);
    const footer = [
      aq.source,
      aq.reportingStation,
      aq.observedAt === null
        ? ""
        : "Observed " +
          localDate(
            new Date(aq.observedAt),
            this.timezone,
            {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            },
            this.locale,
          ),
    ]
      .filter(Boolean)
      .map(html)
      .join(" · ");
    if (aq.value === null || aq.level === null) {
      return shell(
        this,
        "Outdoor air quality",
        "",
        '<div class="wx-aq"><strong class="wx-aq-unavailable">Unavailable</strong><span>No recent verified US AQI observation</span>' +
          (footer ? "<small>" + footer + "</small>" : "") +
          "</div>",
        "wx-aq-panel",
      );
    }
    const category = html(aq.category);
    const lower = [0, 51, 101, 151, 201, 301][aq.level];
    const upper = [50, 100, 150, 200, 300, 500][aq.level];
    const marker = ((aq.value - lower) / (upper - lower)) * 100;
    const band = Array.from(
      { length: 6 },
      (_, i) =>
        '<span data-aqi-level="' +
        i +
        '"' +
        (i === aq.level
          ? ' class="wx-aq-selected" style="--wx-aq-marker:' +
            marker.toFixed(2) +
            '%"'
          : "") +
        "></span>",
    ).join("");
    return shell(
      this,
      "Outdoor air quality",
      "",
      '<div class="wx-aq"><div class="wx-aq-heading"><strong class="wx-aq-value">' +
        html(aq.value) +
        '</strong><div><strong class="wx-aq-category" data-aqi-level="' +
        aq.level +
        '">' +
        category +
        "</strong><span>US AQI · Outdoor</span></div></div>" +
        '<div class="wx-aq-scale" role="img" aria-label="US AQI ' +
        html(aq.value) +
        ", " +
        category +
        '">' +
        band +
        "</div>" +
        (aq.pollutants.length
          ? '<div class="wx-aq-pollutants">' +
            aq.pollutants
              .map((p) =>
                decorate(
                  p.label,
                  new Intl.NumberFormat(this.locale, {
                    maximumFractionDigits: 3,
                  }).format(p.value) +
                    " " +
                    p.unit,
                ),
              )
              .join("") +
            "</div>"
          : "") +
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
