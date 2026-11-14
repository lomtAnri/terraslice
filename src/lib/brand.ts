/**
 * TOPOLUMA brand geometry, shared by the React logo, the favicon and app icons, the Open Graph
 * image and the exported PDF sheets so the mark is identical everywhere.
 *
 * The mark: a graphite tile holding three contour lines of a hill with a spur running off the
 * tile's lower-left edge; the summit is lit in terrain green ("luma" — light on the high ground).
 * The lines were traced from a synthetic terrain with the studio's own contour engine.
 * All paths are in a 32 × 32 box.
 */
export const BRAND = {
  name: "TOPOLUMA",
  /** Graphite, warm white, terrain green, contour sand. */
  colors: { graphite: "#1a1c1e", paper: "#f5f4ef", green: "#3d6b4f", greenLight: "#86ad8f", sand: "#a7845a" },
  tileRadius: 7,
  /** Contour lines from the outside in; the first runs off the tile and is clipped by it. */
  contours: [
    "M19.5 0C21.9 -0.4 24.1 0.3 26 1.1C27.9 1.9 29.6 3.4 30.8 4.9C31.9 6.5 32.6 8.6 32.7 10.4C32.7 12.3 32.3 14.3 31.2 16.2C30 18 29.6 18.8 26 21.6C22.4 24.4 13.1 30.8 9.5 32.9C5.9 35 6.1 34.3 4.6 34.3C3 34.4 1.3 34.3 0 33.2C-1.4 32.1 -3.4 29.8 -3.7 27.6C-4 25.3 -3.6 22.1 -2 19.5C-0.4 16.9 3.7 14.6 6 11.9C8.2 9.3 9.2 5.5 11.5 3.5C13.7 1.5 17 0.4 19.5 0Z",
    "M17.9 4C19.5 3.5 21.5 3.5 23.1 4C24.6 4.4 26.3 5.4 27.3 6.5C28.3 7.6 29 9.3 29.2 10.7C29.3 12.1 28.9 13.8 28.1 15.1C27.4 16.5 27 17.1 24.5 19C22 20.8 15.9 24.6 13 26.2C10.2 27.8 8.8 28.3 7.2 28.7C5.6 29.1 4.5 29 3.6 28.4C2.7 27.8 1.9 26.4 1.7 25.2C1.5 23.9 1.4 22.6 2.7 20.8C3.9 19 7.3 16.9 9.1 14.5C10.9 12.1 12 8.4 13.5 6.6C15 4.9 16.3 4.4 17.9 4Z",
    "M19.3 6C20.8 5.5 21.9 5.9 22.9 6.3C24 6.7 25.1 7.5 25.7 8.3C26.3 9.2 26.7 10.3 26.8 11.3C26.8 12.3 26.8 13.3 25.9 14.4C25 15.6 24.3 16.8 21.5 18.1C18.8 19.5 11.6 22 9.5 22.5C7.3 23 8.5 21.9 8.9 21C9.3 20.1 11.1 18.9 12 17C12.9 15 13.1 11.2 14.4 9.4C15.6 7.5 17.9 6.5 19.3 6Z",
  ],
  summit: "M19.2 8.5C20.2 8.3 21.8 8.4 22.7 8.9C23.5 9.5 24.2 10.7 24.2 11.7C24.1 12.6 23.4 13.9 22.6 14.6C21.7 15.3 20 15.8 19.1 15.9C18.1 16 17.4 15.6 16.9 15.1C16.4 14.5 16.1 13.5 16.1 12.7C16.1 11.8 16.5 10.7 17 10C17.5 9.3 18.3 8.6 19.2 8.5Z",
  strokeWidth: 1.35,
} as const;

/** The mark as a standalone SVG document (favicon, icons, PDF). */
export function markSvg({ size = 32, tile = BRAND.colors.graphite, line = BRAND.colors.paper, summit = BRAND.colors.greenLight, radius = BRAND.tileRadius }: { size?: number; tile?: string; line?: string; summit?: string; radius?: number } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${size}" height="${size}"><defs><clipPath id="t"><rect width="32" height="32" rx="${radius}"/></clipPath></defs><rect width="32" height="32" rx="${radius}" fill="${tile}"/><g clip-path="url(#t)" fill="none" stroke="${line}" stroke-width="${BRAND.strokeWidth}" stroke-linejoin="round">${BRAND.contours.map((d) => `<path d="${d}"/>`).join("")}</g><path d="${BRAND.summit}" fill="${summit}"/></svg>`;
}
