import { hourFormat, translate } from "../localization/locale.mjs";
// Shared Team Tracker behavior. Importing this does not register picker entries or public tags.
import { escapeHtml as html } from "../ui/markup.mjs";
import { isEntityId as entityId } from "../entity-id.mjs";
import { composedElements } from "../ui/chrome.mjs";
import {
  hockeyDetails,
  hockeyStylesheet,
  liveStatusLabel,
  localizedGameLabel,
  localizedClockLabel,
} from "./hockey-presentation.mjs";
import {
  HarborlineCard,
  homeAsset,
  localDate,
  shadowStyles,
  unavailable,
} from "../ui/lovelace-card.mjs";

/* Mobile team glance. Use Team Tracker's entity state, not a second ESPN fetch. */
export interface TeamMark {
  abbr: string;
  name?: string;
  logo?: string;
  role?: "Away" | "Home";
  score?: unknown;
  shots?: unknown;
  palette?: unknown;
}
export interface TeamGame {
  title: string;
  subtitle: string;
  matchup: string;
  when: string;
  venue?: string;
  network?: string;
  score?: string;
  clock?: string;
  label?: string;
  teams?: TeamMark[];
  separator?: string;
}
export class HarborlineTeamPresentation extends HarborlineCard {
  declare pillGridItem: HTMLElement;
  declare failedLogos: Set<string>;
  declare scoreboardDetailsStyled: boolean;
  static stylesheet = "__HARBORLINE_CSS__home-03.css__";
  static rows = 1;
  static getStubConfig() {
    return { entity: "" };
  }
  setConfig(cfg) {
    this.toggleAttribute(
      "native-pill-width",
      cfg.presentation === "auto" ||
        cfg.presentation === "pill" ||
        cfg.grid_options?.columns === 6,
    );
    super.setConfig(cfg);
    this.updatePillRow();
  }
  connectedCallback() {
    super.connectedCallback();
    this.updatePillRow();
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.pillGridItem?.removeAttribute("data-harborline-pill-row-start");
    this.pillGridItem = null;
  }
  updatePillRow() {
    if (!this.isConnected) return;
    if (!this.pillGridItem) {
      if (this.cfg?.start_row !== true) return;
      for (const node of composedElements(this)) {
        const item = node.closest?.<HTMLElement>(".card"),
          root = item?.getRootNode() as ShadowRoot;
        if (root?.host?.localName !== "hui-grid-section") continue;
        if (!root.querySelector("link[data-harborline-pill-row]")) {
          const link = document.createElement("link");
          link.rel = "stylesheet";
          link.href = homeAsset("__HARBORLINE_CSS__home-04.css__");
          link.dataset.harborlinePillRow = "";
          root.append(link);
        }
        this.pillGridItem = item;
        break;
      }
    }
    this.pillGridItem?.toggleAttribute(
      "data-harborline-pill-row-start",
      this.cfg?.start_row === true,
    );
  }

  constructor() {
    super();
    this.failedLogos = new Set();
    this.content.addEventListener(
      "error",
      (event) => {
        const image = event.target as HTMLImageElement;
        if (image?.matches?.("img.team-logo")) {
          this.failedLogos.add(image.src);
          image.remove();
        }
      },
      true,
    );
  }

  logoURL(value) {
    if (typeof value !== "string") return null;
    try {
      const url = new URL(value);
      if (
        url.origin !== "https://a.espncdn.com" ||
        url.username ||
        url.password ||
        !/^\/(?:i\/teamlogos\/|guid\/)/.test(url.pathname) ||
        !/\.png$/i.test(url.pathname)
      )
        return null;
      url.search = "";
      url.hash = "";
      return this.failedLogos.has(url.href) ? null : url.href;
    } catch {
      return null;
    }
  }

  teamMark(team: TeamMark) {
    const logo = this.logoURL(team.logo);
    if (!logo) return '<span class="team-mark">' + html(team.abbr) + "</span>";
    return (
      '<span class="team-mark" role="img" aria-label="' +
      html(team.name || team.abbr) +
      '">' +
      '<img class="team-logo" width="16" height="16" src="' +
      html(logo) +
      '" alt="" referrerpolicy="no-referrer">' +
      '<span class="team-mark-abbr" aria-hidden="true">' +
      html(team.abbr) +
      "</span></span>"
    );
  }

  game(): TeamGame {
    const state = entityId(this.cfg?.entity, "sensor")
      ? this.entity(this.cfg.entity)
      : null;
    const a = state?.attributes ?? {};
    const title =
      this.cfg?.title ||
      a.team_name ||
      a.team_abbr ||
      translate(this.locale, "scoreboard.title");
    const fallback = (subtitle) => ({
      title,
      subtitle,
      matchup: "",
      when: "",
      venue: "",
      network: "",
    });
    if (!this.cfg?.entity)
      return fallback(translate(this.locale, "scoreboard.choose"));
    if (unavailable(state?.state))
      return fallback(translate(this.locale, "scoreboard.unavailable"));
    if (state.state === "NOT_FOUND") {
      const message = String(a.api_message ?? "");
      return fallback(
        /error|failed|timeout|exception|invalid|unavailable|unable|connection|non-?200/i.test(
          message,
        )
          ? translate(this.locale, "scoreboard.unavailable")
          : translate(this.locale, "scoreboard.noGame"),
      );
    }
    if (state.state === "BYE")
      return fallback(translate(this.locale, "scoreboard.bye"));
    const id = state.state;
    if (!["PRE", "IN", "POST"].includes(id))
      return fallback(translate(this.locale, "scoreboard.unavailable"));

    const role = (value: unknown) =>
      value === "home" ? "Home" : value === "away" ? "Away" : undefined;
    const opposite = (value?: "Home" | "Away") =>
      value === "Home" ? "Away" : value === "Away" ? "Home" : undefined;
    const trackedRole = role(a.team_homeaway);
    const opponentRole = role(a.opponent_homeaway);
    // Never invent venue roles when both feeds are absent or contradict each other.
    const consistent = !(
      trackedRole &&
      opponentRole &&
      trackedRole === opponentRole
    );
    const tracked = consistent
      ? (trackedRole ?? opposite(opponentRole))
      : undefined;
    const opponent = consistent
      ? (opponentRole ?? opposite(trackedRole))
      : undefined;
    const separator = tracked && opponent ? "@" : "vs";
    const teams: TeamMark[] =
      a.team_abbr && a.opponent_abbr
        ? [
            {
              abbr: a.team_abbr,
              name: a.team_long_name || a.team_name,
              logo: a.team_logo,
              role: tracked,
              score: a.team_score,
              shots: a.team_shots_on_target,
              palette: a.team_colors,
            },
            {
              abbr: a.opponent_abbr,
              name: a.opponent_long_name || a.opponent_name,
              logo: a.opponent_logo,
              role: opponent,
              score: a.opponent_score,
              shots: a.opponent_shots_on_target,
              palette: a.opponent_colors,
            },
          ]
        : [];
    if (tracked === "Home") teams.reverse();
    const matchup = teams.length
      ? teams.map((team) => team.abbr).join(" " + separator + " ")
      : a.event_name || title;
    const date = a.date ? new Date(a.date) : null;
    const validDate = date && Number.isFinite(date.getTime());
    let shortTime = "";
    let when = "";
    if (validDate) {
      const hour = localDate(
        date,
        this.timezone,
        { hour: "numeric", minute: "2-digit", ...hourFormat(this.hass) },
        this.locale,
      );
      shortTime =
        localDate(date, this.timezone, { weekday: "short" }, this.locale) +
        " " +
        hour.replace(/:00(?=\s|$)/, "");
      when = localDate(
        date,
        this.timezone,
        {
          weekday: "long",
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
          ...hourFormat(this.hass),
        },
        this.locale,
      );
    }
    const hasScore = (value) =>
      (typeof value === "number" || typeof value === "string") &&
      String(value).trim() !== "" &&
      Number.isFinite(Number(value));
    const score =
      (id === "IN" || id === "POST") &&
      teams.length === 2 &&
      teams.every((team) => hasScore(team.score))
        ? teams.map((team) => team.score).join("–")
        : "";
    const clockText =
      id === "IN" && typeof a.clock === "string" ? a.clock.trim() : "";
    const quarter = Number(a.quarter);
    const clock =
      !clockText ||
      /^(?:[-—]|n\/a|none|null|unknown|unavailable)$/i.test(clockText)
        ? ""
        : a.sport === "hockey" &&
            /^[0-9]{1,2}:[0-9]{2}$/.test(clockText) &&
            Number.isInteger(quarter) &&
            quarter > 0
          ? ([
              "",
              translate(this.locale, "scoreboard.first"),
              translate(this.locale, "scoreboard.second"),
              translate(this.locale, "scoreboard.third"),
            ][quarter] || (quarter === 4 ? "OT" : quarter - 3 + "OT")) +
            " " +
            clockText
          : clockText;
    const label = id === "IN" ? "Live" : id === "POST" ? "Final" : "Upcoming";
    const subtitle =
      id === "PRE"
        ? shortTime || translate(this.locale, "scoreboard.timeTbd")
        : localizedGameLabel(this, label) + (score ? " · " + score : "");
    return {
      title: matchup,
      subtitle,
      matchup,
      when,
      score,
      clock,
      label,
      venue: a.venue,
      network: a.tv_network,
      teams,
      separator,
    };
  }

  render() {
    const game = this.game();
    const sport = this.entity(this.cfg.entity)?.attributes?.sport;
    const glyph =
      {
        hockey: "hockey-puck",
        football: "football",
        basketball: "basketball",
        baseball: "baseball",
        soccer: "soccer",
      }[sport] || "scoreboard-outline";
    const titleVisual = game.teams?.some((t) => this.logoURL(t.logo))
      ? '<span class="team-matchup">' +
        game.teams
          .map((t) => this.teamMark(t))
          .join("<span>" + html(game.separator) + "</span>") +
        "</span>"
      : null;
    const attributes = this.entity(this.cfg.entity)?.attributes ?? {};
    const status = liveStatusLabel(this, game, attributes);
    const subtitle = [
      game.subtitle,
      game.clock,
      localizedClockLabel(this, status),
    ]
      .filter(Boolean)
      .join(" · ");
    return this.homeStatusPill("team-tracker", {
      title: game.title,
      titleVisual,
      subtitle,
      disabled: this.cfg.show_details === false || game.teams?.length !== 2,
      glyph: '<ha-icon icon="mdi:' + glyph + '"></ha-icon>',
    });
  }

  activate(action) {
    if (
      action === "team-tracker" &&
      this.cfg.presentation !== "details" &&
      this.cfg.show_details !== false &&
      entityId(this.cfg?.entity, "sensor") &&
      this.game().teams?.length === 2
    )
      this.open(action);
  }

  details() {
    const g = this.game();
    const modal = hockeyDetails(this, g);
    if (modal) {
      if (!this.scoreboardDetailsStyled) {
        shadowStyles(this.shadowRoot, [hockeyStylesheet]);
        this.scoreboardDetailsStyled = true;
        this.dialog.addEventListener(
          "error",
          (event) => {
            const image = event.target as HTMLImageElement;
            if (image?.matches?.("img.team-logo")) {
              this.failedLogos.add(image.src);
              image.remove();
            }
          },
          true,
        );
      }
      return modal;
    }
    const status = [localizedGameLabel(this, g.label), g.score, g.clock]
      .filter(Boolean)
      .join(" · ");
    const rows = [
      [null, status || g.subtitle],
      [translate(this.locale, "scoreboard.start"), g.when],
      [translate(this.locale, "scoreboard.venue"), g.venue],
      [translate(this.locale, "scoreboard.watch"), g.network],
    ];
    return {
      title: g.matchup || g.title,
      focusHeading: true,
      body: rows
        .filter(([, v]) => v)
        .map(
          ([k, v]) =>
            "<p>" +
            (k ? "<strong>" + html(k) + ":</strong> " : "") +
            html(v) +
            "</p>",
        )
        .join(""),
    };
  }
}
