import type { DiagramOptions } from "@/lib/geo/analysis";
import { clock, dateLabel, localToUtc, sunDay, sunPosition, type IsoDate } from "@/lib/geo/sun";
import type { ViewDir } from "../sun/sun-scene";

export const VIEW_NAME: Record<ViewDir, string> = { nw: "north-west", ne: "north-east", se: "south-east", sw: "south-west" };

/** Sun positions for the shadow diagram: the main time, and 3 hours either side when asked. */
export function shadowSuns(date: IsoDate, time: string, extra: boolean, lat: number, lng: number, tz: string): DiagramOptions["suns"] {
  const day = sunDay(date, lat, lng, tz);
  const [y, m, d] = date.split("-").map(Number);
  const main = time === "noon" ? day.noon.getTime() : localToUtc(y, m, d, Number(time.slice(0, 2)), Number(time.slice(3, 5)), tz);
  const at = (t: number, label: string) => { const p = sunPosition(t, lat, lng); return { azimuth: p.azimuth, altitude: p.altitude, label }; };
  const out = [at(main, time === "noon" ? `${clock(main, tz)} (solar noon)` : clock(main, tz))];
  if (extra) for (const h of [-3, 3]) { const t = main + h * 3_600_000; out.push(at(t, clock(t, tz))); }
  return out;
}

/** The first of the given dates on or after today, else the last one. */
export function upcoming(dates: IsoDate[], today: IsoDate): IsoDate {
  const sorted = [...dates].sort();
  return sorted.find((d) => d >= today) ?? sorted[sorted.length - 1];
}

export const whenLabel = (d: IsoDate) => `${dateLabel(d)}, ${d.slice(0, 4)}`;
