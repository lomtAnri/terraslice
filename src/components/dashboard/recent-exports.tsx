"use client";

import { Download } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/card";
import { Select } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/spinner";
import { api } from "@/lib/client/api";
import { formatBytes, timeAgo } from "@/lib/format";
import type { ExportLogDto } from "@/lib/project-types";
import { FORMAT_INFO, type ExportFormat } from "@/lib/settings";

const LABEL = (f: string) => (f in FORMAT_INFO ? FORMAT_INFO[f as ExportFormat].label : f.replace("section-", "Section ").toUpperCase().replace("SECTION ", "Section "));

export function RecentExports() {
  const [format, setFormat] = useState("");
  const [refresh, setRefresh] = useState(0);
  const key = `${format}|${refresh}`;
  const [res, setRes] = useState<{ key: string; rows?: ExportLogDto[]; error?: string } | null>(null);
  useEffect(() => {
    let cancelled = false;
    api<{ exports: ExportLogDto[] }>(`/api/exports${format ? `?format=${format}` : ""}`).then(
      (r) => { if (!cancelled) setRes({ key, rows: r.exports }); },
      (e) => { if (!cancelled) setRes({ key, error: e instanceof Error ? e.message : "Could not load exports." }); },
    );
    return () => { cancelled = true; };
  }, [key, format]);
  const current = res && res.key === key ? res : null;
  const rows = current?.rows ?? null;
  const error = current?.error ?? "";
  const load = () => setRefresh((n) => n + 1);

  return (
    <section aria-labelledby="exports-h">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="exports-h" className="text-[17px] font-semibold tracking-tight">Export history</h2>
          <p className="mt-1 text-[13px] text-muted">The last 50 downloads from saved projects.</p>
        </div>
        <Select aria-label="Filter exports by format" value={format} onChange={(e) => setFormat(e.target.value)} className="sm:w-48">
          <option value="">All formats</option>
          {(Object.keys(FORMAT_INFO) as ExportFormat[]).map((f) => <option key={f} value={f}>{FORMAT_INFO[f].label}</option>)}
          <option value="section-dxf">Section DXF</option>
          <option value="section-pdf">Section PDF</option>
          <option value="section-svg">Section SVG</option>
          <option value="section-csv">Section CSV</option>
          <option value="massing-xlsx">Massing spreadsheet</option>
          <option value="massing-pdf">Feasibility report</option>
          <option value="massing-3dm">Massing Rhino</option>
          <option value="massing-png">Presentation image</option>
        </Select>
      </div>
      <div className="mt-4 overflow-hidden rounded-2xl border border-border bg-surface">
        {error ? (
          <div className="p-6 text-center text-sm"><p className="text-muted">{error}</p><Button variant="outline" size="sm" className="mt-3" onClick={load}>Retry</Button></div>
        ) : rows === null ? (
          <div className="space-y-2 p-4">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-10" />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState icon={<Download />} title={format ? "No exports in this format yet" : "No exports yet"} body={format ? undefined : "Exports from saved projects will appear here."} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-[13px]">
              <thead className="border-b border-border bg-surface-2/60 text-left">
                <tr><th className="eyebrow px-4 py-2.5 font-normal">File</th><th className="eyebrow px-4 py-2.5 font-normal">Project</th><th className="eyebrow px-4 py-2.5 font-normal">Formats</th><th className="eyebrow px-4 py-2.5 text-right font-normal">Size</th><th className="eyebrow px-4 py-2.5 text-right font-normal">When</th></tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r) => (
                  <tr key={r.id} className="transition-colors hover:bg-surface-2/50">
                    <td className="max-w-[260px] truncate px-4 py-3 font-mono text-xs">{r.fileName}</td>
                    <td className="px-4 py-3">{r.projectId && r.projectName ? <Link href={`/studio/${r.projectId}`} className="text-fg hover:text-accent">{r.projectName}</Link> : <span className="text-subtle">—</span>}</td>
                    <td className="px-4 py-3"><div className="flex flex-wrap gap-1">{r.formats.map((f) => <span key={f} className="rounded border border-border bg-surface-2/60 px-1.5 py-0.5 text-[11px] text-muted">{LABEL(f)}</span>)}</div></td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-muted">{formatBytes(r.sizeBytes)}</td>
                    <td className="px-4 py-3 text-right text-muted" title={new Date(r.createdAt).toLocaleString()}>{timeAgo(r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
