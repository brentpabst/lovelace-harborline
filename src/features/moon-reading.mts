/*
Moon illumination equations adapted from Vladimir Agafonkin’s SunCalc 1.9.0 (mourner/suncalc).
Copyright (c) 2014, Vladimir Agafonkin
All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are
permitted provided that the following conditions are met:

   1. Redistributions of source code must retain the above copyright notice, this list of
      conditions and the following disclaimer.

   2. Redistributions in binary form must reproduce the above copyright notice, this list
      of conditions and the following disclaimer in the documentation and/or other materials
      provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY
EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE
COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL,
EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION)
HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR
TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
*/
const rad = Math.PI / 180;
const obliquity = rad * 23.4397;
const { sin, cos, tan, asin, atan2, acos } = Math;
const rightAscension = (longitude: number, latitude: number) =>
  atan2(
    sin(longitude) * cos(obliquity) - tan(latitude) * sin(obliquity),
    cos(longitude),
  );
const declination = (longitude: number, latitude: number) =>
  asin(
    sin(latitude) * cos(obliquity) +
      cos(latitude) * sin(obliquity) * sin(longitude),
  );

const names = [
  "New moon",
  "Waxing crescent",
  "First quarter",
  "Waxing gibbous",
  "Full moon",
  "Waning gibbous",
  "Last quarter",
  "Waning crescent",
] as const;
export type MoonReading = {
  name: (typeof names)[number];
  percent: number;
  fraction: number;
  phase: number;
};

/** Approximate geocentric illumination; intentionally not topocentric rise/set times. */
export function moonReading(date: Date): MoonReading | undefined {
  const time = date.valueOf();
  if (!Number.isFinite(time)) return undefined;
  const days = time / 86400000 - 0.5 + 2440588 - 2451545;
  const m = rad * (357.5291 + 0.98560028 * days);
  const solarLongitude =
    m +
    rad * (1.9148 * sin(m) + 0.02 * sin(2 * m) + 0.0003 * sin(3 * m)) +
    rad * 102.9372 +
    Math.PI;
  const lunarAnomaly = rad * (134.963 + 13.064993 * days);
  const lunarLongitude =
    rad * (218.316 + 13.176396 * days + 6.289 * sin(lunarAnomaly));
  const lunarLatitude = rad * 5.128 * sin(rad * (93.272 + 13.22935 * days));
  const lunarDistance = 385001 - 20905 * cos(lunarAnomaly);
  const sunRa = rightAscension(solarLongitude, 0),
    sunDec = declination(solarLongitude, 0);
  const moonRa = rightAscension(lunarLongitude, lunarLatitude),
    moonDec = declination(lunarLongitude, lunarLatitude);
  const separation = acos(
    Math.max(
      -1,
      Math.min(
        1,
        sin(sunDec) * sin(moonDec) +
          cos(sunDec) * cos(moonDec) * cos(sunRa - moonRa),
      ),
    ),
  );
  const incidence = atan2(
    149598000 * sin(separation),
    lunarDistance - 149598000 * cos(separation),
  );
  const angle = atan2(
    cos(sunDec) * sin(sunRa - moonRa),
    sin(sunDec) * cos(moonDec) -
      cos(sunDec) * sin(moonDec) * cos(sunRa - moonRa),
  );
  const fraction = Math.max(0, Math.min(1, (1 + cos(incidence)) / 2));
  const phase = 0.5 + (0.5 * incidence * (angle < 0 ? -1 : 1)) / Math.PI;
  if (!Number.isFinite(phase) || !Number.isFinite(fraction)) return undefined;
  // Eight conventional phase categories, nearest eighth of cycle.
  const name = names[Math.round(phase * 8) % names.length];
  return { name, percent: Math.round(fraction * 100), fraction, phase };
}

/** Disk silhouette; hemisphere changes the conventional lit side, not illumination. */
export function moonSilhouette(moon: MoonReading, latitude: unknown): string {
  const waxing = moon.phase < 0.5;
  const southern =
    typeof latitude === "number" &&
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude < 0;
  const right = waxing !== southern;
  const radius = 24;
  const terminator = Math.max(0.001, Math.abs(1 - 2 * moon.fraction) * radius);
  const outer = right ? 1 : 0;
  const inner = moon.fraction > 0.5 ? outer : 1 - outer;
  return `M 26 2 A 24 24 0 0 ${outer} 26 50 A ${terminator.toFixed(3)} 24 0 0 ${inner} 26 2 Z`;
}
