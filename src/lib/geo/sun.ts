/**
 * Sun position and daily sun paths (NOAA solar calculator equations, accurate to about a minute
 * for times and a few hundredths of a degree for angles between 1800 and 2100).
 *
 * Azimuths are degrees clockwise from true north; altitudes are degrees above the horizon,
 * corrected for atmospheric refraction. Clock times are given in a site's own time zone.
 */

const RAD = Math.PI / 180;

function julianDay(ms: number): number {
  return ms / 86_400_000 + 2440587.5;
}

/** Declination (deg) and equation of time (minutes) at an instant. */
function solarTerms(ms: number): { decl: number; eot: number } {
  const T = (julianDay(ms) - 2451545) / 36525;
  const L0 = (((280.46646 + T * (36000.76983 + T * 0.0003032)) % 360) + 360) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(M * RAD) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * M * RAD) * (0.019993 - 0.000101 * T) + Math.sin(3 * M * RAD) * 0.000289;
  const omega = 125.04 - 1934.136 * T;
  const lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(omega * RAD);
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(omega * RAD);
  const decl = Math.asin(Math.sin(eps * RAD) * Math.sin(lambda * RAD)) / RAD;
  const y = Math.tan((eps / 2) * RAD) ** 2;
  const eot = 4 / RAD * (y * Math.sin(2 * L0 * RAD) - 2 * e * Math.sin(M * RAD) + 4 * e * y * Math.sin(M * RAD) * Math.cos(2 * L0 * RAD)
    - 0.5 * y * y * Math.sin(4 * L0 * RAD) - 1.25 * e * e * Math.sin(2 * M * RAD));
  return { decl, eot };
}

export interface SunPosition {
  /** degrees clockwise from north */
  azimuth: number;
  /** degrees above the horizon (refraction included) */
  altitude: number;
}

export function sunPosition(date: Date | number, lat: number, lng: number): SunPosition {
  const ms = typeof date === "number" ? date : date.getTime();
  const { decl, eot } = solarTerms(ms);
  const minutes = (((ms / 60_000) % 1440) + 1440) % 1440;
  const tst = minutes + eot + 4 * lng;
  const H = tst / 4 - 180;
  const cosZ = Math.sin(lat * RAD) * Math.sin(decl * RAD) + Math.cos(lat * RAD) * Math.cos(decl * RAD) * Math.cos(H * RAD);
  const zen = Math.acos(Math.max(-1, Math.min(1, cosZ))) / RAD;
  const alt0 = 90 - zen;
  // atmospheric refraction (NOAA), in arc seconds
  const te = Math.tan(alt0 * RAD);
  const refraction = (alt0 > 85 ? 0
    : alt0 > 5 ? 58.1 / te - 0.07 / te ** 3 + 0.000086 / te ** 5
    : alt0 > -0.575 ? 1735 + alt0 * (-518.2 + alt0 * (103.4 + alt0 * (-12.79 + alt0 * 0.711)))
    : -20.774 / te) / 3600;
  const az = Math.atan2(Math.sin(H * RAD), Math.cos(H * RAD) * Math.sin(lat * RAD) - Math.tan(decl * RAD) * Math.cos(lat * RAD)) / RAD + 180;
  return { azimuth: ((az % 360) + 360) % 360, altitude: alt0 + refraction };
}

/** Unit vector towards the sun: x east, y north, z up. */
export function sunVector(p: SunPosition): [number, number, number] {
  const a = p.azimuth * RAD, h = p.altitude * RAD;
  return [Math.sin(a) * Math.cos(h), Math.cos(a) * Math.cos(h), Math.sin(h)];
}

export interface SunDay {
  /** the instant the sun is highest */
  noon: Date;
  sunrise: Date | null;
  sunset: Date | null;
  /** the sun never sets ("day") or never rises ("night") on this date */
  polar: "day" | "night" | null;
  noonAltitude: number;
}

/** Calendar date in the site's time zone, "YYYY-MM-DD". */
export type IsoDate = string;

/** Sunrise, solar noon and sunset for a calendar date at a site. */
export function sunDay(date: IsoDate, lat: number, lng: number, tz: string): SunDay {
  const [y, m, d] = date.split("-").map(Number);
  // local noon of that date, then refine the solar noon with the equation of time there
  let noonMs = localToUtc(y, m, d, 12, 0, tz);
  for (let k = 0; k < 2; k++) {
    const { eot } = solarTerms(noonMs);
    const dayStart = Date.UTC(new Date(noonMs).getUTCFullYear(), new Date(noonMs).getUTCMonth(), new Date(noonMs).getUTCDate());
    noonMs = dayStart + (720 - 4 * lng - eot) * 60_000;
    // the solar noon belongs to the local date asked for
    const local = localParts(noonMs, tz);
    if (local.y !== y || local.m !== m || local.d !== d) noonMs += (Date.UTC(y, m - 1, d) - Date.UTC(local.y, local.m - 1, local.d));
  }
  const noonAltitude = sunPosition(noonMs, lat, lng).altitude;
  // hour angle of the rising sun: centre 0.833° below the horizon (refraction and radius)
  const event = (sign: -1 | 1): Date | "day" | "night" => {
    let t = noonMs;
    for (let k = 0; k < 3; k++) {
      const { decl } = solarTerms(t);
      const c = (Math.cos(90.833 * RAD) - Math.sin(lat * RAD) * Math.sin(decl * RAD)) / (Math.cos(lat * RAD) * Math.cos(decl * RAD));
      if (c < -1) return "day";
      if (c > 1) return "night";
      // 15° of hour angle an hour, with the declination taken at the event itself
      t = noonMs + sign * (Math.acos(c) / RAD) * 4 * 60_000;
    }
    return new Date(t);
  };
  const rise = event(-1), set = event(1);
  const polar = rise === "day" || set === "day" ? "day" : rise === "night" || set === "night" ? "night" : null;
  return {
    noon: new Date(noonMs),
    sunrise: rise instanceof Date ? rise : null,
    sunset: set instanceof Date ? set : null,
    polar, noonAltitude,
  };
}

export interface PathPoint { t: Date; azimuth: number; altitude: number }

/** The sun's course over a day, sunrise to sunset (the whole day when it never sets). */
export function sunPath(day: SunDay, lat: number, lng: number, steps = 96): PathPoint[] {
  if (day.polar === "night") return [];
  const t0 = day.sunrise ? day.sunrise.getTime() : day.noon.getTime() - 12 * 3_600_000;
  const t1 = day.sunset ? day.sunset.getTime() : day.noon.getTime() + 12 * 3_600_000;
  const out: PathPoint[] = [];
  for (let k = 0; k <= steps; k++) {
    const t = t0 + ((t1 - t0) * k) / steps;
    const p = sunPosition(t, lat, lng);
    out.push({ t: new Date(t), azimuth: p.azimuth, altitude: Math.max(0, p.altitude) });
  }
  return out;
}

/** Dates (in the site's time zone) of the March equinox, June solstice, September equinox and December solstice. */
export function seasonDates(year: number, tz: string): { march: IsoDate; june: IsoDate; september: IsoDate; december: IsoDate } {
  const decl = (ms: number) => solarTerms(ms).decl;
  // bisect for the instant the declination crosses 0 (equinoxes) or turns (solstices)
  const zero = (a: number, b: number) => {
    let lo = a, hi = b;
    const up = decl(lo) < decl(hi);
    for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if ((decl(mid) < 0) === up) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  };
  const extreme = (a: number, b: number, max: boolean) => {
    let lo = a, hi = b;
    for (let k = 0; k < 60; k++) {
      const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
      if ((decl(m1) < decl(m2)) === max) lo = m1; else hi = m2;
    }
    return (lo + hi) / 2;
  };
  const d = (mo: number, day: number) => Date.UTC(year, mo - 1, day);
  const iso = (ms: number) => { const p = localParts(ms, tz); return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`; };
  return {
    march: iso(zero(d(3, 15), d(3, 25))),
    june: iso(extreme(d(6, 10), d(7, 1), true)),
    september: iso(zero(d(9, 17), d(9, 28))),
    december: iso(extreme(d(12, 10), d(12, 31), false)),
  };
}

// --- time zones -------------------------------------------------------------------------------

const partsFmt = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string): Intl.DateTimeFormat {
  let f = partsFmt.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
    partsFmt.set(tz, f);
  }
  return f;
}

/** Calendar date and clock time of an instant in a time zone. */
export function localParts(ms: number, tz: string): { y: number; m: number; d: number; hh: number; mm: number; ss: number } {
  const p: Record<string, number> = {};
  for (const x of fmt(tz).formatToParts(new Date(ms))) if (x.type !== "literal") p[x.type] = Number(x.value);
  return { y: p.year, m: p.month, d: p.day, hh: p.hour % 24, mm: p.minute, ss: p.second };
}

/** Offset of a time zone from UTC at an instant, minutes (east positive). */
export function tzOffsetMinutes(ms: number, tz: string): number {
  const p = localParts(ms, tz);
  return Math.round((Date.UTC(p.y, p.m - 1, p.d, p.hh, p.mm, p.ss) - Math.floor(ms / 1000) * 1000) / 60_000);
}

/** The instant of a local clock time on a local date. */
export function localToUtc(y: number, m: number, d: number, hh: number, mm: number, tz: string): number {
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  let t = guess - tzOffsetMinutes(guess, tz) * 60_000;
  t = guess - tzOffsetMinutes(t, tz) * 60_000;
  return t;
}

/** "HH:MM" in the time zone, rounded to the nearest minute. */
export function clock(date: Date | number, tz: string): string {
  const ms = typeof date === "number" ? date : date.getTime();
  const p = localParts(Math.round(ms / 60_000) * 60_000, tz);
  return `${String(p.hh).padStart(2, "0")}:${String(p.mm).padStart(2, "0")}`;
}

/** "UTC+4", "UTC−5", "UTC+5:30" for a time zone on a date. */
export function utcLabel(ms: number, tz: string): string {
  const o = tzOffsetMinutes(ms, tz);
  const s = o < 0 ? "−" : "+", a = Math.abs(o);
  return `UTC${s}${Math.floor(a / 60)}${a % 60 ? `:${String(a % 60).padStart(2, "0")}` : ""}`;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "June 21" */
export function dateLabel(date: IsoDate): string {
  const [, m, d] = date.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}

/** IANA time zone of a place (from a compact world map of zones); "UTC" if it cannot be found. */
export async function siteTimeZone(lat: number, lng: number): Promise<string> {
  try {
    const { default: lookup } = await import("@photostructure/tz-lookup");
    const tz = lookup(lat, lng);
    // make sure the runtime knows the zone
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}
