/** Distinct, exhaustive native verification groups. All remains the local/release default. */
import assert from "node:assert/strict";

export const deviceShards = ["device-even", "device-odd"] as const;
export const nativeShards = [
  "phone-tablet",
  "desktop",
  "gallery",
  "editors",
  ...deviceShards,
] as const;
export const demoShards = ["dashboard", "editors", ...deviceShards] as const;
type NativeShard = (typeof nativeShards)[number];
export type NativeSuite = NativeShard | "all" | "dashboard";
type Palette = "dark" | "light";

export function nativeSuite(value?: string): NativeSuite {
  const selected = value ?? "all";
  assert(
    selected === "all" ||
      selected === "dashboard" ||
      nativeShards.includes(selected as NativeShard),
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
      suite === "dashboard" ||
      (suite === "phone-tablet" && width <= 768) ||
      (suite === "desktop" && width > 768),
  );
  return selected.flatMap((width) =>
    (["dark", "light"] as const).map((palette) => [width, palette] as const),
  );
}

export const runsEditors = (suite: NativeSuite) =>
  suite === "all" || suite === "editors";
export const isDeviceShard = (suite: NativeSuite) =>
  deviceShards.some((shard) => shard === suite);
export const runsDevices = (suite: NativeSuite) =>
  suite === "all" || isDeviceShard(suite);
export const runsBrowser = (suite: NativeSuite) =>
  suite !== "editors" && !isDeviceShard(suite);
export function selectDeviceCases<T>(suite: NativeSuite, cases: readonly T[]) {
  assert(runsDevices(suite), "Device editor called outside its suite");
  const indexed = cases.map((item, index) => ({ item, index }));
  const selected = indexed.filter(
    ({ index }) =>
      suite === "all" || index % 2 === (suite === "device-even" ? 0 : 1),
  );
  assert(selected.length, "Empty device editor shard");
  return selected;
}
export const runsGallery = (suite: NativeSuite) =>
  suite === "all" || suite === "gallery";
