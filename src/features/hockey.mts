import { translate, formatNumber } from "../localization/locale.mjs";
import {
  choice,
  entity,
  flag,
  form,
  mapRows,
  normalizedEditor,
  section,
  teamColorFields,
  text,
} from "../ui/editor-schema.mjs";
import { escapeHtml as html } from "../ui/markup.mjs";
import { renderCardShell } from "../ui/chrome.mjs";
import {
  compactWidthField,
  compactWidthHelper,
} from "../ui/responsive-presentation.mjs";
/* Desktop Team Tracker shares the mobile pill's data, logo validation and details dialog. */
import { HarborlineTeamPresentation as TeamPresentation } from "./team-tracker-base.mjs";
import {
  board,
  channels,
  hockeyStylesheet,
  hockeyDetails,
  liveStatus,
} from "./hockey-presentation.mjs";
class HarborlineTeamScoreboard extends TeamPresentation {
  static stylesheet = hockeyStylesheet;
  static extraStylesheets = [TeamPresentation.stylesheet];

  protected get responsivePresentation() {
    return (
      this.cfg?.presentation === "auto" &&
      typeof this.cfg?.compact !== "boolean"
    );
  }

  static cardSurface = true;
  static rows = 3;
  static getStubConfig() {
    return { entity: "", presentation: "card" };
  }
  static getEditorAdapters() {
    return [mapRows(["color_overrides"], "abbreviation", "color")];
  }
  static getConfigElement() {
    return normalizedEditor(
      (config) => this.getConfigForm(config),
      this.getEditorAdapters(),
    );
  }
  static getConfigForm(config: Record<string, unknown> = {}) {
    const presentation = config.presentation ?? "card";
    return form(
      [
        entity("entity", ["sensor"], true),
        text("title"),
        choice("presentation", [
          { value: "card", label: "Full scoreboard" },
          { value: "pill", label: "Pill" },
          { value: "auto", label: "Auto (allocated width)" },
          { value: "details", label: "Embedded game details" },
        ]),
        ...(presentation !== "details"
          ? [
              section(
                "display_options",
                "Display options",
                [
                  flag("show_details", true),
                  ...(presentation === "auto" ? [compactWidthField()] : []),
                  flag("start_row"),
                ],
                true,
              ),
            ]
          : []),
        section("appearance", "Team colors", teamColorFields(), true),
      ],
      {
        entity: "Team Tracker sensor",
        compact_max_width: "Compact maximum width (px)",
        title: "Title (optional)",
        show_details: "Show game details action",
        start_row: "Start a new Home Assistant Sections row",
        team_colors: "Use team colors",
        color_overrides: "Override team colors",
      },
      {
        entity:
          "Select a Team Tracker sensor with team_abbr, opponent_abbr and game status attributes. Harborline does not install the feed.",
        title: "Defaults to Team Tracker or the tracked team name in a pill.",
        presentation:
          "Full scoreboard is the default. Auto adapts to allocated width; Embedded game details belongs inside an existing drawer.",
        compact_max_width: compactWidthHelper,
        start_row: "Only applies to Home Assistant Sections layouts.",
      },
    );
  }
  getCardSize() {
    return this.cfg?.presentation === "pill" ||
      (this.cfg?.presentation === "auto" && this.compact)
      ? 1
      : super.getCardSize();
  }
  render() {
    if (
      this.cfg.presentation === "pill" ||
      (this.cfg.presentation === "auto" && this.compact)
    )
      return super.render();
    const g = this.game(),
      title = this.cfg.title || translate(this.locale, "scoreboard.title");
    // A configured generic drawer owns the outer title and close action.
    // Reuse the original details body verbatim, rather than rendering a second
    // card with its own disclosure or duplicating sport-specific markup.
    if (this.cfg.presentation === "details") {
      const details = hockeyDetails(this, g);
      if (details) return details.body;
      liveStatus(this, g, {});
      return (
        '<p class="scoreboard-empty" role="status">' +
        html([g.matchup, g.subtitle].filter(Boolean).join(" · ")) +
        "</p>"
      );
    }
    const active = g.teams?.length === 2;
    const clickable = active && this.cfg.show_details !== false;
    const hdr = this.cardHeader({
      title,
      kind: "eyebrow",
      action: clickable ? "team-tracker" : null,
      actionLabel: translate(this.locale, "scoreboard.openDetails"),
    });
    if (!active) {
      liveStatus(this, g, {});
      return renderCardShell(
        { className: "card scoreboard", label: title, header: hdr },
        '<p class="scoreboard-empty">' +
          html([g.matchup, g.subtitle].filter(Boolean).join(" · ")) +
          "</p>",
      );
    }
    const tv = channels(g),
      footer = [
        g.venue,
        tv.length === 1
          ? tv[0]
          : tv.length
            ? translate(this.locale, "scoreboard.more", {
                name: tv[0],
                count: formatNumber(this.locale, tv.length - 1),
              })
            : "",
      ]
        .filter(Boolean)
        .map(html)
        .join(" · ");
    return renderCardShell(
      {
        className: "card scoreboard",
        label: title,
        header: hdr,
        activation: clickable ? "card" : "button",
      },
      board(this, g) +
        (footer ? '<div class="scoreboard-footer">' + footer + "</div>" : ""),
    );
  }
}
const tag = "harborline-team-scoreboard";
if (!customElements.get(tag))
  customElements.define(tag, HarborlineTeamScoreboard);
window.customCards ??= [];
if (!window.customCards.some((c) => c.type === tag))
  window.customCards.push({
    type: tag,
    name: "Harborline Team Scoreboard",
    description:
      "Game score, schedule, team accents, and embeddable game details.",
    preview: true,
  });
export type { HarborlineTeamScoreboard };
