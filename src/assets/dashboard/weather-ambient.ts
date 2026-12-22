/* Reusable decorative SVG generator. No network, HA entity names, or inline CSS. */
const states = Object.freeze({
  sunny: ["clear", "Clear skies", "Dry for the next few hours."],
  "clear-night": ["clear", "Clear skies", "Dry for the next few hours."],
  partlycloudy: [
    "partial",
    "Partly cloudy",
    "Clouds drift through from time to time.",
  ],
  cloudy: ["overcast", "Cloudy", "Cloud cover holds for now."],
  fog: ["fog", "Fog", "Visibility stays reduced for now."],
  windy: ["wind", "Windy", "Gusts continue over the next few hours."],
  "windy-variant": [
    "wind-cloud",
    "Windy & cloudy",
    "Clouds and gusts stick around.",
  ],
  rainy: ["rain", "Rain", "Showers continue for a while."],
  pouring: [
    "heavy-rain",
    "Heavy rain",
    "Steadier rain through the next few hours.",
  ],
  lightning: ["storm", "Thunderstorms", "Storms are possible nearby."],
  "lightning-rainy": [
    "storm-rain",
    "Thunderstorms & rain",
    "Rain continues with a chance of thunder.",
  ],
  hail: ["hail", "Hail", "Wintry pellets are shown as sample data."],
  snowy: ["snow", "Snow", "Snow showers linger."],
  "snowy-rainy": ["mix", "Wintry mix", "Rain and snow may mix for a while."],
  exceptional: [
    "exceptional",
    "Unusual conditions",
    "Check Weather details for more information.",
  ],
});
const sun =
  '<g class="sky"><circle cx="216" cy="57" r="22"/><circle class="sun-halo" cx="216" cy="57" r="33"/><path d="M216 13v7m0 74v7m-44-44h7m74 0h7m-76-32 5 5m54 54 5 5m0-64-5 5m-54 54-5 5"/></g>';
const moon =
  '<g class="sky"><path d="M215 27c-17 1-30 16-29 33 1 18 16 31 33 30 9-.5 16-4 21-10-18 3-34-10-35-27-.5-10 3-20 10-26Z" transform="translate(7 -1)"/><path class="stars" d="M248 44v9m-4.5-4.5h9M270 69v6m-3-3h6M181 41h1m74 41h1m-22-59h1"/></g>';
const clouds =
  '<path d="M125 116h105a15 15 0 0 0-2-30c-6-15-25-21-39-11a28 28 0 0 0-40 13 15 15 0 1 0-24 28Z"/><path d="M156 137h101a12 12 0 0 0-2-24m-156 1h14"/>';
const distantCloud =
  '<path d="M223 61h42a6 6 0 0 0 1-12 9 9 0 0 0-15-3 10 10 0 0 0-16 2 7 7 0 1 0-12 13Z"/>';
const fogBack =
  '<path d="M87 70c34-5 65 4 95 2s56-10 87-6M105 108c44-6 60 5 101 1s59-5 83-3M99 146c42-9 59 2 97 1s61-7 87-3"/>';
const fogFront =
  '<path d="M112 89c32-5 53 3 90 0s57-7 87-3M118 127c26-4 60 0 87-2s43-4 72-2"/>';
const wind = [
  "M102 104c42 3 52-15 91-15 20 0 39 6 56 2 8-2 11-11 4-14-5-2-9 1-10 5",
  "M117 126c49 5 84-14 120-13 29 1 42-1 51-8",
  "M151 149c30-2 54-11 90-8 16 2 30 0 38-6",
  "M192 65c23-1 43-10 65-7 11 1 19-2 22-8",
];
const storm =
  '<path class="stormbolt" d="M258 64l-10 23h9l-5 17 18-25h-10l7-15Z"/>';
const unusual =
  '<g class="exceptional"><path d="M247 44l43 39-43 39-43-39Z"/><path d="M247 66v22m0 10v1"/></g>';
const group = (cls, body) => `<g class="${cls}">${body}</g>`;
function flake(x: number, y: number) {
  return `<path class="flake" d="M${x - 3} ${y}h6m-4.5-2.6 3 5.2m0-5.2-3 5.2"/>`;
}
function scattered(i: number, seed: number) {
  const n = Math.imul(i + 1 + seed * 137, 111992321) ^ 0x9e3779b9;
  return ((Math.imul(n ^ (n >>> 15), 0x2c1b3c6d) >>> 0) % 4093) / 4093;
}
function drops(kind: string, count: number, offset: number) {
  return Array.from({ length: count }, (_, i) => {
    const x = 95 + Math.round(scattered(i, offset + 1) * 210),
      y = 15 + Math.round(scattered(i, offset + 17) * 149);
    if (kind === "snow")
      return i % 4
        ? `<circle class="pellet snow-dot" cx="${x}" cy="${y}" r="${i % 3 === 0 ? 1.65 : 1.05}"/>`
        : flake(x, y);
    if (kind === "hail")
      return `<circle class="pellet hail-dot" cx="${x}" cy="${y}" r="${i % 3 === 0 ? 2.15 : 1.55}"/>`;
    const len = (kind === "heavy" ? 16 : 8) + (i % 7);
    return `<path d="M${x} ${y}l-${Math.round(len * 0.3)} ${len}"/>`;
  }).join("");
}
function mixedMarks() {
  const lanes = [102, 136, 170, 204, 238, 272, 302];
  const rain = lanes
    .map((x, i) => {
      const y = 40 + ((i * 23) % 80);
      return `<path d="M${x} ${y}l-4 12M${x} ${y + 36}l-4 11"/>`;
    })
    .join("");
  const snow = lanes
    .slice(0, -1)
    .map((x, i) => {
      const xx = x + 18,
        y = 47 + ((i * 31) % 70);
      return (
        flake(xx, y) +
        `<circle class="pellet snow-dot" cx="${xx}" cy="${y + 36}" r="1.45"/>`
      );
    })
    .join("");
  return group("mix-rain", rain) + group("mix-snow", snow);
}
interface AtmosphereOptions {
  night?: boolean;
  windLevel?: string;
  rainLevel?: string;
}
function atmosphere(
  state: string,
  {
    night = false,
    windLevel = "normal",
    rainLevel = "normal",
  }: AtmosphereOptions = {},
) {
  const kind = state === "clear-breeze" ? "wind" : states[state]?.[0];
  if (!kind) return "";
  const celestial = night ? moon : sun;
  const heavy =
    kind === "heavy-rain" || (kind === "rain" && rainLevel === "strong");
  const rainCss = heavy ? "rain heavy" : "rain";
  const rain = (n = heavy ? 22 : 10) =>
    group(rainCss, drops(heavy ? "heavy" : "rain", n, 0)) +
    group(
      rainCss + " second",
      drops(heavy ? "heavy" : "rain", Math.ceil(n * 0.62), 9),
    );
  const windLayer = group(
    "wind-strokes " + (windLevel === "strong" ? "strong" : ""),
    wind
      .slice(0, windLevel === "strong" && kind !== "wind-cloud" ? 4 : 3)
      .map((p) => `<path pathLength="100" d="${p}"/>`)
      .join(""),
  );
  const elements = {
    clear: () => celestial,
    partial: () =>
      '<g transform="translate(-14 -9) scale(.8)">' +
      celestial +
      "</g>" +
      group("distant-cloud", distantCloud) +
      group("clouds", clouds),
    overcast: () =>
      group("distant-cloud", distantCloud) +
      group(
        "clouds overcast",
        clouds + '<path d="M117 75h35m109 28h27m-78 42h64"/>',
      ),
    fog: () => group("fog-back", fogBack) + group("fog-front", fogFront),
    wind: () => celestial + windLayer,
    "wind-cloud": () => group("clouds", clouds) + windLayer,
    rain: () => rain(),
    "heavy-rain": () => rain(),
    storm: () => group("clouds", clouds) + storm,
    "storm-rain": () => group("clouds", clouds) + storm + rain(14),
    hail: () =>
      group("hail", drops("hail", 21, 0)) +
      group("hail second", drops("hail", 13, 6)),
    snow: () =>
      group("snow", drops("snow", 19, 0)) +
      group("snow second", drops("snow", 12, 5)),
    mix: mixedMarks,
    exceptional: () => unusual,
  };
  const scene = "88 0 222 178";
  // SVG clips at its viewport before the surrounding card ever sees it. Keep
  // the full painted figure (stroke, scale and travel) inside its scene at any
  // card width. These coordinates belong to the drawing, not to a card layout.
  const skyFrame = "83 -25 238 178";
  const partlyCloudyFrame = "88 -14 222 178";
  const fogFrame = "61 0 264 178";
  const layer = (body: string, viewBox: string, fit: string) =>
    `<svg viewBox="${viewBox}" preserveAspectRatio="${fit}">${body}</svg>`;
  const figure = (body: string, frame = scene) =>
    layer(body, frame, "xMidYMid meet");
  // Only edge-to-edge precipitation is meant to bleed and be clipped.
  const field = (body: string) => layer(body, scene, "xMidYMid slice");

  let layers;
  if (kind === "wind" || kind === "wind-cloud") {
    const backdrop =
      kind === "wind"
        ? figure(
            '<g transform="translate(29 0) scale(.73)">' + celestial + "</g>",
            skyFrame,
          )
        : figure(
            '<g transform="translate(32 -36) scale(.77)">' +
              group("clouds", clouds) +
              "</g>",
          );
    layers =
      backdrop +
      layer(
        '<g transform="translate(0 25) scale(1 .85)">' + windLayer + "</g>",
        scene,
        "none",
      );
  } else if (kind === "storm-rain") {
    layers =
      figure(
        '<g transform="translate(20 3) scale(.89)">' +
          group("clouds", clouds) +
          storm +
          "</g>",
      ) + field(rain(11));
  } else if (["rain", "heavy-rain", "hail", "snow", "mix"].includes(kind)) {
    layers = field(elements[kind]());
  } else {
    const frame =
      kind === "clear"
        ? skyFrame
        : kind === "partial"
          ? partlyCloudyFrame
          : kind === "fog"
            ? fogFrame
            : scene;
    layers = figure(elements[kind](), frame);
  }
  return `<div class="atmosphere" data-effect="${kind}" aria-hidden="true">${layers}</div>`;
}
export { atmosphere };
