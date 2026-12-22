import { field, flag, form, text } from "../ui/editor-schema.mjs";
import {
  HarborlineCard as NavyCard,
  registerStandardHomeCard,
} from "../ui/lovelace-card.mjs";

/* A shared-styled Home pill backed by the same HA action as the native shortcut card. */
class NavyAssistPill extends NavyCard {
  static rows = 1;
  static getConfigForm() {
    return form(
      [
        text("title"),
        field("pipeline_id", { assist_pipeline: { include_last_used: true } }),
        flag("start_listening"),
      ],
      { pipeline_id: "Assist pipeline" },
    );
  }
  static getStubConfig() {
    return { pipeline_id: "preferred", start_listening: false };
  }
  render() {
    return this.homeStatusPill("assist", {
      title: this.cfg?.title || "Assist",
      subtitle: "Open Home Assistant Assist",
      glyph: '<ha-icon icon="mdi:microphone"></ha-icon>',
    });
  }
  activate(key) {
    if (key !== "assist") return;
    this.dispatchEvent(
      new CustomEvent("hass-action", {
        bubbles: true,
        composed: true,
        detail: {
          action: "tap",
          config: {
            tap_action: {
              action: "assist",
              pipeline_id: this.cfg.pipeline_id || "preferred",
              start_listening: this.cfg.start_listening === true,
            },
          },
        },
      }),
    );
  }
}

registerStandardHomeCard(
  "assist",
  NavyAssistPill,
  "Assist",
  "Open the native Home Assistant voice assistant.",
);
