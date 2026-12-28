import { compassBearing } from "../localization/weather-labels.mjs";
import { hourFormat } from "../localization/locale.mjs";
import { form, text } from "../ui/editor-schema.mjs";
import { escapeHtml as h } from "../ui/markup.mjs";
import { renderCardShell } from "../ui/chrome.mjs";
import { HarborlineCard, localDate } from "../ui/lovelace-card.mjs";
import type { TranslationKey } from "../localization/catalogs.mjs";
import { moonReading, moonSilhouette, moonLocal } from "./moon-reading.mjs";

const phaseKeys: Record<
  NonNullable<ReturnType<typeof moonReading>>["name"],
  TranslationKey
> = {
  "New moon": "moon.phase.new",
  "Waxing crescent": "moon.phase.waxingCrescent",
  "First quarter": "moon.phase.firstQuarter",
  "Waxing gibbous": "moon.phase.waxingGibbous",
  "Full moon": "moon.phase.full",
  "Waning gibbous": "moon.phase.waningGibbous",
  "Last quarter": "moon.phase.lastQuarter",
  "Waning crescent": "moon.phase.waningCrescent",
};

class HarborlineMoon extends HarborlineCard {
  static stylesheet = "__HARBORLINE_CSS__moon-01.css__";
  static cardSurface = true;
  static rows = 3;
  private refresh?: ReturnType<typeof setInterval>;
  private resume = () => {
    if (document.visibilityState === "visible") this.update();
  };
  private calculated?: {
    key: string;
    moon: ReturnType<typeof moonReading>;
    local: ReturnType<typeof moonLocal>;
    latitude?: number;
  };
  static getConfigForm() {
    return form(
      [text("title")],
      { title: "Title (optional)" },
      {
        title:
          "No sensor or entity is required. Approximate moon phase and illumination are calculated locally; horizon and rise/set estimates use the Home Assistant location and time zone.",
      },
    );
  }
  static getStubConfig() {
    return {};
  }
  connectedCallback() {
    super.connectedCallback();
    this.refresh ??= setInterval(() => this.update(), 1000);
    document.addEventListener("visibilitychange", this.resume);
  }
  disconnectedCallback() {
    document.removeEventListener("visibilitychange", this.resume);
    clearInterval(this.refresh);
    this.refresh = undefined;
    super.disconnectedCallback();
  }
  private moonData() {
    const date = new Date();
    const config = this.hass?.config as
      { latitude?: number; longitude?: number; time_zone?: string } | undefined;
    const key = [
      Math.floor(date.valueOf() / 1000),
      config?.latitude,
      config?.longitude,
    ].join("|");
    if (this.calculated?.key !== key)
      this.calculated = {
        key,
        moon: moonReading(date),
        local: moonLocal(date, config?.latitude, config?.longitude),
        latitude: config?.latitude,
      };
    return this.calculated;
  }
  private eventTime(time: number | undefined) {
    if (time === undefined) return this.t("moon.notWithin48h");
    return (
      "≈ " +
      localDate(
        new Date(Math.round(time / 300000) * 300000),
        this.timezone || "UTC",
        {
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
          ...hourFormat(this.hass),
          ...(this.timezone ? {} : { timeZoneName: "short" }),
        },
        this.locale,
      )
    );
  }
  private visibility(local: ReturnType<typeof moonLocal>) {
    const window = local?.window;
    if (!window)
      return (
        '<div class="moon-visibility"><span>' +
        h(
          this.t(
            local ? "moon.intervalUnavailable" : "moon.locationUnavailable",
          ),
        ) +
        "</span></div>"
      );
    const duration = (minutes: number) =>
      this.t("wx.daylightDuration", {
        hours: new Intl.NumberFormat(this.locale).format(
          Math.floor(minutes / 60),
        ),
        minutes: new Intl.NumberFormat(this.locale).format(minutes % 60),
      });
    const status =
      window.phase === "before"
        ? this.t("moon.beforeRise")
        : this.t("wx.remaining", {
            duration: duration(window.remainingMinutes),
          });
    return `<div class="moon-visibility"><div class="moon-visibility-row"><strong>${h(this.t("moon.visibilityDuration", { duration: duration(window.totalMinutes) }))}</strong><span>${h(status)}</span></div><progress data-harborline-pattern="progress" max="100" value="${window.progress.toFixed(2)}" aria-label="${h(this.t("moon.visibilityElapsed"))}"></progress><div class="moon-visibility-row moon-visibility-events"><span title="${h(this.t("moon.rise"))}"><ha-icon icon="mdi:arrow-up" aria-hidden="true"></ha-icon><span>${h(this.eventTime(window.rise))}</span></span><span title="${h(this.t("moon.set"))}"><ha-icon icon="mdi:arrow-down" aria-hidden="true"></ha-icon><span>${h(this.eventTime(window.set))}</span></span></div></div>`;
  }
  private decimal(value: number) {
    return new Intl.NumberFormat(this.locale, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }).format(value);
  }
  private illumination(percent: number) {
    return new Intl.NumberFormat(this.locale, {
      style: "percent",
      maximumFractionDigits: 0,
    }).format(percent / 100);
  }
  private distance(km: number) {
    const imperial = this.hass?.config?.unit_system?.length === "mi";
    const value = imperial ? km / 1.609344 : km;
    return this.t("moon.approximate", {
      value:
        new Intl.NumberFormat(this.locale).format(
          Math.round(value / 1000) * 1000,
        ) + (imperial ? " mi" : " km"),
    });
  }
  activate(key: string) {
    if (key === "moon-details") this.open(key);
  }
  details() {
    const { moon, local } = this.moonData();
    const row = (label: string, value: string) =>
      '<div class="moon-detail-row"><span>' +
      h(label) +
      "</span><strong>" +
      h(value) +
      "</strong></div>";
    return {
      title: this.t("moon.details"),
      focusHeading: true,
      body: !moon
        ? "<p>" + h(this.t("moon.unavailableSentence")) + "</p>"
        : '<div class="moon-details">' +
          row(this.t("moon.phase"), this.t(phaseKeys[moon.name])) +
          row(this.t("moon.illumination"), this.illumination(moon.percent)) +
          row(
            this.t("moon.age"),
            new Intl.NumberFormat(this.locale, {
              style: "unit",
              unit: "day",
              unitDisplay: "long",
              minimumFractionDigits: 1,
              maximumFractionDigits: 1,
            }).format(moon.ageDays),
          ) +
          row(this.t("moon.distance"), this.distance(moon.distanceKm)) +
          row(
            this.t("moon.horizon"),
            local
              ? local.above
                ? this.t("moon.above")
                : this.t("moon.below")
              : this.t("moon.locationUnavailable"),
          ) +
          row(
            this.t("moon.altitude"),
            local
              ? this.decimal(local.altitude) + "°"
              : this.t("common.unavailable"),
          ) +
          row(
            this.t("moon.azimuth"),
            local?.azimuth !== undefined
              ? this.decimal((Math.round(local.azimuth * 10) / 10) % 360) +
                  "° · " +
                  compassBearing(this.locale, local.azimuth)
              : this.t("common.unavailable"),
          ) +
          row(
            this.t("moon.nextRise"),
            local ? this.eventTime(local.rise) : this.t("common.unavailable"),
          ) +
          row(
            this.t("moon.nextSet"),
            local ? this.eventTime(local.set) : this.t("common.unavailable"),
          ) +
          row(this.t("moon.nextNew"), this.eventTime(moon.nextNew)) +
          row(this.t("moon.nextFull"), this.eventTime(moon.nextFull)) +
          "<p>" +
          h(this.t("moon.disclaimer")) +
          "</p></div>",
    };
  }
  render() {
    const title = this.cfg.title || this.t("moon.title");
    const { moon, local, latitude } = this.moonData();
    const horizon = local
      ? local.above
        ? this.t("moon.above")
        : this.t("moon.below")
      : this.t("moon.horizonUnavailable");
    const next = moon && Math.min(moon.nextNew, moon.nextFull);
    return renderCardShell(
      {
        className: "card moon-card",
        label: title,
        header: this.cardHeader({
          title,
          kind: "eyebrow",
          action: "moon-details",
          actionLabel: this.t("moon.details"),
          popup: true,
        }),
        activation: "button",
      },
      moon
        ? `<div class="moon-body"><svg class="moon-disk" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24" class="moon-shadow"/><path class="moon-lit" d="${moonSilhouette(moon, latitude)}"/><circle cx="26" cy="26" r="24" class="moon-outline"/></svg><div class="moon-copy"><strong>${h(this.t(phaseKeys[moon.name]))}</strong><span>${h(this.t("moon.illuminated", { percent: this.illumination(moon.percent) }))}</span><span>${h(horizon)}</span><span class="moon-next">${h(this.t(moon.nextNew < moon.nextFull ? "moon.nextNewDate" : "moon.nextFullDate", { date: localDate(new Date(next!), this.timezone || "UTC", { month: "short", day: "numeric" }, this.locale) }))}</span></div></div>` +
            this.visibility(local)
        : '<div class="moon-body">' + h(this.t("moon.unavailable")) + "</div>",
    );
  }
}
const tag = "harborline-moon";
if (!customElements.get(tag)) customElements.define(tag, HarborlineMoon);
window.customCards ??= [];
if (!window.customCards.some((card) => card.type === tag))
  window.customCards.push({
    type: tag,
    name: "Harborline Moon",
    description:
      "Lunar phase, illumination and approximate local horizon with astronomy details.",
    preview: true,
  });
