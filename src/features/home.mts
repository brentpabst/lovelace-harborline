import { form, text } from "../ui/editor-schema.mjs";
import {
  HarborlineCard as NavyCard,
  registerStandardHomeCard,
} from "../ui/lovelace-card.mjs";
import {
  registerTeamTracker,
  type NavyTeamTracker,
} from "./team-tracker-base.mjs";
import "./calendar.mjs";
import "./assist.mjs";
import "../card-entries/security-summary.mjs";

// A standalone title uses the same card-header CSS as Security and the other panels.
class NavySectionTitle extends NavyCard {
  static rows = 1;
  static getStubConfig() {
    return { title: "Section title" };
  }
  static getConfigForm() {
    return form([text("title"), text("subtitle")]);
  }
  static stylesheet = "__HARBORLINE_CSS__home-02.css__";
  render() {
    if (!this.cfg?.title) return "";
    return this.cardHeader({
      title: this.cfg.title,
      subtitle: this.cfg.subtitle,
    });
  }
}

registerStandardHomeCard(
  "section-title",
  NavySectionTitle,
  "Section title",
  "Reusable title and optional subtitle using the shared card typography.",
);
registerTeamTracker();
export type { NavyCard, NavyTeamTracker };
export type { TeamMark, TeamGame } from "./team-tracker-base.mjs";
