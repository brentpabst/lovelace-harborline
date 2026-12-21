import { escapeHtml as html } from "../ui/markup.mjs";
import { renderCardShell } from "../ui/chrome.mjs";
/* Desktop Team Tracker shares the mobile pill's data, logo validation and details dialog. */
await customElements.whenDefined("harborline-ui-home-team-tracker");
const TeamTracker = customElements.get(
  "harborline-ui-home-team-tracker",
) as typeof import("./home.mjs").NavyTeamTracker;
const hex = (value) =>
  typeof value === "string" && /^#(?:[a-f0-9]{3}|[a-f0-9]{6})$/i.test(value);
const chroma = (value) => {
  let rgb = value.slice(1);
  if (rgb.length === 3) rgb = [...rgb].map((c) => c + c).join("");
  const nums = [0, 2, 4].map((i) => parseInt(rgb.slice(i, i + 2), 16));
  return Math.max(...nums) - Math.min(...nums);
};
function colorFor(owner, team, palette) {
  if (owner.cfg.team_colors === false) return null;
  const override = owner.cfg.color_overrides?.[team.abbr];
  if (hex(override)) return override;
  const colors = Array.isArray(palette) ? palette.filter(hex) : [];
  return colors.find((c) => chroma(c) > 24) || null;
}
function teamPanel(owner, team, score, color, role) {
  const logo = owner.logoURL(team.logo);
  const rail = color
    ? '<svg width="3" height="100" class="scoreboard-accent" viewBox="0 0 3 100" preserveAspectRatio="none" aria-hidden="true"><rect width="3" height="100" fill="' +
      html(color) +
      '" rx="1"/></svg>'
    : "";
  const wash = color
    ? '<svg width="100%" height="130" class="scoreboard-art" viewBox="0 0 160 130" preserveAspectRatio="none" aria-hidden="true">' +
      '<path class="scoreboard-color-field" fill="' +
      html(color) +
      '" d="M0 0H160V53C127 46 108 60 87 74C62 92 40 105 0 105Z"/>' +
      '<path class="scoreboard-color-band" fill="' +
      html(color) +
      '" d="M0 78C61 78 94 20 160 27V36C99 29 65 87 0 87Z"/>' +
      '<path class="scoreboard-color-rule" stroke="' +
      html(color) +
      '" d="M0 91C66 91 98 33 160 40M0 106C65 105 102 47 160 54"/></svg>'
    : "";
  const image = logo
    ? '<img class="team-logo" width="54" height="54" src="' +
      html(logo) +
      '" alt="" referrerpolicy="no-referrer">'
    : "";
  const watermark = logo
    ? '<img class="team-logo scoreboard-watermark" width="96" height="96" src="' +
      html(logo) +
      '" alt="" aria-hidden="true" referrerpolicy="no-referrer">'
    : "";
  return (
    '<div class="scoreboard-side">' +
    wash +
    watermark +
    rail +
    (role ? '<span class="scoreboard-role">' + html(role) + "</span>" : "") +
    '<div class="scoreboard-team-logo">' +
    image +
    '<span class="scoreboard-logo-fallback" aria-hidden="true">' +
    html(team.abbr) +
    "</span></div>" +
    '<div class="scoreboard-team-name"><strong>' +
    html(team.name || team.abbr) +
    "</strong>" +
    (team.name && team.abbr !== team.name
      ? "<small>" + html(team.abbr) + "</small>"
      : "") +
    "</div>" +
    (score !== undefined
      ? '<strong class="scoreboard-score" aria-label="' +
        html(team.abbr + " " + score) +
        '">' +
        html(score) +
        "</strong>"
      : "") +
    "</div>"
  );
}
const snapshots = new WeakMap();
const shotCount = (x) =>
  /^[0-9]{1,3}$/.test(String(x ?? "")) ? Number(x) : null;
function liveStatus(owner, g, a) {
  if (g.label !== "Live" || a.sport !== "hockey") {
    clearTimeout(snapshots.get(owner)?.timer);
    snapshots.delete(owner);
    return "";
  }
  const event = String(a.event_id || a.date || g.matchup);
  let s = snapshots.get(owner);
  if (!s || s.event !== event) {
    clearTimeout(s?.timer);
    s = { event };
    snapshots.set(owner, s);
  }
  const now = Date.now();
  const clock = String(a.clock ?? "");
  const m = clock.match(/^(\d{1,2}):([0-5]\d)(?:\s|$)/);
  const seconds = m ? 60 * Number(m[1]) + Number(m[2]) : null;
  const period = Number(a.quarter);
  const play = typeof a.last_play === "string" ? a.last_play.trim() : "";
  const state = owner.entity(owner.cfg.entity);
  const last = Date.parse(String(a.last_update ?? "").replace(" ", "T"));
  const freshness = Number.isFinite(last)
    ? last
    : Date.parse(state?.last_updated ?? "");
  const isFresh =
    Number.isFinite(freshness) &&
    now - freshness < 45_000 &&
    freshness <= now + 5000;
  if (s.clock !== clock || s.period !== period || s.play !== play) {
    const moving =
      seconds !== null &&
      s.seconds != null &&
      period === s.period &&
      seconds < s.seconds;
    if (moving) s.movingUntil = now + 18_000;
    else if (seconds !== s.seconds || period !== s.period) s.movingUntil = 0;
    if (moving && play === s.play && s.seconds !== seconds)
      s.oldStopPlay = play;
    else if (play !== s.play) s.oldStopPlay = "";
    Object.assign(s, { clock, period, seconds, play });
  }
  const breakText =
    /\b(?:intermission|end of (?:the )?(?:(?:first|second|third|1st|2nd|3rd|\d+(?:st|nd|rd|th))\s+)?period|end (?:of )?(?:1st|2nd|3rd))\b/i;
  const timeoutPlay =
    /^(?:(?:team|official|tv|media)\s+)?(?:timeout|time out)(?:\s*[-–:]|\s*$)/i;
  const intermission =
    breakText.test(clock) ||
    ((seconds === 0 || seconds === null) && breakText.test(play));
  const timeout =
    /\b(?:timeout|time out)\b/i.test(clock) ||
    (timeoutPlay.test(play) && play !== s.oldStopPlay);
  const label = !isFresh
    ? ""
    : intermission
      ? "Intermission"
      : timeout
        ? "Paused"
        : s.movingUntil > now
          ? "Running"
          : "";
  const deadline = Math.min(
    freshness + 45_000,
    label === "Running" ? s.movingUntil : Infinity,
  );
  if (label && deadline > now && s.deadline !== deadline) {
    clearTimeout(s.timer);
    s.deadline = deadline;
    s.timer = setTimeout(
      () => {
        s.deadline = undefined;
        if (owner.isConnected) owner.update();
      },
      deadline - now + 15,
    );
  }
  return label
    ? '<span class="scoreboard-clock-state ' +
        (label === "Running" ? "scoreboard-clock-running" : "") +
        '"><span aria-hidden="true"></span>' +
        label +
        "</span>"
    : "";
}
function shotsBar(owner, g, a, colors, { modal = false } = {}) {
  if (
    a.sport !== "hockey" ||
    (g.label !== "Live" && !(modal && g.label === "Final"))
  )
    return "";
  const counts = [
    shotCount(a.team_shots_on_target),
    shotCount(a.opponent_shots_on_target),
  ];
  if (counts.some((c) => c === null)) return "";
  const state = snapshots.get(owner) ?? {};
  const total = counts[0] + counts[1];
  const split = total ? (100 * counts[0]) / total : 50;
  const now = Date.now();
  if (state.shots !== split) {
    state.from = state.shots;
    state.shots = split;
    state.shotTime = now;
  }
  const from = state.from;
  const motion =
    from !== undefined &&
    now - state.shotTime < 650 &&
    !globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ease = (attribute, prev, next) =>
    motion
      ? '<animate attributeName="' +
        attribute +
        '" from="' +
        prev +
        '" to="' +
        next +
        '" dur=".55s" calcMode="spline" keyTimes="0;1" keySplines=".22 .75 .28 1" />'
      : "";
  const [left, right] = g.teams;
  const a11y =
    left.abbr + " " + counts[0] + ", " + right.abbr + " " + counts[1];
  return (
    '<div class="scoreboard-shots" role="group" aria-label="Shots on goal: ' +
    html(a11y) +
    '">' +
    '<div class="scoreboard-shots-label" aria-hidden="true"><strong>' +
    counts[0] +
    "</strong><span>Shots on goal</span><strong>" +
    counts[1] +
    "</strong></div>" +
    '<svg width="100" height="5" viewBox="0 0 100 5" preserveAspectRatio="none" aria-hidden="true">' +
    (total
      ? '<rect width="' +
        split +
        '" height="5" fill="' +
        html(colors[0] || "currentColor") +
        '">' +
        ease("width", from, split) +
        "</rect>" +
        '<rect x="' +
        split +
        '" width="' +
        (100 - split) +
        '" height="5" fill="' +
        html(colors[1] || "currentColor") +
        '">' +
        ease("x", from, split) +
        ease("width", 100 - from, 100 - split) +
        "</rect>"
      : "") +
    "</svg></div>"
  );
}
function board(owner, g, { modal = false } = {}) {
  const a = owner.entity(owner.cfg.entity)?.attributes ?? {};
  const detail = [
    a.league,
    g.label,
    g.label === "Upcoming" ? g.when || g.subtitle : g.clock,
  ]
    .filter(Boolean)
    .join(" · ");
  const scores = g.score ? g.score.split("–") : [];
  const palettes = [a.team_colors, a.opponent_colors];
  const roles =
    a.team_homeaway === "away"
      ? ["Away", "Home"]
      : a.team_homeaway === "home"
        ? ["Home", "Away"]
        : [];
  const colors = g.teams.map((team, i) => colorFor(owner, team, palettes[i]));
  const sides = g.teams.map((team, i) =>
    teamPanel(owner, team, scores[i], colors[i], roles[i]),
  );
  const status = liveStatus(owner, g, a);
  return (
    '<div class="scoreboard-status"><span class="' +
    (g.label === "Live" ? "scoreboard-live" : "") +
    '">' +
    html(detail) +
    "</span>" +
    status +
    "</div>" +
    '<div class="scoreboard-matchup">' +
    sides.join(
      '<span class="scoreboard-versus"><span>' +
        html(g.separator) +
        "</span></span>",
    ) +
    "</div>" +
    shotsBar(owner, g, a, colors, { modal })
  );
}
function channels(g) {
  return typeof g.network === "string"
    ? g.network
        .split("/")
        .map((x) => x.trim())
        .filter(Boolean)
    : [];
}
// TeamTracker supplies names, not stream URLs. Only link verified official destinations.
const watchDestinations = new Map([
  ["espn+", ["https://www.espn.com/watch/", "ESPN watch hub"]],
]);
const watchLink = (label, url, description) =>
  '<a class="scoreboard-watch-link" href="' +
  html(url) +
  '" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" aria-label="' +
  html(label + ": " + description + " (opens in a new tab)") +
  '">' +
  html(label) +
  "</a>";
function watchLinks(g) {
  return channels(g)
    .map((name) => {
      const known = watchDestinations.get(name.toLowerCase());
      return known ? watchLink(name, known[0], known[1]) : html(name);
    })
    .join('<span aria-hidden="true"> · </span>');
}
function espnGameURL(value) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      !["www.espn.com", "espn.com"].includes(url.hostname) ||
      url.username ||
      url.password ||
      url.port
    )
      return null;
    if (
      !/^\/[a-z0-9-]{2,30}\/(?:game|match)\/_\/gameId\/[0-9]{1,16}(?:\/[a-z0-9-]+)?\/?$/i.test(
        url.pathname,
      )
    )
      return null;
    return "https://www.espn.com" + url.pathname;
  } catch {
    return null;
  }
}
class NavyTeamScoreboard extends TeamTracker {
  static stylesheet = "__HARBORLINE_CSS__hockey-01.css__";
  static cardSurface = true;
  static rows = 3;
  static getStubConfig() {
    return { entity: "" };
  }
  static getConfigForm() {
    return {
      schema: [
        { name: "title", selector: { text: {} } },
        {
          name: "entity",
          required: true,
          selector: { entity: { filter: [{ domain: "sensor" }] } },
        },
      ],
      computeLabel: ({ name }: { name: string }) =>
        name === "entity" ? "Team Tracker sensor" : undefined,
      computeHelper: ({ name }: { name: string }) =>
        name === "entity"
          ? "Choose the sensor for the team you want to follow. Optional color and detail settings remain in YAML."
          : undefined,
    };
  }
  static modalFor(owner, g) {
    if (g.teams?.length !== 2) return null;
    const attributes = owner.entity(owner.cfg.entity)?.attributes ?? {};
    const gameURL = espnGameURL(attributes.event_url);
    const last =
      g.label === "Live" && typeof attributes.last_play === "string"
        ? attributes.last_play.trim()
        : "";
    const latest =
      last && !/^(?:[-—]|n\/a|none|null|unknown|unavailable)$/i.test(last)
        ? '<section class="scoreboard-latest"><h3>Latest play</h3><p>' +
          html(last.slice(0, 350)) +
          "</p></section>"
        : "";
    const rows = [
      ["Start", html(g.label === "Upcoming" ? "" : g.when)],
      ["Venue", html(g.venue)],
      ["Watch", watchLinks(g)],
      [
        "Game",
        gameURL
          ? watchLink("Game page on ESPN", gameURL, "scores and game details")
          : "",
      ],
    ];
    const info = rows
      .filter(([, v]) => v)
      .map(([k, v]) => "<div><dt>" + html(k) + "</dt><dd>" + v + "</dd></div>")
      .join("");
    return {
      title: "Game details",
      focusHeading: true,
      body:
        '<section class="scoreboard scoreboard-modal" aria-label="Matchup">' +
        board(owner, g, { modal: true }) +
        latest +
        (info ? '<dl class="scoreboard-info">' + info + "</dl>" : "") +
        "</section>",
    };
  }
  render() {
    const g = this.game(),
      title = this.cfg.title || "Team Tracker";
    const active = g.teams?.length === 2;
    const clickable = active && this.cfg.show_details !== false;
    const hdr = this.cardHeader({
      title,
      kind: "eyebrow",
      action: clickable ? "team-tracker" : null,
      actionLabel: "Open game details",
      wholeCard: clickable,
    });
    if (!active) {
      liveStatus(this, g, {});
      return renderCardShell(
        { className: "card scoreboard", label: title },
        hdr +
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
      { className: "card scoreboard", label: title, opensOnClick: clickable },
      hdr +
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
    preview: false,
  });
export type { NavyTeamScoreboard };
