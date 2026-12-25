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
        actionLabel: "Air quality details",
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
          );
  }
  readings(aq: ReturnType<typeof readOutdoorAqi>) {
    return aq.pollutants.length
      ? (this.cfg.pollutants_estimated === true
          ? '<span class="wx-aq-estimate">Estimated concentrations</span>'
          : "") +
          '<div class="wx-aq-pollutants">' +
          aq.pollutants
            .map((p) =>
              decorate(
                {
                  "PM2.5": "Fine particles (PM2.5)",
                  PM10: "Inhalable particles (PM10)",
                  Ozone: "Ozone (O₃)",
                }[p.label] ?? p.label,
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
    const ranges = [
      ["0–50", "Good", "Little or no health risk from air pollution."],
      [
        "51–100",
        "Moderate",
        "Generally acceptable; unusually sensitive people may be affected.",
      ],
      [
        "101–150",
        "Unhealthy for Sensitive Groups",
        "Sensitive people may experience health effects.",
      ],
      [
        "151–200",
        "Unhealthy",
        "Effects are possible for anyone and may be greater for sensitive groups.",
      ],
      [
        "201–300",
        "Very Unhealthy",
        "Health alert: increased risk for everyone.",
      ],
      [
        "301+",
        "Hazardous",
        "Emergency-level health concern for the entire population.",
      ],
    ];
    const rows = ranges
      .map(
        ([range, name, meaning], i) =>
          '<li class="wx-aq-level" data-aqi-level="' +
          i +
          '"' +
          (aq.level === i ? ' aria-current="true"' : "") +
          "><div><strong>" +
          html(name) +
          "</strong><span>" +
          html(range) +
          (aq.level === i ? " · Current" : "") +
          "</span></div><p>" +
          html(meaning) +
          "</p></li>",
      )
      .join("");
    const metadata = [
      ["Source", aq.source],
      ["Reporting station", aq.reportingStation],
      ["Observation", this.observed(aq)],
    ]
      .filter(([, value]) => value)
      .map(([key, value]) => decorate(key!, value!))
      .join("");
    return {
      title: "Air quality details",
      focusHeading: true,
      body:
        '<div class="wx-aq-details"><p>' +
        (aq.value === null
          ? "Current AQI unavailable"
          : "Current US AQI: " + html(aq.value) + " · " + html(aq.category)) +
        '</p><ol class="wx-aq-levels" aria-label="US EPA AQI categories">' +
        rows +
        "</ol>" +
        this.readings(aq) +
        "<p>PM2.5 measures fine airborne particles up to 2.5 µm across. PM10 includes inhalable particles up to 10 µm, including fine particles. Ground-level ozone is a gas that can irritate the airways.</p>" +
        (this.cfg.pollutants_estimated === true && aq.pollutants.length
          ? "<p>Estimated concentrations are derived from pollutant index values, not direct measurements.</p>"
          : "") +
        (metadata ? '<div class="wx-aq-metadata">' + metadata + "</div>" : "") +
        (this.cfg.observations_preliminary === true
          ? "<p>Observations are preliminary and may change.</p>"
          : "") +
        "<p>Categories follow the US EPA AQI standard.</p></div>",
    };
  }
  render() {
    const aq = readOutdoorAqi(this.cfg, this.hass);
    const footer = [
      ...(this.cfg.show_source !== false
        ? [aq.source, aq.reportingStation]
        : []),
      this.cfg.observations_preliminary === true ? "Preliminary" : "",
      this.observed(aq),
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
    const sweep = (aq.value / 500) * 75;
    const gauge =
      '<div class="wx-aq-heading"><svg class="wx-aq-scale" viewBox="0 0 100 90" role="img" aria-label="US AQI ' +
      html(aq.value) +
      ", " +
      category +
      '"><circle class="wx-aq-track" cx="50" cy="48" r="39" pathLength="100" stroke-dasharray="75 25" transform="rotate(135 50 48)"/><circle class="wx-aq-progress" data-aqi-level="' +
      aq.level +
      '" cx="50" cy="48" r="39" pathLength="100" stroke-dasharray="' +
      sweep.toFixed(2) +
      ' 100" transform="rotate(135 50 48)"/><text class="wx-aq-value" x="50" y="50" dominant-baseline="middle" text-anchor="middle" data-aqi-level="' +
      aq.level +
      '">' +
      html(aq.value) +
      '</text></svg><strong class="wx-aq-category">' +
      category +
      "</strong><span>US AQI</span></div>";
    return shell(
      this,
      "Outdoor air quality",
      "",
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
