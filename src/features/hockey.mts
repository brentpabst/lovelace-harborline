import {
  entity,
  flag,
  form,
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
import { NavyTeamTracker as TeamTracker } from "./team-tracker-base.mjs";
import {
  board,
  channels,
  hockeyStylesheet,
  liveStatus,
} from "./hockey-presentation.mjs";
class NavyTeamScoreboard extends TeamTracker {
  static stylesheet = hockeyStylesheet;
  static extraStylesheets = [TeamTracker.stylesheet];

  protected get responsivePresentation() {
    return (
      this.cfg?.presentation === "auto" &&
      typeof this.cfg?.compact !== "boolean"
    );
  }

  static cardSurface = true;
  static rows = 3;
  static getStubConfig() {
    return { entity: "" };
  }
  static getConfigForm() {
    return form(
      [
        text("title"),
        entity("entity", ["sensor"], true),
        flag("show_details", true),
        compactWidthField(),
        ...teamColorFields(),
      ],
      {
        entity: "Team Tracker sensor",
        compact_max_width: "Compact maximum width (px)",
      },
      { compact_max_width: compactWidthHelper },
    );
  }
  render() {
    // Preserve disabled details in both presentations.
    if (
      this.cfg.presentation === "auto" &&
      this.compact &&
      this.cfg.show_details !== false
    )
      return super.render();
    const g = this.game(),
      title = this.cfg.title || "Team Tracker";
    const active = g.teams?.length === 2;
    const clickable = active && this.cfg.show_details !== false;
    const hdr = this.cardHeader({
      title,
      kind: "eyebrow",
      action: clickable ? "team-tracker" : null,
      actionLabel: "Open game details",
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
            ? tv[0] + " + " + (tv.length - 1) + " more"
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
const tag = "harborline-ui-home-team-scoreboard";
if (!customElements.get(tag)) customElements.define(tag, NavyTeamScoreboard);
window.customCards ??= [];
if (!window.customCards.some((c) => c.type === tag))
  window.customCards.push({
    type: tag,
    name: "Navy Home · Team Tracker scoreboard",
    description: "Desktop game score, schedule, and team accents.",
    preview: true,
  });
export type { NavyTeamScoreboard };
