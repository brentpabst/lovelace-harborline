import {
  hourFormat,
  resolveLocale,
  translate,
} from "../localization/locale.mjs";
import type { TranslationKey } from "../localization/catalogs.mjs";
import type { HomeAssistant } from "../types.js";

export type HeadingClockConfig = {
  greeting?: boolean;
  eyebrow?: string;
  sun_entity?: string;
  quote_entity?: string;
  quote_attribute?: string;
  author_attribute?: string;
};

const stylesheet = new URL(
  "../assets/dashboard/styles/cards/live-heading-clock-colon.css",
  import.meta.url,
);

function createFormatters(
  locale: string,
  timeZone?: string,
  clockPreference: Intl.DateTimeFormatOptions = {},
) {
  return {
    date: new Intl.DateTimeFormat(locale, {
      timeZone,
      weekday: "long",
      month: "long",
      day: "numeric",
    }),
    solar: new Intl.DateTimeFormat(locale, {
      timeZone,
      hour: "numeric",
      minute: "2-digit",
      ...clockPreference,
    }),
    weekday: new Intl.DateTimeFormat(locale, { timeZone, weekday: "short" }),
    time: new Intl.DateTimeFormat(locale, {
      timeZone,
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
      ...clockPreference,
    }),
  };
}

const formatters = new Map<string, ReturnType<typeof createFormatters>>();
function formats(hass?: HomeAssistant) {
  const locale = resolveLocale(hass);
  const zone = hass?.config?.time_zone;
  const preference = hourFormat(hass);
  const key = JSON.stringify([locale, zone, preference]);
  let result = formatters.get(key);
  if (!result) {
    result = createFormatters(locale, zone, preference);
    formatters.set(key, result);
  }
  return result;
}

/** Optional read-only content, not a second card or header. The frame owns the H1. */
export class HeadingClockContent {
  readonly eyebrow = document.createElement("p");
  readonly quote: HTMLQuoteElement;
  readonly clock: HTMLDivElement;
  readonly #frame: HTMLElement;
  readonly #heading: HTMLHeadingElement;
  readonly #styles = document.createElement("link");
  readonly #phone = matchMedia("(max-width:700px)");
  readonly #quoteText: HTMLElement;
  readonly #author: HTMLElement;
  readonly #date: HTMLElement;
  readonly #minute: HTMLElement;
  readonly #seconds: HTMLElement;
  readonly #period: HTMLElement;
  readonly #sun: HTMLElement;
  readonly #solarRows: readonly {
    row: HTMLElement;
    time: HTMLTimeElement;
    key: "next_rising" | "next_setting";
    label: TranslationKey;
  }[];
  #config: HeadingClockConfig = {};
  #title = "";
  #hass?: HomeAssistant;
  #lastDate?: string;
  #lastMinute?: string;
  #timer?: ReturnType<typeof setTimeout>;
  #firstPaintTimer?: ReturnType<typeof setTimeout>;

  constructor(
    root: ShadowRoot,
    frame: HTMLElement,
    heading: HTMLHeadingElement,
  ) {
    this.#frame = frame;
    this.#heading = heading;
    this.eyebrow.className = "eyebrow";
    const markup = document.createElement("template");
    markup.innerHTML = `
      <blockquote hidden><span class="quote"></span><span class="author"></span></blockquote>
      <div class="clock" hidden>
        <p class="date"></p>
        <div class="clock-row">
          <span class="minute"></span>
          <div class="clock-stack"><span class="seconds" aria-hidden="true"></span><span class="period"></span></div>
        </div>
        <div class="sun-times" hidden>
          <span class="sunrise" title="Sunrise" hidden><svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 8V2m-3 3 3-3 3 3M2 18h20M7 18a5 5 0 0 1 10 0M4 11l2 2m12 0 2-2M5 22h14"/></svg><time></time></span>
          <span class="sunset" title="Sunset" hidden><svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v6m-3-3 3 3 3-3M2 18h20M7 18a5 5 0 0 1 10 0M4 11l2 2m12 0 2-2M5 22h14"/></svg><time></time></span>
        </div>
      </div>`;
    const nodes = markup.content;
    this.quote = nodes.querySelector("blockquote");
    this.clock = nodes.querySelector(".clock");
    this.#quoteText = nodes.querySelector(".quote");
    this.#author = nodes.querySelector(".author");
    this.#date = nodes.querySelector(".date");
    this.#minute = nodes.querySelector(".minute");
    this.#seconds = nodes.querySelector(".seconds");
    this.#period = nodes.querySelector(".period");
    this.#sun = nodes.querySelector(".sun-times");
    this.#solarRows = [
      {
        row: nodes.querySelector(".sunrise"),
        time: nodes.querySelector(".sunrise time"),
        key: "next_rising",
        label: "heading.sunrise",
      },
      {
        row: nodes.querySelector(".sunset"),
        time: nodes.querySelector(".sunset time"),
        key: "next_setting",
        label: "heading.sunset",
      },
    ];
    this.#frame.hidden = true;
    this.#syncViewport();
    this.#styles.rel = "stylesheet";
    this.#styles.href = stylesheet.href;
    this.#styles.addEventListener("load", this.#reveal, { once: true });
    this.#styles.addEventListener("error", this.#reveal, { once: true });
    root.append(this.#styles);
  }

  configure(config: HeadingClockConfig, title: string, hass?: HomeAssistant) {
    this.#config = { ...config };
    this.#title = title;
    this.#hass = hass;
    this.eyebrow.textContent = config.eyebrow || "";
    this.#syncViewport();
    this.#updateTitle();
    this.#updateQuote();
    this.#renderClock();
  }

  set hass(hass: HomeAssistant) {
    const previous = formats(this.#hass);
    this.#hass = hass;
    this.#updateTitle();
    this.#updateQuote();
    if (previous !== formats(hass)) this.#renderClock();
    else this.#updateSun(new Date());
  }

  setTitle(title: string) {
    this.#title = title;
    this.#updateTitle();
  }

  connect() {
    document.addEventListener("visibilitychange", this.#tick);
    this.#phone.addEventListener("change", this.#syncViewport);
    this.#syncViewport();
    if (this.#styles.sheet) this.#reveal();
    else this.#firstPaintTimer = setTimeout(this.#reveal, 850);
    this.#tick();
  }

  disconnect() {
    clearTimeout(this.#timer);
    clearTimeout(this.#firstPaintTimer);
    document.removeEventListener("visibilitychange", this.#tick);
    this.#phone.removeEventListener("change", this.#syncViewport);
  }

  destroy() {
    this.disconnect();
    this.#styles.removeEventListener("load", this.#reveal);
    this.#styles.removeEventListener("error", this.#reveal);
    this.#styles.remove();
    this.#frame.hidden = false;
  }

  #syncViewport = () => {
    const phone = this.#phone.matches;
    const hasEyebrow = Boolean(this.#config.eyebrow?.trim());
    this.clock.hidden = phone;
    if (phone) {
      this.eyebrow.hidden = true;
      return;
    }
    this.eyebrow.hidden = false;
    if (hasEyebrow) {
      this.eyebrow.removeAttribute("aria-hidden");
    } else {
      this.eyebrow.textContent = "";
      this.eyebrow.setAttribute("aria-hidden", "true");
    }
  };

  #reveal = () => {
    clearTimeout(this.#firstPaintTimer);
    this.#syncViewport();
    this.#frame.hidden = false;
  };

  #tick = () => {
    clearTimeout(this.#timer);
    if (!this.#frame.isConnected || document.hidden) return;
    this.#renderClock();
    this.#timer = setTimeout(this.#tick, 1000 - (Date.now() % 1000) + 15);
  };

  #updateTitle() {
    const name = this.#hass?.user?.name;
    const first = typeof name === "string" ? name.trim().split(/\s+/u)[0] : "";
    const title =
      first && this.#config.greeting
        ? translate(resolveLocale(this.#hass), "heading.greeting", {
            name: first,
          })
        : this.#title;
    if (this.#heading.textContent !== title) this.#heading.textContent = title;
  }

  #updateQuote() {
    const attrs =
      this.#hass?.states?.[this.#config.quote_entity || ""]?.attributes;
    const quote = String(attrs?.[this.#config.quote_attribute || "q"] || "");
    const author = attrs?.[this.#config.author_attribute || "a"] || "";
    const attribution = author ? "— " + author : "";
    this.quote.hidden = !quote;
    if (this.#quoteText.textContent !== quote)
      this.#quoteText.textContent = quote;
    if (this.#author.textContent !== attribution)
      this.#author.textContent = attribution;
    this.#author.hidden = !attribution;
  }

  #updateSun(now: Date) {
    const source = this.#hass?.states?.[this.#config.sun_entity || ""];
    const attrs =
      source && !["unavailable", "unknown"].includes(source.state)
        ? source.attributes
        : null;
    const fmt = formats(this.#hass);
    let visible = false;
    for (const { row, time, key, label } of this.#solarRows) {
      const stamp = attrs?.[key];
      const event = new Date(typeof stamp === "string" ? stamp : NaN);
      row.hidden = !Number.isFinite(+event) || +event < +now;
      const localized = translate(resolveLocale(this.#hass), label);
      row.title = localized;
      if (row.hidden) continue;
      visible = true;
      const day =
        fmt.date.format(now) === fmt.date.format(event)
          ? ""
          : fmt.weekday.format(event) + " ";
      const value = day + fmt.solar.format(event);
      if (time.textContent !== value) time.textContent = value;
      time.dateTime = event.toISOString();
      time.setAttribute("aria-label", localized + ": " + value);
    }
    this.#sun.hidden = !visible;
  }

  #renderClock() {
    const now = new Date();
    const fmt = formats(this.#hass);
    const parts = Object.fromEntries(
      fmt.time.formatToParts(now).map(({ type, value }) => [type, value]),
    );
    const minute = parts.hour + ":" + parts.minute;
    const date = fmt.date.format(now);
    if (this.#lastDate !== date) {
      this.#date.textContent = date;
      this.#lastDate = date;
    }
    if (this.#lastMinute !== minute) {
      this.#minute.textContent = minute;
      this.#lastMinute = minute;
    }
    this.#seconds.textContent = ":" + parts.second;
    this.#updateSun(now);
    const period = parts.dayPeriod ?? "";
    if (this.#period.textContent !== period) this.#period.textContent = period;
  }
}
