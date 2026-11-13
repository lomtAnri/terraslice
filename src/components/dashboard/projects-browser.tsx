"use client";

import { Copy, FolderOpen, MapPinned, MoreHorizontal, Pencil, Plus, ScanLine, Search, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/field";
import { Menu, MenuItem } from "@/components/ui/menu";
import { Skeleton } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";
import { PROJECTS_CHANGED } from "./saved-files";
import { api, ApiError } from "@/lib/client/api";
import { formatArea, timeAgo } from "@/lib/format";
import type { ProjectDto } from "@/lib/project-types";
import { projectNameSchema } from "@/lib/settings";

type Sort = "updated" | "created" | "name" | "area";
type Filter = "all" | "sections" | "exported" | "not-exported";

const LAYER_LABEL: Record<string, string> = { contours: "Contours", terrain: "Terrain", buildings: "Buildings", roads: "Roads", railways: "Rail", waterways: "Rivers", water: "Water", vegetation: "Vegetation", trees: "Trees" };

export function ProjectsBrowser() {
  const router = useRouter();
  const { toast } = useToast();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [sort, setSort] = useState<Sort>("updated");
  const [filter, setFilter] = useState<Filter>("all");
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [renaming, setRenaming] = useState<ProjectDto | null>(null);
  const [deleting, setDeleting] = useState<ProjectDto | null>(null);
  type ListResult = { key: string; data?: { projects: ProjectDto[]; total: number; limit: number }; error?: string };
  const [res, setRes] = useState<ListResult | null>(null);
  const [lastData, setLastData] = useState<ListResult["data"] | null>(null);

  // only a changed search goes back to the first page (not the first render, which would undo a quick page change)
  useEffect(() => {
    const v = q.trim();
    if (v === debounced) return;
    const t = setTimeout(() => { setDebounced(v); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [q, debounced]);

  const queryKey = JSON.stringify([debounced, sort, filter, page, refresh]);
  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ q: debounced, sort, filter, page: String(page), limit: "12" });
    api<{ projects: ProjectDto[]; total: number; limit: number }>(`/api/projects?${params}`).then(
      (r) => { if (!cancelled) { setRes({ key: queryKey, data: r }); setLastData(r); } },
      (e) => {
        if (cancelled) return;
        if (e instanceof ApiError && e.status === 401) { router.replace("/login?next=/dashboard"); return; }
        setRes({ key: queryKey, error: e instanceof Error ? e.message : "Could not load projects." });
      },
    );
    return () => { cancelled = true; };
  }, [queryKey, debounced, sort, filter, page, router]);

  const loading = !res || res.key !== queryKey;
  const error = !loading ? res?.error ?? "" : "";
  const data = lastData;
  const load = () => setRefresh((n) => n + 1);

  const duplicate = async (p: ProjectDto) => {
    try {
      await api(`/api/projects/${p.id}/duplicate`, { method: "POST" });
      toast({ kind: "success", title: `Duplicated “${p.name}”` });
      load();
    } catch (e) {
      toast({ kind: "error", title: "Could not duplicate", body: e instanceof Error ? e.message : undefined });
    }
  };

  const filtersActive = debounced !== "" || filter !== "all";
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <section aria-labelledby="projects-h">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <h2 id="projects-h" className="text-lg font-semibold">Projects {data && <span className="ml-1 text-sm font-normal text-subtle">({data.total})</span>}</h2>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search projects" aria-label="Search projects" className="pl-9 pr-8 sm:w-64" />
            {q && <button type="button" onClick={() => setQ("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-subtle hover:text-fg" aria-label="Clear search"><X className="size-3.5" /></button>}
          </div>
          <Select aria-label="Filter projects" value={filter} onChange={(e) => { setFilter(e.target.value as Filter); setPage(1); }} className="sm:w-44">
            <option value="all">All projects</option>
            <option value="sections">With sections</option>
            <option value="exported">Exported</option>
            <option value="not-exported">Never exported</option>
          </Select>
          <Select aria-label="Sort projects" value={sort} onChange={(e) => { setSort(e.target.value as Sort); setPage(1); }} className="sm:w-44">
            <option value="updated">Recently edited</option>
            <option value="created">Newest first</option>
            <option value="name">Name A–Z</option>
            <option value="area">Largest area</option>
          </Select>
        </div>
      </div>

      <div className="mt-5">
        {error ? (
          <div className="rounded-2xl border border-border bg-surface p-8 text-center">
            <p className="font-medium">Couldn’t load your projects</p>
            <p className="mt-1 text-sm text-muted">{error}</p>
            <Button variant="outline" className="mt-4" onClick={load}>Try again</Button>
          </div>
        ) : loading && !data ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-44 rounded-2xl" />)}</div>
        ) : data && data.projects.length === 0 ? (
          filtersActive ? (
            <div className="rounded-2xl border border-dashed border-border-strong p-10 text-center">
              <p className="font-medium">No projects match</p>
              <p className="mt-1 text-sm text-muted">Try another search or clear the filters.</p>
              <Button variant="outline" className="mt-4" onClick={() => { setQ(""); setFilter("all"); }}>Clear filters</Button>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-border-strong bg-surface p-12 text-center">
              <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-accent-soft text-accent"><MapPinned className="size-6" /></span>
              <p className="mt-4 text-lg font-semibold">No projects yet</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-muted">Open the studio, pick an area anywhere in the world and save it here.</p>
              <ButtonLink href="/studio" className="mt-6"><Plus className="size-4" /> Create your first project</ButtonLink>
            </div>
          )
        ) : data ? (
          <>
            <ul className={`grid gap-4 sm:grid-cols-2 lg:grid-cols-3 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
              {data.projects.map((p) => (
                <li key={p.id} className="group relative flex flex-col rounded-2xl border border-border bg-surface p-5 shadow-soft transition-shadow hover:shadow-float">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link href={`/studio/${p.id}`} className="block truncate font-semibold after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-accent">
                        {p.name}
                      </Link>
                      <p className="mt-0.5 truncate text-sm text-muted">{p.placeName || `${p.area.center[1].toFixed(4)}, ${p.area.center[0].toFixed(4)}`}</p>
                    </div>
                    <div className="relative z-10">
                      <Menu label={`Actions for ${p.name}`} trigger={({ open, toggle }) => (
                        <button type="button" onClick={toggle} aria-expanded={open} aria-haspopup="menu" className="rounded-lg p-1.5 text-subtle hover:bg-surface-2 hover:text-fg" aria-label={`Actions for ${p.name}`}>
                          <MoreHorizontal className="size-5" />
                        </button>
                      )}>
                        {(close) => (
                          <>
                            <MenuItem icon={<FolderOpen />} onClick={() => { close(); router.push(`/studio/${p.id}`); }}>Open</MenuItem>
                            <MenuItem icon={<Pencil />} onClick={() => { close(); setRenaming(p); }}>Rename</MenuItem>
                            <MenuItem icon={<Copy />} onClick={() => { close(); void duplicate(p); }}>Duplicate</MenuItem>
                            <MenuItem icon={<Trash2 />} danger onClick={() => { close(); setDeleting(p); }}>Delete</MenuItem>
                          </>
                        )}
                      </Menu>
                    </div>
                  </div>
                  <AreaGlyph p={p} />
                  <p className="text-xs text-muted">{formatArea(p.area.width, p.area.height)}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {Object.entries(p.settings.layers).filter(([k, v]) => v && LAYER_LABEL[k]).slice(0, 5).map(([k]) => (
                      <span key={k} className="rounded-md bg-surface-2 px-1.5 py-0.5 text-[11px] text-muted">{LAYER_LABEL[k]}{k === "contours" ? ` ${p.settings.contours.interval} m` : ""}</span>
                    ))}
                    {p.sections.length > 0 && <span className="inline-flex items-center gap-1 rounded-md bg-accent-soft px-1.5 py-0.5 text-[11px] text-accent"><ScanLine className="size-3" />{p.sections.length} section{p.sections.length > 1 ? "s" : ""}</span>}
                  </div>
                  <p className="mt-auto pt-4 text-xs text-subtle">Edited {timeAgo(p.updatedAt)}{p.lastExportAt ? ` · exported ${timeAgo(p.lastExportAt)}` : ""}</p>
                </li>
              ))}
            </ul>
            {totalPages > 1 && (
              <div className="mt-6 flex items-center justify-center gap-3">
                <Button variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => setPage((x) => x - 1)}>Previous</Button>
                <span className="text-sm text-muted">Page {page} of {totalPages}</span>
                <Button variant="outline" size="sm" disabled={page >= totalPages || loading} onClick={() => setPage((x) => x + 1)}>Next</Button>
              </div>
            )}
          </>
        ) : null}
      </div>

      <RenameDialog project={renaming} onClose={() => setRenaming(null)} onDone={() => { setRenaming(null); load(); }} />
      <DeleteDialog project={deleting} onClose={() => setDeleting(null)} onDone={() => { setDeleting(null); load(); }} />
    </section>
  );
}

/** Tiny proportional sketch of the area outline. */
function AreaGlyph({ p }: { p: ProjectDto }) {
  const r = p.area.width / p.area.height;
  const w = r >= 1 ? 64 : 64 * r, h = r >= 1 ? 64 / r : 64;
  return (
    <div className="my-4 flex h-20 items-center justify-center rounded-xl bg-[repeating-linear-gradient(135deg,var(--surface-2)_0_6px,transparent_6px_12px)]">
      <svg width={w + 8} height={h + 8} aria-hidden="true">
        <rect x="4" y="4" width={w} height={h} rx="3" fill="var(--surface)" stroke="var(--accent)" strokeWidth="1.5" />
        <path d={`M${4 + w * 0.15} ${4 + h * 0.75} Q ${4 + w * 0.5} ${4 + h * 0.2} ${4 + w * 0.85} ${4 + h * 0.6}`} fill="none" stroke="var(--contour)" strokeWidth="1.2" />
        <path d={`M${4 + w * 0.3} ${4 + h * 0.8} Q ${4 + w * 0.5} ${4 + h * 0.45} ${4 + w * 0.72} ${4 + h * 0.72}`} fill="none" stroke="var(--contour)" strokeWidth="1" opacity="0.6" />
      </svg>
    </div>
  );
}

function RenameDialog({ project, onClose, onDone }: { project: ProjectDto | null; onClose: () => void; onDone: () => void }) {
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [forId, setForId] = useState<string | null>(null);
  if (project && project.id !== forId) { setForId(project.id); setName(project.name); setErr(""); }
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || busy) return;
    const r = projectNameSchema.safeParse(name);
    if (!r.success) { setErr(r.error.issues[0].message); return; }
    setBusy(true);
    try {
      await api(`/api/projects/${project.id}`, { method: "PATCH", body: { name: r.data } });
      toast({ kind: "success", title: "Project renamed" });
      onDone();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Could not rename.");
    } finally { setBusy(false); }
  };
  return (
    <Dialog open={!!project} onClose={onClose} title="Rename project">
      <form onSubmit={submit} className="space-y-5">
        <Field label="Name" error={err}>{(id, d) => <Input id={id} value={name} onChange={(e) => { setName(e.target.value); setErr(""); }} aria-invalid={!!err} aria-describedby={d} autoFocus maxLength={100} />}</Field>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Save</Button>
        </div>
      </form>
    </Dialog>
  );
}

function DeleteDialog({ project, onClose, onDone }: { project: ProjectDto | null; onClose: () => void; onDone: () => void }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const del = async () => {
    if (!project || busy) return;
    setBusy(true);
    try {
      await api(`/api/projects/${project.id}`, { method: "DELETE" });
      toast({ kind: "success", title: `Deleted “${project.name}”` });
      // its saved files stay, unlinked: let the Saved files list show that
      window.dispatchEvent(new Event(PROJECTS_CHANGED));
      onDone();
    } catch (e) {
      toast({ kind: "error", title: "Could not delete", body: e instanceof Error ? e.message : undefined });
    } finally { setBusy(false); }
  };
  return (
    <Dialog
      open={!!project}
      onClose={onClose}
      title="Delete this project?"
      description={project ? `“${project.name}” and its export history will be removed. Its saved files stay in Saved files, unlinked. This can’t be undone.` : undefined}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="danger" onClick={del} loading={busy}>Delete project</Button></>}
    />
  );
}
