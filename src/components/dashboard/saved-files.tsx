"use client";

import { CloudUpload, Download, Link2, Link2Off, PencilLine, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/client/api";
import { timeAgo } from "@/lib/format";
import type { ProjectDto } from "@/lib/project-types";
import { EmptyState } from "@/components/ui/card";
import { formatBytes, KIND_LABELS, SAVED_EXPORT_TYPES, type SavedExportDto, type SavedExportUsage } from "@/lib/saved-exports";

/** Fired when projects change elsewhere on the page (a deleted project leaves its files unlinked). */
export const PROJECTS_CHANGED = "terraslice:projects-changed";

interface ListResponse { enabled: boolean; files: SavedExportDto[]; usage: SavedExportUsage }

export function SavedFiles() {
  const { toast } = useToast();
  const [project, setProject] = useState("");
  const [ext, setExt] = useState("");
  const [refresh, setRefresh] = useState(0);
  const key = `${project}|${ext}|${refresh}`;
  const [res, setRes] = useState<{ key: string; data?: ListResponse; error?: string } | null>(null);
  const [projects, setProjects] = useState<ProjectDto[]>([]);
  const [renaming, setRenaming] = useState<SavedExportDto | null>(null);
  const [linking, setLinking] = useState<SavedExportDto | null>(null);
  const [deleting, setDeleting] = useState<SavedExportDto | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => setRefresh((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    const q = new URLSearchParams();
    if (project) q.set("project", project);
    if (ext) q.set("ext", ext);
    api<ListResponse>(`/api/saved-exports?${q}`).then(
      (data) => { if (!cancelled) setRes({ key, data }); },
      (e) => { if (!cancelled) setRes({ key, error: e instanceof Error ? e.message : "Could not load your saved files." }); },
    );
    return () => { cancelled = true; };
  }, [key, project, ext]);

  useEffect(() => {
    const getProjects = () => api<{ projects: ProjectDto[] }>("/api/projects?limit=100&sort=name").then((r) => setProjects(r.projects), () => {});
    void getProjects();
    const onChange = () => { void getProjects(); load(); };
    window.addEventListener(PROJECTS_CHANGED, onChange);
    return () => window.removeEventListener(PROJECTS_CHANGED, onChange);
  }, [load]);

  const current = res && res.key === key ? res : null;
  const data = current?.data ?? null;
  const error = current?.error ?? "";

  const download = async (f: SavedExportDto) => {
    setBusy(`dl:${f.id}`);
    try {
      const { url } = await api<{ url: string }>(`/api/saved-exports/${f.id}/download`);
      // the link names the file (Content-Disposition), so a plain navigation downloads it
      const a = document.createElement("a");
      a.href = url; a.rel = "noopener"; document.body.appendChild(a); a.click(); a.remove();
    } catch (e) {
      toast({ kind: "error", title: "Could not download", body: e instanceof Error ? e.message : undefined });
    } finally { setBusy(null); }
  };

  const unlink = async (f: SavedExportDto) => {
    setBusy(`un:${f.id}`);
    try {
      await api(`/api/saved-exports/${f.id}`, { method: "PATCH", body: { projectId: null } });
      toast({ kind: "success", title: "Unlinked", body: `${f.name} is no longer linked to ${f.projectName ?? "the project"}.` });
      load();
    } catch (e) {
      toast({ kind: "error", title: "Could not unlink", body: e instanceof Error ? e.message : undefined });
    } finally { setBusy(null); }
  };

  const u = data?.usage;
  const share = u ? Math.min(1, u.used / u.limit) : 0;

  return (
    <section aria-labelledby="saved-h" data-testid="saved-files">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="saved-h" className="text-[17px] font-semibold tracking-tight">Saved files</h2>
          <p className="mt-1 text-[13px] text-muted">Exports you kept with “Save to my files”. They stay until you delete them.</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Select aria-label="Filter saved files by project" value={project} onChange={(e) => setProject(e.target.value)} className="sm:w-48">
            <option value="">All projects</option>
            <option value="none">Unlinked files</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
          <Select aria-label="Filter saved files by format" value={ext} onChange={(e) => setExt(e.target.value)} className="sm:w-36">
            <option value="">All formats</option>
            {Object.keys(SAVED_EXPORT_TYPES).map((x) => <option key={x} value={x}>{x.toUpperCase()}</option>)}
          </Select>
        </div>
      </div>

      {u && (
        <div className="mt-4 rounded-xl border border-border bg-surface px-4 py-3" data-testid="saved-usage">
          <div className="flex justify-between text-xs text-muted">
            <span><span className="font-mono font-medium text-fg">{formatBytes(u.used)}</span> of {formatBytes(u.limit)} used · {u.count} {u.count === 1 ? "file" : "files"}</span>
            <span>{formatBytes(Math.max(0, u.limit - u.used))} left · up to {formatBytes(u.fileLimit)} per file</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-label="Saved files storage used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}>
            <div className={share > 0.9 ? "h-full bg-danger" : share > 0.75 ? "h-full bg-warning" : "h-full bg-accent"} style={{ width: `${Math.max(share * 100, share > 0 ? 1 : 0)}%` }} />
          </div>
          {share > 0.9 && <p className="mt-1.5 text-xs text-danger">Almost full. Delete saved files you no longer need to make room for new ones.</p>}
        </div>
      )}

      <div className="mt-4 overflow-hidden rounded-2xl border border-border bg-surface">
        {error ? (
          <div className="p-6 text-center text-sm"><p className="text-muted">{error}</p><Button variant="outline" size="sm" className="mt-3" onClick={load}>Retry</Button></div>
        ) : data === null ? (
          <div className="space-y-2 p-4">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-10" />)}</div>
        ) : !data.enabled && data.files.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted">Saving files is not available on this server. Downloads work as usual.</p>
        ) : data.files.length === 0 ? (
          <EmptyState icon={<CloudUpload />} title={project || ext ? "No saved files match these filters" : "No saved files yet"} body={project || ext ? undefined : "Use “Save to my files” next to any download in the studio to keep a file here."} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-[13px]">
              <thead className="border-b border-border bg-surface-2/60 text-left">
                <tr>
                  <th className="eyebrow px-4 py-2.5 font-normal">File</th>
                  <th className="eyebrow px-4 py-2.5 font-normal">Format</th>
                  <th className="eyebrow px-4 py-2.5 text-right font-normal">Size</th>
                  <th className="eyebrow px-4 py-2.5 text-right font-normal">Saved</th>
                  <th className="eyebrow px-4 py-2.5 font-normal">Project</th>
                  <th className="px-4 py-2.5 text-right font-medium"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.files.map((f) => (
                  <tr key={f.id} data-testid="saved-file" className="transition-colors hover:bg-surface-2/50">
                    <td className="max-w-[280px] px-4 py-3">
                      <p className="truncate font-medium" title={f.name}>{f.name}</p>
                      <p className="truncate text-xs text-subtle" title={f.note ?? undefined}>{KIND_LABELS[f.kind]}{f.note ? ` · ${f.note}` : ""}</p>
                    </td>
                    <td className="px-4 py-3"><span className="rounded border border-border bg-surface-2/60 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-muted">{f.ext}</span></td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-muted">{formatBytes(f.sizeBytes)}</td>
                    <td className="px-4 py-3 text-right text-muted" title={new Date(f.createdAt).toLocaleString()}>{timeAgo(f.createdAt)}</td>
                    <td className="px-4 py-3">
                      {f.projectId && f.projectName
                        ? <Link href={`/studio/${f.projectId}`} className="inline-flex items-center gap-1.5 text-fg hover:text-accent"><span className="size-1.5 rounded-full bg-accent" />{f.projectName}</Link>
                        : <span className="rounded-full border border-border px-2 py-0.5 text-[11px] text-subtle">Unlinked</span>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <Button size="xs" variant="ghost" aria-label={`Download ${f.name}`} title="Download" icon={<Download className="size-4" />} loading={busy === `dl:${f.id}`} onClick={() => void download(f)} />
                        <Button size="xs" variant="ghost" aria-label={`Rename ${f.name}`} title="Rename" icon={<PencilLine className="size-4" />} onClick={() => setRenaming(f)} />
                        <Button size="xs" variant="ghost" aria-label={`Link ${f.name} to a project`} title="Link to a project" icon={<Link2 className="size-4" />} onClick={() => setLinking(f)} />
                        {f.projectId && <Button size="xs" variant="ghost" aria-label={`Unlink ${f.name}`} title="Unlink from the project" icon={<Link2Off className="size-4" />} loading={busy === `un:${f.id}`} onClick={() => void unlink(f)} />}
                        <Button size="xs" variant="ghost" aria-label={`Delete ${f.name}`} title="Delete" icon={<Trash2 className="size-4 text-danger" />} onClick={() => setDeleting(f)} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <RenameDialog file={renaming} onClose={() => setRenaming(null)} onDone={() => { setRenaming(null); load(); }} />
      <LinkDialog file={linking} projects={projects} onClose={() => setLinking(null)} onDone={() => { setLinking(null); load(); }} />
      <DeleteDialog file={deleting} onClose={() => setDeleting(null)} onDone={() => { setDeleting(null); load(); }} />
    </section>
  );
}

function RenameDialog({ file, onClose, onDone }: { file: SavedExportDto | null; onClose: () => void; onDone: () => void }) {
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [forId, setForId] = useState<string | null>(null);
  if (file && file.id !== forId) { setForId(file.id); setName(file.name); setErr(""); }
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || busy) return;
    if (!name.trim()) { setErr("Enter a name."); return; }
    setBusy(true);
    try {
      await api(`/api/saved-exports/${file.id}`, { method: "PATCH", body: { name: name.trim() } });
      toast({ kind: "success", title: "File renamed" });
      onDone();
    } catch (e2) { setErr(e2 instanceof Error ? e2.message : "Could not rename."); } finally { setBusy(false); }
  };
  return (
    <Dialog open={!!file} onClose={onClose} title="Rename saved file" description="The name shown here. The file keeps its original file name when downloaded.">
      <form onSubmit={submit} className="space-y-5">
        <Field label="Name" error={err}>{(id, d) => <Input id={id} value={name} onChange={(e) => { setName(e.target.value); setErr(""); }} aria-invalid={!!err} aria-describedby={d} autoFocus maxLength={200} />}</Field>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Save</Button>
        </div>
      </form>
    </Dialog>
  );
}

function LinkDialog({ file, projects, onClose, onDone }: { file: SavedExportDto | null; projects: ProjectDto[]; onClose: () => void; onDone: () => void }) {
  const { toast } = useToast();
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [forId, setForId] = useState<string | null>(null);
  if (file && file.id !== forId) { setForId(file.id); setTarget(file.projectId ?? ""); }
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || busy) return;
    setBusy(true);
    try {
      await api(`/api/saved-exports/${file.id}`, { method: "PATCH", body: { projectId: target || null } });
      const p = projects.find((x) => x.id === target);
      toast({ kind: "success", title: p ? `Linked to ${p.name}` : "Unlinked" });
      onDone();
    } catch (e2) { toast({ kind: "error", title: "Could not link", body: e2 instanceof Error ? e2.message : undefined }); } finally { setBusy(false); }
  };
  return (
    <Dialog open={!!file} onClose={onClose} title="Link to a project" description={file ? `Choose the project “${file.name}” belongs to.` : undefined}>
      <form onSubmit={submit} className="space-y-5">
        <Field label="Project">{(id) => (
          <Select id={id} value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">No project (unlinked)</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        )}</Field>
        {projects.length === 0 && <p className="text-xs text-muted">You have no projects yet. Save a project in the studio to link files to it.</p>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Save</Button>
        </div>
      </form>
    </Dialog>
  );
}

function DeleteDialog({ file, onClose, onDone }: { file: SavedExportDto | null; onClose: () => void; onDone: () => void }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const del = async () => {
    if (!file || busy) return;
    setBusy(true);
    try {
      await api(`/api/saved-exports/${file.id}`, { method: "DELETE" });
      toast({ kind: "success", title: `Deleted “${file.name}”`, body: `${formatBytes(file.sizeBytes)} freed.` });
      onDone();
    } catch (e) { toast({ kind: "error", title: "Could not delete", body: e instanceof Error ? e.message : undefined }); } finally { setBusy(false); }
  };
  return (
    <Dialog
      open={!!file}
      onClose={onClose}
      title="Delete this saved file?"
      description={file ? `“${file.name}” (${formatBytes(file.sizeBytes)}) will be removed from your saved files. This can’t be undone.` : undefined}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="danger" onClick={del} loading={busy}>Delete file</Button></>}
    />
  );
}
