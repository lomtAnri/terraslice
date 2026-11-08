export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function formatMetres(m: number): string {
  return m >= 1000 ? `${(m / 1000).toFixed(m % 1000 === 0 ? 0 : 2).replace(/\.?0+$/, "")} km` : `${Math.round(m)} m`;
}

export function formatArea(widthM: number, heightM: number): string {
  const km2 = (widthM * heightM) / 1e6;
  return `${formatMetres(widthM)} × ${formatMetres(heightM)} · ${km2 < 0.1 ? `${Math.round(widthM * heightM).toLocaleString("en-US")} m²` : `${km2.toFixed(2)} km²`}`;
}

const RTF = typeof Intl !== "undefined" ? new Intl.RelativeTimeFormat("en", { numeric: "auto" }) : null;

export function timeAgo(iso: string, now = Date.now()): string {
  const diff = (new Date(iso).getTime() - now) / 1000;
  const abs = Math.abs(diff);
  const units: [Intl.RelativeTimeFormatUnit, number][] = [["year", 31536000], ["month", 2592000], ["week", 604800], ["day", 86400], ["hour", 3600], ["minute", 60]];
  for (const [u, s] of units) if (abs >= s) return RTF ? RTF.format(Math.round(diff / s), u) : `${Math.round(abs / s)} ${u}s ago`;
  return "just now";
}

export function formatCoord([lng, lat]: [number, number]): string {
  return `${Math.abs(lat).toFixed(5)}° ${lat >= 0 ? "N" : "S"}, ${Math.abs(lng).toFixed(5)}° ${lng >= 0 ? "E" : "W"}`;
}
