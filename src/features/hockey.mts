import { translate, formatNumber } from "../localization/locale.mjs";
import {
  choice,
  entity,
  flag,
  form,
  mapRows,
  normalizedEditor,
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
    return normalizedEditor(this.getConfigForm(), this.getEditorAdapters());
  }
  static getConfigForm() {
    return form(
      [
        text("title"),
        entity("entity", ["sensor"], true),
        choice("presentation", [
          { value: "card", label: "Full scoreboard" },
          { value: "pill", label: "Pill" },
          { value: "auto", label: "Auto (allocated width)" },
          { value: "details", label: "Embedded game details" },
        ]),
        flag("show_details", true),
        flag("start_row"),
        compactWidthField(),
        ...teamColorFields(),
      ],
      {
        entity: "Team Tracker sensor",
        compact_max_width: "Compact maximum width (px)",
        show_details: "Show details action (card, pill and auto)",
      },
      { compact_max_width: compactWidthHelper },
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
