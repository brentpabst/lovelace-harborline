import { form, text } from "../ui/editor-schema.mjs";
import { escapeHtml as h } from "../ui/markup.mjs";
import { renderCardShell } from "../ui/chrome.mjs";
import { HarborlineCard, localDate } from "../ui/lovelace-card.mjs";
import { moonReading, moonSilhouette, moonLocal } from "./moon-reading.mjs";

class HarborlineMoon extends HarborlineCard {
  static stylesheet = "__HARBORLINE_CSS__moon-01.css__";
  static cardSurface = true;
  static rows = 2;
  private refresh?: ReturnType<typeof setInterval>;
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
    return { title: "Moon" };
  }
  connectedCallback() {
    super.connectedCallback();
    this.refresh ??= setInterval(() => this.update(), 60_000);
  }
  disconnectedCallback() {
    clearInterval(this.refresh);
    this.refresh = undefined;
    super.disconnectedCallback();
  }
  private moonData() {
    const date = new Date();
    const config = this.hass?.config as
      { latitude?: number; longitude?: number; time_zone?: string } | undefined;
    const key = [
      Math.floor(date.valueOf() / 60000),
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
    if (time === undefined) return "Not within next 48h";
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
          ...(this.timezone ? {} : { timeZoneName: "short" }),
        },
        this.locale,
      )
    );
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
    return (
      new Intl.NumberFormat(this.locale).format(
        Math.round(value / 1000) * 1000,
      ) +
      (imperial ? " mi" : " km") +
      " (approx.)"
    );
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
      title: "Moon details",
      focusHeading: true,
      body: !moon
        ? "<p>Moon information unavailable.</p>"
        : '<div class="moon-details">' +
          row("Phase", moon.name) +
          row("Illumination", this.illumination(moon.percent)) +
          row("Age since new moon", this.decimal(moon.ageDays) + " days") +
          row("Distance from Earth", this.distance(moon.distanceKm)) +
          row(
            "Horizon",
            local
              ? local.above
                ? "Above horizon"
                : "Below horizon"
              : "Location unavailable",
          ) +
          row(
            "Altitude",
            local ? this.decimal(local.altitude) + "°" : "Unavailable",
          ) +
          row(
            "Next moonrise",
            local ? this.eventTime(local.rise) : "Unavailable",
          ) +
          row(
            "Next moonset",
            local ? this.eventTime(local.set) : "Unavailable",
          ) +
          row("Next new moon", this.eventTime(moon.nextNew)) +
          row("Next full moon", this.eventTime(moon.nextFull)) +
          "<p>Approximate astronomical calculations, not a visibility forecast. Horizon assumes a level sea-level view and standard refraction; clouds, terrain, and elevation can affect visibility. Local events may not occur within the next 48 hours.</p></div>",
    };
  }
  render() {
    const title = this.cfg.title || "Moon";
    const { moon, local, latitude } = this.moonData();
    const horizon = local
      ? local.above
        ? "Above horizon"
        : "Below horizon"
      : "Horizon unavailable";
    const next =
      moon &&
      ((moon.nextNew < moon.nextFull
        ? ["New moon", moon.nextNew]
        : ["Full moon", moon.nextFull]) as [string, number] | undefined);
    return renderCardShell(
      {
        className: "card moon-card",
        label: title,
        header: this.cardHeader({
          title,
          kind: "eyebrow",
          action: "moon-details",
          actionLabel: "Moon details",
          popup: true,
        }),
        activation: "button",
      },
      moon
        ? `<div class="moon-body"><svg class="moon-disk" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24" class="moon-shadow"/><path class="moon-lit" d="${moonSilhouette(moon, latitude)}"/><circle cx="26" cy="26" r="24" class="moon-outline"/></svg><div class="moon-copy"><strong>${h(moon.name)}</strong><span>${h(this.illumination(moon.percent))} illuminated</span><span>${h(horizon)}</span><span class="moon-next">Next ${h(next![0].toLowerCase())} · ${h(localDate(new Date(next![1]), this.timezone || "UTC", { month: "short", day: "numeric" }, this.locale))}</span></div></div>`
        : '<div class="moon-body">Moon information unavailable</div>',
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
