import { isEntityId as entityId } from "../entity-id.mjs";
import { registerSecurityCard } from "../features/home-security.mjs";
import { HarborlineCard } from "../ui/lovelace-card.mjs";
import { escapeHtml as html } from "../ui/markup.mjs";

registerSecurityCard({ Base: HarborlineCard, html, entityId });
