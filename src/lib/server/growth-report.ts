/**
 * Owner-facing growth report from data TOPOLUMA already stores. Read-only, aggregate only: it
 * counts accounts, projects, logged exports, saved files and share links, and splits them by the
 * optional sign-up answer. It prints no names or email addresses.
 *
 * What it cannot see (by design, see the privacy page): anything done without an account, and
 * terrain generation itself, which runs in the browser and is not logged anywhere.
 */
export type Query = (text: string, params: unknown[]) => Promise<Record<string, unknown>[]>;

export interface GrowthReportOptions {
  /** the window, in days, for "new" figures (default 7) */
  days?: number;
  /** the end of the window (default: now) */
  now?: Date;
  /** accounts left out, e.g. the founder's own test accounts */
  excludeEmails?: string[];
}

export interface SourceRow { source: string; users: number; withProject: number; withExport: number; returning: number; activated: number }

export interface GrowthReport {
  window: { days: number; from: string; to: string };
  users: { total: number; new: number; verified: number };
  projects: { total: number; new: number; usersWithProject: number };
  exports: { new: number; usersExporting: number; formats: { format: string; count: number }[] };
  savedFiles: { new: number };
  shareLinks: { new: number };
  returningUsers: { total: number; inWindow: number };
  activatedUsers: { total: number };
  sources: SourceRow[];
  otherAnswers: string[];
  notMeasured: string[];
}

const n = (v: unknown) => Number(v ?? 0);

/** Every activity date per user: sign-ins, projects saved or changed, exports logged, files saved. */
const ACTIVITY = `
  select user_id, created_at::date as d from sessions
  union select user_id, created_at::date from projects
  union select user_id, updated_at::date from projects
  union select user_id, created_at::date from exports
  union select user_id, created_at::date from saved_exports`;

export async function growthReport(q: Query, o: GrowthReportOptions = {}): Promise<GrowthReport> {
  const days = o.days ?? 7;
  const to = o.now ?? new Date();
  const from = new Date(to.getTime() - days * 86_400_000);
  const excl = (o.excludeEmails ?? []).map((e) => e.trim().toLowerCase()).filter(Boolean);
  // the accounts counted: everyone except the excluded addresses
  const U = `u as (select id, created_at, email_verified_at, signup_source, signup_source_other from users where not (lower(email) = any($1::text[])))`;
  const one = async (sql: string, params: unknown[] = []) => (await q(`with ${U} ${sql}`, [excl, ...params]))[0] ?? {};

  const users = await one(`select count(*) total, count(*) filter (where created_at >= $2 and created_at < $3) new, count(email_verified_at) verified from u`, [from, to]);
  const projects = await one(`select count(*) total, count(*) filter (where p.created_at >= $2 and p.created_at < $3) new, count(distinct p.user_id) users from projects p join u on u.id = p.user_id`, [from, to]);
  const exports = await one(`select count(*) new, count(distinct e.user_id) users from exports e join u on u.id = e.user_id where e.created_at >= $2 and e.created_at < $3`, [from, to]);
  const formats = await q(`with ${U} select f as format, count(*) count from exports e join u on u.id = e.user_id, unnest(e.formats) f where e.created_at >= $2 and e.created_at < $3 group by f order by count(*) desc, f`, [excl, from, to]);
  const saved = await one(`select count(*) new from saved_exports s join u on u.id = s.user_id where s.created_at >= $2 and s.created_at < $3`, [from, to]);
  const shares = await one(`select count(*) new from share_links s join u on u.id = s.user_id where s.created_at >= $2 and s.created_at < $3`, [from, to]);
  // returning: active on a later day than the day the account was created
  const returning = await one(`, a as (${ACTIVITY}) select count(distinct a.user_id) total, count(distinct a.user_id) filter (where a.d >= $2::date and a.d < $3::date) in_window from a join u on u.id = a.user_id where a.d > u.created_at::date`, [from, to]);
  // activated: a project saved within 14 days of signing up, and active on two or more days
  const activated = await one(`, a as (${ACTIVITY}) select count(*) total from u
    where exists (select 1 from projects p where p.user_id = u.id and p.created_at < u.created_at + interval '14 days')
      and (select count(distinct d) from a where a.user_id = u.id) >= 2`);
  const sources = await q(`with ${U}, a as (${ACTIVITY})
    select coalesce(u.signup_source, '(not answered)') source, count(*) users,
      count(*) filter (where exists (select 1 from projects p where p.user_id = u.id)) with_project,
      count(*) filter (where exists (select 1 from exports e where e.user_id = u.id)) with_export,
      count(*) filter (where exists (select 1 from a where a.user_id = u.id and a.d > u.created_at::date)) came_back,
      count(*) filter (where exists (select 1 from projects p where p.user_id = u.id and p.created_at < u.created_at + interval '14 days')
        and (select count(distinct d) from a where a.user_id = u.id) >= 2) activated
    from u group by 1 order by count(*) desc, 1`, [excl]);
  const other = await q(`with ${U} select signup_source_other t from u where signup_source = 'other' and signup_source_other is not null and created_at >= $2 and created_at < $3 order by created_at desc limit 50`, [excl, from, to]);

  return {
    window: { days, from: from.toISOString(), to: to.toISOString() },
    users: { total: n(users.total), new: n(users.new), verified: n(users.verified) },
    projects: { total: n(projects.total), new: n(projects.new), usersWithProject: n(projects.users) },
    exports: { new: n(exports.new), usersExporting: n(exports.users), formats: formats.map((r) => ({ format: String(r.format), count: n(r.count) })) },
    savedFiles: { new: n(saved.new) },
    shareLinks: { new: n(shares.new) },
    returningUsers: { total: n(returning.total), inWindow: n(returning.in_window) },
    activatedUsers: { total: n(activated.total) },
    sources: sources.map((r) => ({ source: String(r.source), users: n(r.users), withProject: n(r.with_project), withExport: n(r.with_export), returning: n(r.came_back), activated: n(r.activated) })),
    otherAnswers: other.map((r) => String(r.t)),
    notMeasured: [
      "Visitors and page views: no analytics (privacy policy). Page requests are not visitors.",
      "Anything done without an account: generating, sections, analysis and downloads by guests are not logged.",
      "Terrain generation: runs in the browser and is not logged, even for signed-in users. Saved projects are the closest proxy.",
      "Exports by signed-in users are logged; a logged export means the file was produced, not that it was opened or used.",
      "The sign-up answer is self-reported and optional; '(not answered)' includes every account created before the question existed.",
    ],
  };
}

export function formatGrowthReport(r: GrowthReport): string {
  const pad = (s: string | number, w: number) => String(s).padStart(w);
  const lines = [
    `TOPOLUMA growth report — last ${r.window.days} days (${r.window.from.slice(0, 10)} to ${r.window.to.slice(0, 10)})`,
    "",
    `Registered users       total ${r.users.total}, new ${r.users.new}, email confirmed ${r.users.verified}`,
    `Saved projects         total ${r.projects.total}, new ${r.projects.new}; users with a project ${r.projects.usersWithProject}`,
    `Exports (signed in)    new ${r.exports.new} by ${r.exports.usersExporting} users${r.exports.formats.length ? ` — ${r.exports.formats.map((f) => `${f.format} ${f.count}`).join(", ")}` : ""}`,
    `Saved files            new ${r.savedFiles.new}`,
    `Share links            new ${r.shareLinks.new}`,
    `Returning users        total ${r.returningUsers.total}, active again in this window ${r.returningUsers.inWindow}`,
    `Activated users        ${r.activatedUsers.total} (project within 14 days of sign-up and active on 2+ days)`,
    "",
    "By sign-up answer (all time)      users  project  export  returning  activated",
    ...r.sources.map((s) => `  ${s.source.padEnd(31)}${pad(s.users, 6)}${pad(s.withProject, 9)}${pad(s.withExport, 8)}${pad(s.returning, 11)}${pad(s.activated, 11)}`),
  ];
  if (r.otherAnswers.length) lines.push("", "'Other' answers in this window:", ...r.otherAnswers.map((t) => `  - ${t}`));
  lines.push("", "Not measured:", ...r.notMeasured.map((t) => `  - ${t}`));
  return lines.join("\n");
}
