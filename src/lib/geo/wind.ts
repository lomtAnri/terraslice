/**
 * Wind climate for a site: how often the wind blows from each of 16 directions, in speed bands,
 * month by month, from hourly reanalysis (ERA5 via Open-Meteo, 10 m above ground). The server
 * counts the hours once per place; the rose for a season is summed from the months here.
 */

export const WIND_DIRS = 16;
/** lower bounds (m/s) of the speed bands; hours below the first are calm */
export const WIND_BANDS = [0.5, 2, 4, 6, 8, 11] as const;
export const CALM = WIND_BANDS[0];
export const WIND_COLORS = ["#dbe9f6", "#a9cce6", "#6fa8d6", "#3b7fc0", "#1c56a0", "#0b2f6b"];
export const DIR_NAMES = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];

export const WIND_SEASONS = ["year", "djf", "mam", "jja", "son"] as const;
export type WindSeason = (typeof WIND_SEASONS)[number];
export const SEASON_MONTHS: Record<WindSeason, number[]> = { year: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], djf: [11, 0, 1], mam: [2, 3, 4], jja: [5, 6, 7], son: [8, 9, 10] };
export const SEASON_NAMES: Record<WindSeason, string> = { year: "Whole year", djf: "December–February", mam: "March–May", jja: "June–August", son: "September–November" };

/** Hour counts per month: counts[month][direction][band], calm hours, hours with data and summed speed. */
export interface WindClimate {
  lat: number;
  lng: number;
  /** first and last year counted */
  years: [number, number];
  counts: number[][][];
  calm: number[];
  hours: number[];
  speedSum: number[];
  source: string;
}

export const bandLabel = (i: number) => (i + 1 < WIND_BANDS.length ? `${WIND_BANDS[i]}–${WIND_BANDS[i + 1]} m/s` : `over ${WIND_BANDS[i]} m/s`);

/** Count hourly speeds (m/s) and directions (degrees the wind comes from) by month (ISO times, UTC). */
export function windClimate(time: string[], speed: (number | null)[], dir: (number | null)[], lat: number, lng: number, source: string): WindClimate {
  const counts = Array.from({ length: 12 }, () => Array.from({ length: WIND_DIRS }, () => new Array<number>(WIND_BANDS.length).fill(0)));
  const calm = new Array<number>(12).fill(0), hours = new Array<number>(12).fill(0), speedSum = new Array<number>(12).fill(0);
  let y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < time.length; i++) {
    const s = speed[i], d = dir[i];
    if (s === null || s === undefined || !Number.isFinite(s) || s < 0) continue;
    const m = Number(time[i].slice(5, 7)) - 1, y = Number(time[i].slice(0, 4));
    if (!(m >= 0 && m < 12)) continue;
    hours[m]++; speedSum[m] += s;
    if (y < y0) y0 = y; if (y > y1) y1 = y;
    if (s < CALM || d === null || d === undefined || !Number.isFinite(d)) { calm[m]++; continue; }
    const k = Math.round((((d % 360) + 360) % 360) / (360 / WIND_DIRS)) % WIND_DIRS;
    let b = WIND_BANDS.length - 1;
    while (b > 0 && s < WIND_BANDS[b]) b--;
    counts[m][k][b]++;
  }
  return { lat, lng, years: [Number.isFinite(y0) ? y0 : 0, Number.isFinite(y1) ? y1 : 0], counts, calm, hours, speedSum, source };
}

export interface WindRose {
  /** share of all hours (0–1) per direction and band */
  freq: number[][];
  calm: number;
  /** total share per direction */
  total: number[];
  meanSpeed: number;
  /** the direction the wind comes from most often, and its share */
  prevailing: { dir: number; share: number };
  hours: number;
}

/** The rose for a season, summed from the months. */
export function windRose(c: WindClimate, season: WindSeason): WindRose {
  const months = SEASON_MONTHS[season];
  const freq = Array.from({ length: WIND_DIRS }, () => new Array<number>(WIND_BANDS.length).fill(0));
  let calm = 0, hours = 0, sum = 0;
  for (const m of months) {
    hours += c.hours[m]; calm += c.calm[m]; sum += c.speedSum[m];
    for (let k = 0; k < WIND_DIRS; k++) for (let b = 0; b < WIND_BANDS.length; b++) freq[k][b] += c.counts[m][k][b];
  }
  const n = Math.max(1, hours);
  for (const row of freq) for (let b = 0; b < row.length; b++) row[b] /= n;
  const total = freq.map((r) => r.reduce((s, v) => s + v, 0));
  const best = total.reduce((bi, v, i) => (v > total[bi] ? i : bi), 0);
  return { freq, calm: calm / n, total, meanSpeed: sum / n, prevailing: { dir: best, share: total[best] }, hours };
}

/** Ring step (a share, 0–1) and the outer ring for the largest petal: 3 to 5 rings. */
export function roseRings(maxShare: number): { step: number; outer: number } {
  const pct = Math.max(0.5, maxShare * 100);
  const step = [1, 2, 2.5, 5, 10, 20].find((s) => pct / s <= 5) ?? 25;
  return { step: step / 100, outer: (Math.ceil(pct / step - 1e-9) * step) / 100 };
}
