import type { Area } from "./geo/types";
import type { Section, Settings } from "./settings";

export interface ProjectDto {
  id: string;
  name: string;
  description: string;
  area: Area;
  areaKm2: number;
  placeName: string | null;
  settings: Settings;
  sections: Section[];
  createdAt: string;
  updatedAt: string;
  lastExportAt: string | null;
}

export interface ExportLogDto {
  id: string;
  formats: string[];
  fileName: string;
  sizeBytes: number;
  createdAt: string;
  projectId: string | null;
  projectName: string | null;
}
