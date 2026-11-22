/** Saved exports: the limits and file types shared by the browser and the server (pure). */
import { z } from "zod";

/** Largest single saved export. Separate from the limits of imported files. */
export const SAVED_EXPORT_MAX_BYTES = 100 * 1024 * 1024;
/** Total size of a user's saved exports. */
export const SAVED_EXPORT_QUOTA_BYTES = 1024 * 1024 * 1024;

export const SAVED_EXPORT_KINDS = ["site", "section", "sun", "analysis", "plan"] as const;
export type SavedExportKind = (typeof SAVED_EXPORT_KINDS)[number];

export const KIND_LABELS: Record<SavedExportKind, string> = {
  site: "Site model", section: "Section", sun: "Sun study", analysis: "Site analysis", plan: "Site plan",
};

/** File types a saved export may have, with the type it is stored and downloaded as. */
export const SAVED_EXPORT_TYPES: Record<string, string> = {
  dxf: "application/dxf",
  obj: "model/obj",
  stl: "model/stl",
  ifc: "application/x-step",
  svg: "image/svg+xml",
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  geojson: "application/geo+json",
  csv: "text/csv",
  zip: "application/zip",
  "3dm": "application/octet-stream",
  dae: "model/vnd.collada+xml",
  glb: "model/gltf-binary",
  xml: "application/xml",
  kml: "application/vnd.google-earth.kml+xml",
  asc: "text/plain",
  xyz: "text/plain",
};

export function extOf(fileName: string): string {
  const m = /\.([a-z0-9]{1,8})$/i.exec(fileName);
  return m ? m[1].toLowerCase().replace(/^jpeg$/, "jpg") : "";
}

export const saveRequestSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  kind: z.enum(SAVED_EXPORT_KINDS),
  formats: z.array(z.string().regex(/^[a-z0-9-]{2,30}$/)).min(1).max(24),
  size: z.number().int().min(1),
  sha256: z.string().regex(/^[0-9a-f]{64}$/, "Invalid checksum."),
  projectId: z.uuid().nullable().optional(),
  note: z.string().trim().max(300).optional(),
});
export type SaveRequest = z.infer<typeof saveRequestSchema>;

export interface SavedExportDto {
  id: string;
  name: string;
  fileName: string;
  kind: SavedExportKind;
  formats: string[];
  ext: string;
  sizeBytes: number;
  note: string | null;
  projectId: string | null;
  projectName: string | null;
  createdAt: string;
}

export interface SavedExportUsage { used: number; limit: number; fileLimit: number; count: number }

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}
