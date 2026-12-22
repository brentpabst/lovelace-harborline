import { form, headingClockFields, text } from "../ui/editor-schema.mjs";
// Bounded compatibility adapter for existing Home and Live Heading YAML.
import { PageHeadingSurface } from "../ui/page-heading.mjs";
import type { HeadingClockConfig } from "../ui/page-heading-clock.mjs";

class NavyLiveHeading extends PageHeadingSurface {
  protected resolveHeadingTitle(title?: string): string {
    return title || "Home";
  }

  setConfig(config: HeadingClockConfig & { title?: string }) {
    super.setConfig({
      title: config.title,
      clock: {
        greeting: config.greeting !== false,
        eyebrow: config.eyebrow,
        sun_entity: config.sun_entity,
        quote_entity: config.quote_entity,
        quote_attribute: config.quote_attribute,
        author_attribute: config.author_attribute,
      },
    });
  }

  static getConfigForm() {
    return form([text("title"), ...headingClockFields(true)]);
  }
  static getStubConfig() {
    return { title: "Home", eyebrow: "Household overview" };
  }
}

if (!customElements.get("harborline-ui-live-heading"))
  customElements.define("harborline-ui-live-heading", NavyLiveHeading);

window.customCards ??= [];
if (
  !window.customCards.some(({ type }) => type === "harborline-ui-live-heading")
)
  window.customCards.push({
    type: "harborline-ui-live-heading",
    name: "Navy Home · Live Heading",
    description:
      "Heading, optional quote and a live clock in Home Assistant’s timezone.",
    preview: false,
  });
