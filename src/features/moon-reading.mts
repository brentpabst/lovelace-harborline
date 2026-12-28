/*
Moon illumination and approximate horizon equations adapted from Vladimir Agafonkin’s SunCalc 1.9.0 (mourner/suncalc).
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

const dayMs = 86400000;
const julian = (time: number) => time / dayMs + 2440587.5;
const fromJulian = (jd: number) => (jd - 2440587.5) * dayMs;
const sinDeg = (angle: number) => sin(rad * angle);
const cosDeg = (angle: number) => cos(rad * angle);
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
// Meeus, Astronomical Algorithms (2nd ed.), chapter 49: mean lunation and
// principal periodic terms of the true-phase correction. Minor planetary and
// periodic terms are omitted, so report approximate times, not ephemerides.
function phaseTime(k: number) {
  const t = k / 1236.85;
  const jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * t ** 2;
  const e = 1 - 0.002516 * t - 0.0000074 * t ** 2;
  const m = 2.5534 + 29.1053567 * k - 0.0000014 * t ** 2;
  const mp = 201.5643 + 385.81693528 * k + 0.0107582 * t ** 2;
  const f = 160.7108 + 390.67050284 * k - 0.0016118 * t ** 2;
  const omega = 124.7746 - 1.56375588 * k + 0.0020672 * t ** 2;
  const phase = ((k % 1) + 1) % 1;
  const full = phase === 0.5;
  let correction: number;
  if (phase === 0 || full) {
    correction =
      -(full ? 0.40614 : 0.4072) * sinDeg(mp) +
      (full ? 0.17302 : 0.17241) * e * sinDeg(m) +
      (full ? 0.01614 : 0.01608) * sinDeg(2 * mp) +
      (full ? 0.01043 : 0.01039) * sinDeg(2 * f) +
      (full ? 0.00734 : 0.00739) * e * sinDeg(mp - m) -
      (full ? 0.00515 : 0.00514) * e * sinDeg(mp + m) +
      (full ? 0.00209 : 0.00208) * e ** 2 * sinDeg(2 * m) -
      0.00111 * sinDeg(mp - 2 * f) -
      0.00057 * sinDeg(mp + 2 * f) +
      0.00056 * e * sinDeg(2 * mp + m) -
      0.00042 * sinDeg(3 * mp) +
      0.00042 * e * sinDeg(m + 2 * f) +
      0.00038 * e * sinDeg(m - 2 * f) -
      0.00024 * e * sinDeg(2 * mp - m) -
      0.00017 * sinDeg(omega);
  } else {
    correction =
      -0.62801 * sinDeg(mp) +
      0.17172 * e * sinDeg(m) -
      0.01183 * e * sinDeg(mp + m) +
      0.00862 * sinDeg(2 * mp) +
      0.00804 * sinDeg(2 * f) +
      0.00454 * e * sinDeg(mp - m) +
      0.00204 * e ** 2 * sinDeg(2 * m) -
      0.0018 * sinDeg(mp - 2 * f) -
      0.0007 * sinDeg(mp + 2 * f) -
      0.0004 * sinDeg(3 * mp) -
      0.00034 * e * sinDeg(2 * mp - m) +
      0.00032 * e * sinDeg(m + 2 * f) +
      0.00032 * e * sinDeg(m - 2 * f) -
      0.00028 * e ** 2 * sinDeg(mp + 2 * m) +
      0.00027 * e * sinDeg(2 * mp + m) -
      0.00017 * sinDeg(omega);
    const w =
      0.00306 -
      0.00038 * e * cosDeg(m) +
      0.00026 * cosDeg(mp) -
      0.00002 * cosDeg(mp - m) +
      0.00002 * cosDeg(mp + m) +
      0.00002 * cosDeg(2 * f);
    correction += phase === 0.25 ? w : -w;
  }
  // Approximate TT-UTC (about a minute in the modern era).
  return fromJulian(jde + correction) - 70_000;
}

function primaryPhases(time: number) {
  const lunation = Math.floor((julian(time) - 2451550.09766) / 29.530588861);
  return Array.from({ length: 16 }, (_, i) => {
    const k = lunation - 1 + i / 4;
    return { index: ((Math.round(k * 4) % 4) + 4) % 4, time: phaseTime(k) };
  });
}

export type MoonReading = {
  name: (typeof names)[number];
  percent: number;
  fraction: number;
  phase: number;
  ageDays: number;
  distanceKm: number;
  nextNew: number;
  nextFull: number;
};

/** Approximate geocentric illumination; intentionally not topocentric rise/set times. */
export function moonReading(date: Date): MoonReading | undefined {
  const time = date.valueOf();
  if (
    !Number.isFinite(time) ||
    date.getUTCFullYear() < 1900 ||
    date.getUTCFullYear() > 2100
  )
    return undefined;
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
  const events = primaryPhases(time);
  const previous = events
    .slice()
    .reverse()
    .find((event) => event.time <= time);
  const previousNew = events
    .slice()
    .reverse()
    .find((event) => event.index === 0 && event.time <= time);
  const nextNew = events.find(
    (event) => event.index === 0 && event.time > time,
  );
  const nextFull = events.find(
    (event) => event.index === 2 && event.time > time,
  );
  if (!previous || !previousNew || !nextNew || !nextFull) return undefined;
  // Primary phases are instants: label them only within the small calculation
  // uncertainty window rather than an eighth of a lunation.
  const primary = events.find(
    (event) => Math.abs(event.time - time) <= 2 * 3600000,
  );
  const name = names[primary ? primary.index * 2 : previous.index * 2 + 1];
  return {
    name,
    percent: Math.round(fraction * 100),
    fraction,
    phase,
    ageDays: (time - previousNew.time) / dayMs,
    distanceKm: lunarDistance,
    nextNew: nextNew.time,
    nextFull: nextFull.time,
  };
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

/** Local topocentric altitude and true-north azimuth from approximate lunar equatorial coordinates.
 * No terrain, weather, elevation or visibility prediction is inferred. */
export function moonLocal(date: Date, latitude: unknown, longitude: unknown) {
  const time = date.valueOf();
  if (
    !Number.isFinite(time) ||
    date.getUTCFullYear() < 1900 ||
    date.getUTCFullYear() > 2100 ||
    typeof latitude !== "number" ||
    !Number.isFinite(latitude) ||
    Math.abs(latitude) > 90 ||
    typeof longitude !== "number" ||
    !Number.isFinite(longitude) ||
    Math.abs(longitude) > 180
  )
    return undefined;
  const phi = rad * latitude;
  const observerLongitude = longitude;
  function positionAt(at: number) {
    const d = julian(at) - 2451545;
    const anomaly = rad * (134.963 + 13.064993 * d);
    const lon = rad * (218.316 + 13.176396 * d + 6.289 * sin(anomaly));
    const lat = rad * 5.128 * sin(rad * (93.272 + 13.22935 * d));
    const distance = 385001 - 20905 * cos(anomaly);
    const hour =
      rad * (280.16 + 360.9856235 * d + observerLongitude) -
      rightAscension(lon, lat);
    const dec = declination(lon, lat);
    const altitude = asin(
      sin(phi) * sin(dec) + cos(phi) * cos(dec) * cos(hour),
    );
    // Parallax for a sea-level observer; geometric center altitude in degrees.
    return {
      altitude: (altitude - asin((6378 / distance) * cos(altitude))) / rad,
      horizontal: {
        east: -sin(hour) * cos(dec),
        north: sin(dec) * cos(phi) - cos(hour) * cos(dec) * sin(phi),
      },
    };
  }
  const altitudeAt = (at: number) => positionAt(at).altitude;
  const { altitude, horizontal } = positionAt(time);
  // A radial parallax correction changes elevation, not the compass bearing.
  // Exactly overhead/below the observer there is no horizontal direction.
  const azimuth =
    Math.hypot(horizontal.east, horizontal.north) < 1e-10
      ? undefined
      : (atan2(horizontal.east, horizontal.north) / rad + 360) % 360;
  // Approximate visible upper-limb horizon (standard refraction + semidiameter).
  const threshold = -0.833;
  let rise: number | undefined, set: number | undefined;
  let lastAt = time,
    last = altitude - threshold;
  for (let at = time + 600000; at <= time + 48 * 3600000; at += 600000) {
    const current = altitudeAt(at) - threshold;
    if (last >= 0 !== current >= 0) {
      let lo = lastAt,
        hi = at;
      while (hi - lo > 60000) {
        const mid = Math.floor((lo + hi) / 2);
        if (altitudeAt(mid) - threshold >= 0 === last >= 0) lo = mid;
        else hi = mid;
      }
      const event = Math.round((lo + hi) / 2);
      if (current >= 0) rise ??= event;
      else set ??= event;
      if (rise !== undefined && set !== undefined) break;
    }
    lastAt = at;
    last = current;
  }
  const above = altitude >= threshold;
  // Pair the current rise with its following set, never the next rise with
  // the current set. When below the horizon, preview the next complete pass.
  let intervalRise = rise;
  if (above) {
    intervalRise = undefined;
    let hi = time;
    for (let lo = hi - 600000; lo >= time - 48 * 3600000; lo -= 600000) {
      if (altitudeAt(lo) < threshold) {
        let left = lo,
          right = hi;
        while (right - left > 60000) {
          const mid = Math.floor((left + right) / 2);
          if (altitudeAt(mid) >= threshold) right = mid;
          else left = mid;
        }
        intervalRise = Math.round((left + right) / 2);
        break;
      }
      hi = lo;
    }
  }
  const window =
    intervalRise !== undefined && set !== undefined && set > intervalRise
      ? {
          rise: intervalRise,
          set,
          phase: above ? ("active" as const) : ("before" as const),
          totalMinutes: Math.round((set - intervalRise) / 60000),
          remainingMinutes: Math.max(0, Math.ceil((set - time) / 60000)),
          progress: Math.max(
            0,
            Math.min(100, ((time - intervalRise) / (set - intervalRise)) * 100),
          ),
        }
      : undefined;
  return { altitude, azimuth, above, rise, set, window };
}
