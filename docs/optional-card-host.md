# Optional child cards

This is an internal host, not a card type or public YAML option. A later change must select the parent and slot names, provide the editor/YAML contract, and test the installed dashboard. Existing Harborline cards do not use or require it.

- Create one `ChildCardHost` per dedicated slot. The parent owns its layout and explicitly allowlists `tile`, `button`, or compatible preinstalled `custom:*` types. Use a noninteractive container outside the parent's action target; an interactive child must take its own keyboard focus without triggering a parent action.
- Pass plain Lovelace config, not HTML or code. Pass new config only when it changes, forward each new `hass`, and `clear()` on disconnect. Empty, unavailable, or superseded children are not mounted; the parent may keep the slot empty or show its own generic hint.
- Home Assistant creates the child and applies its configuration. Do not override its actions or wrap them in another click handler. Before allowing an interactive child, review supported entities, features, and confirmation behavior. A type allowlist is not a security sandbox for arbitrary third-party card configuration. Configure only trusted resources already installed in Home Assistant.
- No cards, scripts, or dependencies are installed by the host. Harborline cards cannot be nested through this helper. Lazy built-ins, arbitrary custom-card types and editors are outside this initial helper's contract.

References: [Home Assistant card helpers](https://contributors.home-assistant.io/frontend/custom-ui/card/#card-helpers), [card editor and picker](https://contributors.home-assistant.io/frontend/custom-ui/card-editor/), [frontend card factory](https://github.com/home-assistant/frontend/blob/dev/src/panels/lovelace/create-element/create-card-element.ts).
