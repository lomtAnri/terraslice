"use client";

import { Box, Check, Copy, Download, FileSpreadsheet, FileText, Image as ImageIcon, Link2, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Segmented, Switch } from "@/components/ui/field";
import { api } from "@/lib/client/api";
import { downloadBlob } from "@/lib/client/engine";
import { cn } from "@/lib/cn";
import { cleanRing } from "@/lib/massing/geometry";
import { volumesToGeoJson, zonesToGeoJson } from "@/lib/massing/geo";
import { PRESENTATION_SIZES, REPORT_SECTIONS, type Massing, type PresentationSize, type ReportSection } from "@/lib/massing/model";
import { buildReport } from "@/lib/massing/report";
import { buildSnapshot, MAX_SHARE_SCENARIOS, SHARE_EXPIRY_DAYS } from "@/lib/massing/share";
import { buildWorkbook, type ReportData } from "@/lib/massing/summary";
import { writeXlsx } from "@/lib/massing/xlsx";
import type { ZoneKind } from "@/lib/plan/model";
import { PanelSection, Row, smallInput, smallSelect } from "../ui";
import { NumIn, type MassingCtx } from "./controls";

/** A file-name part: ASCII letters, digits and dashes. */
const slug = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "massing";

const REPORT_LABEL: Record<ReportSection, string> = { summary: "Summary", site: "Site and rules", plan: "Massing plan", buildings: "Buildings", floors: "Floor schedule", units: "Dwelling mix", rules: "Rules and targets", scenarios: "Scenario comparison", assumptions: "Assumptions and method" };
const SIZE_LABEL: Record<PresentationSize, string> = { hd: "1920 × 1080", "2k": "2560 × 1440", "4k": "3840 × 2160", a3: "A3 at 300 dpi", square: "2048 square" };

export function PresentationSection({ c, onRender, rendering }: { c: MassingCtx; onRender: () => void; rendering: boolean }) {
  const P = c.settings.massing.presentation;
  const set = (patch: Partial<Massing["presentation"]>) => c.update((s) => ({ ...s, massing: { ...s.massing, presentation: { ...s.massing.presentation, ...patch } } }));
  return (
    <>
      <PanelSection title="View" description="The preview turns with the mouse; “Use this view” keeps it.">
        <Row label="Looking from"><NumIn label="Camera direction" value={P.azimuth} min={0} max={360} unit="°" onChange={(v) => v !== null && set({ azimuth: v % 360 })} /></Row>
        <input type="range" aria-label="Camera direction slider" min={0} max={359} value={P.azimuth} onChange={(e) => set({ azimuth: Number(e.target.value) })} className="w-full accent-[var(--accent)]" />
        <Row label="Height above the horizon"><NumIn label="Camera height angle" value={P.elevation} min={5} max={90} unit="°" onChange={(v) => v !== null && set({ elevation: v })} /></Row>
        <input type="range" aria-label="Camera height slider" min={5} max={90} value={P.elevation} onChange={(e) => set({ elevation: Number(e.target.value) })} className="w-full accent-[var(--accent)]" />
        <div className="mt-2"><Segmented size="sm" label="Projection" value={P.projection} onChange={(v) => set({ projection: v })} options={[{ value: "perspective", label: "Perspective" }, { value: "ortho", label: "Parallel" }]} /></div>
        <div className="mt-2"><Segmented size="sm" label="Massing colours" value={P.style} onChange={(v) => set({ style: v })} options={[{ value: "use", label: "By use" }, { value: "white", label: "White model" }]} /></div>
      </PanelSection>
      <PanelSection title="Light and layers">
        <Switch checked={P.shadows} onChange={(v) => set({ shadows: v })} label="Sun shadows" />
        <Row label="Date"><input type="date" aria-label="Sun date" value={P.date ?? ""} onChange={(e) => set({ date: e.target.value || null })} className={cn(smallInput, "w-36 font-sans")} /></Row>
        <Row label="Time" hint="Site time"><input type="time" aria-label="Sun time" value={P.time} onChange={(e) => /^\d{2}:\d{2}$/.test(e.target.value) && set({ time: e.target.value })} className={cn(smallInput, "w-28 font-sans")} /></Row>
        <Switch checked={P.terrain} onChange={(v) => set({ terrain: v })} label="Terrain with map image" description="Off: a plain white terrain" />
        <Switch checked={P.context} onChange={(v) => set({ context: v })} label="Surrounding buildings" />
        <Switch checked={P.trees} onChange={(v) => set({ trees: v })} label="Trees" />
      </PanelSection>
      <PanelSection title="Image">
        <Row label="Title"><input aria-label="Image title" defaultValue={P.title} key={`pt-${P.title}`} placeholder={c.name || "Project name"} maxLength={120} onBlur={(e) => e.target.value !== P.title && set({ title: e.target.value.slice(0, 120) })} className={cn(smallInput, "w-40 text-left font-sans")} /></Row>
        <Switch checked={P.north} onChange={(v) => set({ north: v })} label="North arrow" />
        <Switch checked={P.scaleBar} onChange={(v) => set({ scaleBar: v })} label="Scale bar" description="Parallel projection only (a perspective has no single scale)" />
        <Switch checked={P.metrics} onChange={(v) => set({ metrics: v })} label="Key figures" />
        <Row label="Size">
          <select aria-label="Image size" className={smallSelect} value={P.size} onChange={(e) => set({ size: e.target.value as PresentationSize })}>
            {(Object.keys(PRESENTATION_SIZES) as PresentationSize[]).map((k) => <option key={k} value={k}>{SIZE_LABEL[k]}</option>)}
          </select>
        </Row>
        <Button className="mt-3 w-full" icon={<ImageIcon className="size-4" />} loading={rendering} disabled={!c.presentationReady} onClick={onRender} data-testid="render-image">Download the image (PNG)</Button>
        {!c.presentationReady && <p className="mt-2 text-[11px] text-muted">Generate the preview first: the image needs the 3D site model.</p>}
      </PanelSection>
    </>
  );
}

export function ExportSection({ c }: { c: MassingCtx }) {
  const R = c.settings.massing.report;
  const setR = (patch: Partial<Massing["report"]>) => c.update((s) => ({ ...s, massing: { ...s.massing, report: { ...s.massing.report, ...patch } } }));
  const [busy, setBusy] = useState<string | null>(null);
  const [withImage, setWithImage] = useState(true);
  const base = `${slug(c.name || "massing")}-${slug(c.current.name)}`;
  const data = (): ReportData => ({ project: c.name.trim() || "Untitled site", place: c.placeName, date: new Date(), site: c.site, rules: c.settings.massing.rules, scenarios: c.summaries, origin: c.origin });
  const zones = () => c.settings.plan.elements.filter((e) => e.role === "zone" && e.pts.length >= 3).map((e) => ({ ring: cleanRing(e.pts), kind: (e.zone ?? "nobuild") as ZoneKind, label: e.text?.trim() || "Zone" }));
  const run = async (key: string, fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(key);
    try { await fn(); } catch (e) { c.toast({ kind: "error", title: "The file could not be made", body: e instanceof Error ? e.message : undefined }); } finally { setBusy(null); }
  };
  const done = (name: string, bytes: Uint8Array, mime: string, formats: string[]) => {
    downloadBlob(name, bytes as BlobPart, mime);
    c.logExport(formats, name, bytes.byteLength);
    c.toast({ kind: "success", title: "Download ready", body: name });
  };
  const xlsx = () => run("xlsx", async () => { done(`${base}.xlsx`, writeXlsx(buildWorkbook(data()), { title: `${c.name} feasibility` }), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ["massing-xlsx"]); });
  const pdf = () => run("pdf", async () => {
    let image: { png: Uint8Array; caption: string } | null = null;
    if (withImage && R.sections.includes("summary") && c.presentationReady) {
      const png = await c.renderImage({ maxWidth: 1800 });
      if (png) image = { png, caption: `${c.current.name} · view from ${Math.round(c.settings.massing.presentation.azimuth)}°, rendered from the site model and the massing` };
    }
    done(`${base}-report.pdf`, await buildReport(data(), { sections: R.sections, paper: R.paper, zones: zones(), image }), "application/pdf", ["massing-pdf"]);
  });
  const rhino = () => run("3dm", async () => {
    const vols = c.current.metrics.volumes;
    const notes = c.origin ? `TOPOLUMA massing "${c.current.name}". Metres; x east, y north of ${c.origin[1].toFixed(6)}, ${c.origin[0].toFixed(6)} (WGS 84); z above the ground under each volume.` : `TOPOLUMA massing "${c.current.name}". Metres.`;
    const r2 = (p: [number, number]): [number, number] => [Math.round(p[0] * 1000) / 1000, Math.round(p[1] * 1000) / 1000];
    const body = {
      title: `${c.name} ${c.current.name}`.slice(0, 120), roofPitch: c.current.assumptions.roofPitch, notes, parcel: c.site.parcel?.ring.map(r2) ?? null,
      zones: zones().map((z) => ({ ring: z.ring.map(r2), label: z.label.slice(0, 80) })),
      volumes: vols.map((v) => ({ name: v.name.slice(0, 80), use: v.use, ring: v.ring.map(r2), z0: v.base, height: v.height, roof: v.roof, floors: v.floors })),
    };
    // written on the server: rhino3dm's WebAssembly needs eval, which this page's security policy does not allow
    const res = await fetch("/api/massing/3dm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin" });
    if (!res.ok) { const e = await res.json().catch(() => null) as { error?: { message?: string } } | null; throw new Error(e?.error?.message ?? `The Rhino file could not be made (${res.status}).`); }
    done(`${base}.3dm`, new Uint8Array(await res.arrayBuffer()), "application/octet-stream", ["massing-3dm"]);
  });
  const geojson = () => run("geojson", async () => {
    if (!c.toLL) throw new Error("Choose an area first.");
    const fc = volumesToGeoJson(c.current.metrics.volumes, c.toLL);
    const z = zonesToGeoJson(c.settings.plan.elements, c.toLL);
    const out = { type: "FeatureCollection", name: `${c.name} · ${c.current.name}`, features: [...fc.features.map((f) => ({ ...f, properties: { ...f.properties, kind: "volume", height: Math.round((f.properties.top - f.properties.base) * 100) / 100 } })), ...z.features.map((f) => ({ ...f, properties: { ...f.properties, kind: "zone" } }))] };
    done(`${base}.geojson`, new TextEncoder().encode(JSON.stringify(out)), "application/geo+json", ["massing-geojson"]);
  });
  const vols = c.current.metrics.volumes.length;

  return (
    <>
      <PanelSection title="Spreadsheet" description="Summary, buildings, floors, dwellings, rules, scenarios and assumptions, with totals as formulas.">
        <Button className="w-full" variant="outline" icon={<FileSpreadsheet className="size-4" />} loading={busy === "xlsx"} onClick={xlsx} data-testid="export-xlsx">Excel (.xlsx)</Button>
      </PanelSection>
      <PanelSection title="Feasibility report" description="A PDF with the sections you pick, from the same numbers.">
        <div className="grid grid-cols-2 gap-x-2 gap-y-1">
          {REPORT_SECTIONS.map((k) => (
            <label key={k} className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={R.sections.includes(k)} onChange={(e) => { const next = e.target.checked ? REPORT_SECTIONS.filter((x) => x === k || R.sections.includes(x)) : R.sections.filter((x) => x !== k); if (next.length) setR({ sections: next }); }} />{REPORT_LABEL[k]}</label>
          ))}
        </div>
        <div className="mt-2 flex items-center gap-2">
          <Segmented size="sm" label="Report paper" value={R.paper} onChange={(v) => setR({ paper: v })} options={[{ value: "A4", label: "A4" }, { value: "A3", label: "A3" }]} />
        </div>
        <label className={cn("mt-2 flex items-center gap-1.5 text-xs", !c.presentationReady && "opacity-50")}><input type="checkbox" checked={withImage && c.presentationReady} disabled={!c.presentationReady} onChange={(e) => setWithImage(e.target.checked)} />A 3D view on the first page{!c.presentationReady && " (generate the preview first)"}</label>
        <Button className="mt-3 w-full" variant="outline" icon={<FileText className="size-4" />} loading={busy === "pdf"} onClick={pdf} data-testid="export-report">Report (.pdf)</Button>
      </PanelSection>
      <PanelSection title="3D and GIS" description="The volumes of the active scenario, in metres around the plan's origin.">
        <div className="grid grid-cols-2 gap-1.5">
          <Button variant="outline" size="sm" icon={<Box className="size-4" />} loading={busy === "3dm"} disabled={!vols} onClick={rhino} data-testid="export-3dm">Rhino (.3dm)</Button>
          <Button variant="outline" size="sm" icon={<Download className="size-4" />} loading={busy === "geojson"} disabled={!vols || !c.toLL} onClick={geojson} data-testid="export-massing-geojson">GeoJSON</Button>
        </div>
        <p className="mt-2 text-[11px] text-muted">The Export tab&apos;s DXF, IFC, OBJ, STL and GeoJSON site models include these volumes too, on a layer of their own.</p>
        <Button className="mt-2" size="xs" variant="ghost" onClick={() => c.onOpenTab("export")}>Open the Export tab</Button>
      </PanelSection>
      <ShareSection c={c} zones={zones} />
    </>
  );
}

interface ShareDto { id: string; title: string; hint: string; createdAt: string; expiresAt: string | null; revokedAt: string | null; views: number; scenarios: number; active: boolean }

function ShareSection({ c, zones }: { c: MassingCtx; zones: () => { ring: [number, number][]; kind: ZoneKind; label: string }[] }) {
  const [list, setList] = useState<ShareDto[] | null>(null);
  const [made, setMade] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState("");
  const [picked, setPicked] = useState<string[]>([c.settings.massing.active]);
  const [opt, setOpt] = useState({ metrics: true, rules: true, parcel: true, zones: true });
  const [days, setDays] = useState<number | null>(30);
  const pid = c.projectId;
  const load = useCallback(() => { if (pid) api<{ shares: ShareDto[] }>(`/api/projects/${pid}/shares`).then((r) => setList(r.shares), () => setList([])); }, [pid]);
  useEffect(() => { load(); }, [load]);
  const valid = picked.filter((id) => c.summaries.some((s) => s.id === id));

  if (!c.signedIn || !pid) {
    return <PanelSection title="Share a 3D view" description="Sign in and save the project to make a read-only link."><Link2 className="size-4 text-muted" /></PanelSection>;
  }
  const create = async () => {
    if (!c.toLL || !valid.length || busy) return;
    setBusy(true);
    try {
      const snapshot = buildSnapshot({
        title: title.trim() || c.name || "Massing study", scenarios: valid, metrics: opt.metrics, rules: opt.rules,
        place: c.placeName, summaries: c.summaries, toLL: c.toLL, parcel: opt.parcel ? c.site.parcel?.ring ?? null : null, zones: opt.zones ? zones() : [],
      });
      const r = await api<{ url: string; share: ShareDto }>(`/api/projects/${pid}/shares`, { body: { snapshot, expiresInDays: days } });
      setMade(r.url); setCopied(false);
      load();
    } catch (e) {
      c.toast({ kind: "error", title: "The link could not be made", body: e instanceof Error ? e.message : undefined });
    } finally { setBusy(false); }
  };
  const revoke = async (id: string) => { try { await api(`/api/projects/${pid}/shares/${id}`, { method: "PATCH", body: { revoked: true } }); load(); } catch (e) { c.toast({ kind: "error", title: "Could not turn the link off", body: e instanceof Error ? e.message : undefined }); } };
  const remove = async (id: string) => { try { await api(`/api/projects/${pid}/shares/${id}`, { method: "DELETE" }); load(); } catch (e) { c.toast({ kind: "error", title: "Could not delete the link", body: e instanceof Error ? e.message : undefined }); } };

  return (
    <PanelSection title="Share a 3D view" description="A read-only link to a copy of the scenarios you pick, as they are now. It shows nothing else of the project or your account.">
      <Row label="Title"><input aria-label="Shared view title" value={title} placeholder={c.name || "Massing study"} maxLength={120} onChange={(e) => setTitle(e.target.value)} className={cn(smallInput, "w-40 text-left font-sans")} /></Row>
      <p className="mt-1 text-xs text-muted">Scenarios (up to {MAX_SHARE_SCENARIOS})</p>
      <div className="mt-1 space-y-0.5">
        {c.summaries.map((s) => (
          <label key={s.id} className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={picked.includes(s.id)} disabled={!picked.includes(s.id) && picked.length >= MAX_SHARE_SCENARIOS} onChange={(e) => setPicked(e.target.checked ? [...picked, s.id] : picked.filter((x) => x !== s.id))} />{s.name}</label>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-0.5 text-xs">
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={opt.metrics} onChange={(e) => setOpt({ ...opt, metrics: e.target.checked })} />Key figures</label>
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={opt.rules} onChange={(e) => setOpt({ ...opt, rules: e.target.checked })} />Rule results</label>
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={opt.parcel} onChange={(e) => setOpt({ ...opt, parcel: e.target.checked })} />Parcel outline</label>
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={opt.zones} onChange={(e) => setOpt({ ...opt, zones: e.target.checked })} />Zones</label>
      </div>
      <Row label="Expires">
        <select aria-label="Link expiry" className={smallSelect} value={days === null ? "" : String(days)} onChange={(e) => setDays(e.target.value ? Number(e.target.value) : null)}>
          {SHARE_EXPIRY_DAYS.map((d) => <option key={d} value={d}>{d === 1 ? "After 1 day" : `After ${d} days`}</option>)}
          <option value="">Never (until turned off)</option>
        </select>
      </Row>
      <Button className="mt-2 w-full" variant="secondary" icon={<Link2 className="size-4" />} loading={busy} disabled={!valid.length || !c.toLL} onClick={create} data-testid="create-share">Make a link</Button>
      {c.dirty && <p className="mt-1 text-[11px] text-muted">The link shows the scenarios as they are on screen now, saved or not.</p>}
      {made && (
        <div className="mt-2 rounded-lg border border-accent/40 bg-accent/5 p-2" data-testid="share-made">
          <p className="text-[11px] text-muted">Copy it now: for safety only a fingerprint of the link is kept.</p>
          <div className="mt-1 flex items-center gap-1.5">
            <input readOnly value={made} aria-label="Share link" className={cn(smallInput, "w-auto min-w-0 flex-1 text-left font-sans text-[11px]")} onFocus={(e) => e.target.select()} />
            <Button size="xs" variant="outline" icon={copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} onClick={() => { void navigator.clipboard?.writeText(made).then(() => setCopied(true), () => {}); }}>{copied ? "Copied" : "Copy"}</Button>
          </div>
        </div>
      )}
      {list && list.length > 0 && (
        <ul className="mt-3 divide-y divide-border rounded-lg border border-border" data-testid="share-list">
          {list.map((l) => (
            <li key={l.id} className="flex items-center gap-2 px-2 py-1.5 text-xs">
              <span className={cn("size-2 shrink-0 rounded-full", l.active ? "bg-accent" : "bg-border-strong")} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{l.title} <span className="font-mono text-muted">…{l.hint}</span></span>
                <span className="block text-[10px] text-muted">{l.revokedAt ? "Turned off" : !l.active ? "Expired" : l.expiresAt ? `Until ${new Date(l.expiresAt).toLocaleDateString("en-GB")}` : "No expiry"} · {l.views} view{l.views === 1 ? "" : "s"} · {l.scenarios} scenario{l.scenarios === 1 ? "" : "s"}</span>
              </span>
              {l.active && <Button size="xs" variant="ghost" onClick={() => void revoke(l.id)}>Turn off</Button>}
              <button type="button" aria-label="Delete link" onClick={() => void remove(l.id)} className="rounded p-1 text-muted hover:text-danger"><Trash2 className="size-3.5" /></button>
            </li>
          ))}
        </ul>
      )}
    </PanelSection>
  );
}
