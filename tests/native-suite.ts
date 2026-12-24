/** Distinct, exhaustive native verification groups. All remains the local/release default. */
import assert from "node:assert/strict";

export const nativeShards = [
  "phone-tablet",
  "desktop",
  "gallery",
  "editors",
] as const;
type NativeShard = (typeof nativeShards)[number];
export type NativeSuite = NativeShard | "all";
type Palette = "dark" | "light";

export function nativeSuite(value?: string): NativeSuite {
  const selected = value ?? "all";
  assert(
    selected === "all" || nativeShards.includes(selected as NativeShard),
    "Unknown native suite: " + selected,
  );
  return selected as NativeSuite;
}

export function nativeProfiles(
  suite: NativeSuite,
  composition: boolean,
): (readonly [number, Palette])[] {
  const widths = [390, 768, 1366, ...(composition ? [1024, 1920] : [])];
  const selected = widths.filter(
    (width) =>
      suite === "all" ||
      (suite === "phone-tablet" && width <= 768) ||
      (suite === "desktop" && width > 768),
  );
  return selected.flatMap((width) =>
    (["dark", "light"] as const).map((palette) => [width, palette] as const),
  );
}

export const runsEditors = (suite: NativeSuite) =>
  suite === "all" || suite === "editors";
export const runsBrowser = (suite: NativeSuite) => suite !== "editors";
export const runsGallery = (suite: NativeSuite) =>
  suite === "all" || suite === "gallery";
