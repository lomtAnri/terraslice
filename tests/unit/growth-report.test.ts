import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { formatGrowthReport, growthReport, type Query } from "@/lib/server/growth-report";

const NOW = new Date("2026-11-30T12:00:00Z");
const day = (d: number, h = 10) => new Date(Date.UTC(2026, 10, d, h));

describe("owner growth report on a real migrated database", () => {
  let q: Query;
  let writes: string[];

  beforeAll(async () => {
    const client = new PGlite();
    const d = drizzle(client, { schema });
    await migrate(d, { migrationsFolder: "./drizzle" });
    writes = [];
    q = async (text, params) => {
      if (!/^\s*with\b/i.test(text)) writes.push(text);
      return (await client.query<Record<string, unknown>>(text, params)).rows;
    };
    const U = schema.users;
    const [ana, ben, cat, dan, me] = await d.insert(U).values([
      // signed up in the window via LinkedIn, saved a project, exported, came back two days later
      { email: "ana@example.com", name: "Ana", passwordHash: "x", signupSource: "linkedin", createdAt: day(26), emailVerifiedAt: day(26) },
      // signed up in the window, answered "Other", never saved anything
      { email: "ben@example.com", name: "Ben", passwordHash: "x", signupSource: "other", signupSourceOther: "a talk", createdAt: day(27) },
      // older account (before the question), saved a project long ago, exported in the window
      { email: "cat@example.com", name: "Cat", passwordHash: "x", createdAt: day(1) },
      // in the window, did not answer, saved a project the same day only
      { email: "dan@example.com", name: "Dan", passwordHash: "x", createdAt: day(28) },
      // the founder's own test account, left out
      { email: "Me@Topoluma.com", name: "Me", passwordHash: "x", signupSource: "friend", createdAt: day(28) },
    ]).returning();
    const proj = { area: { center: [44.8, 41.7] as [number, number], width: 500, height: 500 }, areaKm2: 0.25, settings: DEFAULT_SETTINGS };
    await d.insert(schema.projects).values([
      { ...proj, userId: ana.id, name: "A", createdAt: day(26), updatedAt: day(28) },
      { ...proj, userId: cat.id, name: "C", createdAt: day(2), updatedAt: day(2) },
      { ...proj, userId: dan.id, name: "D", createdAt: day(28), updatedAt: day(28) },
      { ...proj, userId: me.id, name: "M", createdAt: day(28), updatedAt: day(29) },
    ]);
    await d.insert(schema.exportsLog).values([
      { userId: ana.id, formats: ["dxf2d", "pdf"], fileName: "a.zip", sizeBytes: 10, createdAt: day(28) },
      { userId: cat.id, formats: ["stl"], fileName: "c.stl", sizeBytes: 10, createdAt: day(29) },
      { userId: cat.id, formats: ["dxf2d"], fileName: "c.dxf", sizeBytes: 10, createdAt: day(5) },
      { userId: me.id, formats: ["ifc"], fileName: "m.ifc", sizeBytes: 10, createdAt: day(29) },
    ]);
    void ben;
  }, 60_000);

  it("counts accounts, projects, exports and returning users, without the excluded accounts", async () => {
    const r = await growthReport(q, { days: 7, now: NOW, excludeEmails: ["me@topoluma.com"] });
    expect(r.users).toEqual({ total: 4, new: 3, verified: 1 });
    expect(r.projects).toEqual({ total: 3, new: 2, usersWithProject: 3 });
    expect(r.exports.new).toBe(2);
    expect(r.exports.usersExporting).toBe(2);
    expect(r.exports.formats).toEqual([{ format: "dxf2d", count: 1 }, { format: "pdf", count: 1 }, { format: "stl", count: 1 }]);
    // Ana came back on the 28th; Cat was active again on the 2nd, 5th and 29th; Dan only on his first day
    expect(r.returningUsers).toEqual({ total: 2, inWindow: 2 });
    // Ana (project within 14 days, active on 26th and 28th) and Cat (project on day 2, active on several days)
    expect(r.activatedUsers.total).toBe(2);
    expect(r.otherAnswers).toEqual(["a talk"]);
    const bySource = Object.fromEntries(r.sources.map((s) => [s.source, s]));
    expect(bySource.linkedin).toMatchObject({ users: 1, withProject: 1, withExport: 1, returning: 1, activated: 1 });
    expect(bySource.other).toMatchObject({ users: 1, withProject: 0, withExport: 0 });
    expect(bySource["(not answered)"]).toMatchObject({ users: 2, withProject: 2, withExport: 1 });
    expect(bySource.friend).toBeUndefined();
  });

  it("prints aggregates only (no names or email addresses) and says what it cannot measure", async () => {
    const text = formatGrowthReport(await growthReport(q, { days: 7, now: NOW, excludeEmails: ["me@topoluma.com"] }));
    for (const secret of ["ana@example.com", "Ana", "Ben", "Me@Topoluma.com"]) expect(text).not.toContain(secret);
    expect(text).toContain("Registered users");
    expect(text).toContain("Terrain generation: runs in the browser and is not logged");
    expect(writes).toEqual([]);
  });
});
