import { newId, type Plan, type PlanElement } from "../plan/model";
import type { Settings } from "../settings";
import { isVolume } from "./feasibility";
import { MAX_SCENARIOS, newScenario, type Scenario } from "./model";

/**
 * Scenario operations on the project settings. The active scenario's volumes are the plan's
 * buildings; the others keep theirs in settings.massing. Locked buildings and zones belong to the
 * site, so they stay in the plan whichever scenario is active. Everything here is deterministic.
 */

/** Buildings that move with the scenario: unlocked building volumes. */
export const swaps = (e: PlanElement) => isVolume(e) && !e.locked;

const stamp = (s: Scenario, now: Date): Scenario => ({ ...s, updatedAt: now.toISOString() });

/** The volumes of a scenario as the feasibility sees them (stored ones plus the site's locked buildings). */
export function scenarioVolumes(settings: Settings, id: string): PlanElement[] {
  const m = settings.massing;
  const visible = new Set(settings.plan.layers.filter((l) => l.visible).map((l) => l.id));
  const live = settings.plan.elements.filter((e) => isVolume(e) && visible.has(e.layer));
  if (id === m.active) return live;
  const s = m.scenarios.find((x) => x.id === id);
  if (!s) return [];
  return [...live.filter((e) => e.locked), ...s.buildings];
}

function onLayers(plan: Plan, els: PlanElement[]): PlanElement[] {
  const ids = new Set(plan.layers.map((l) => l.id));
  const fallback = ids.has("buildings") ? "buildings" : plan.active;
  return els.map((e) => (ids.has(e.layer) ? e : { ...e, layer: fallback }));
}

/** Copies with new ids (and new groups), so two scenarios never share an element. */
export function cloneBuildings(els: PlanElement[]): PlanElement[] {
  const groups = new Map<string, string>();
  return els.map((e) => ({ ...structuredClone(e), id: newId(), group: e.group ? groups.get(e.group) ?? (groups.set(e.group, newId("g")), groups.get(e.group)) : undefined }));
}

/** Make another scenario active: the plan's buildings are stored in the current one and the other's come in. */
export function switchScenario(settings: Settings, to: string, now = new Date()): Settings {
  const m = settings.massing;
  if (to === m.active) return settings;
  const target = m.scenarios.find((s) => s.id === to);
  if (!target) return settings;
  const outgoing = settings.plan.elements.filter(swaps);
  const kept = settings.plan.elements.filter((e) => !swaps(e));
  const plan: Plan = { ...settings.plan, elements: [...kept, ...onLayers(settings.plan, target.buildings)] };
  const scenarios = m.scenarios.map((s) => (s.id === m.active ? stamp({ ...s, buildings: outgoing }, now) : s.id === to ? { ...s, buildings: [] } : s));
  return { ...settings, plan, massing: { ...m, scenarios, active: to } };
}

/** A new scenario, empty or as a copy of the active one; it is not made active. */
export function addScenario(settings: Settings, name: string, copy: boolean, now = new Date()): { settings: Settings; id: string } | null {
  const m = settings.massing;
  if (m.scenarios.length >= MAX_SCENARIOS) return null;
  const cur = m.scenarios.find((s) => s.id === m.active) ?? m.scenarios[0];
  const s = newScenario(name, copy ? { assumptions: cur.assumptions, mix: cur.mix, targets: cur.targets, buildings: cloneBuildings(settings.plan.elements.filter(swaps)) } : { assumptions: cur.assumptions, mix: cur.mix }, now);
  return { settings: { ...settings, massing: { ...m, scenarios: [...m.scenarios, s] } }, id: s.id };
}

/** A copy of any scenario, placed after it. */
export function duplicateScenario(settings: Settings, id: string, now = new Date()): { settings: Settings; id: string } | null {
  const m = settings.massing;
  const src = m.scenarios.find((s) => s.id === id);
  if (!src || m.scenarios.length >= MAX_SCENARIOS) return null;
  const buildings = cloneBuildings(id === m.active ? settings.plan.elements.filter(swaps) : src.buildings);
  const copy = newScenario(uniqueName(m.scenarios, `${src.name} copy`), { assumptions: src.assumptions, mix: src.mix, targets: src.targets, buildings, note: src.note }, now);
  const at = m.scenarios.findIndex((s) => s.id === id);
  const scenarios = [...m.scenarios.slice(0, at + 1), copy, ...m.scenarios.slice(at + 1)];
  return { settings: { ...settings, massing: { ...m, scenarios } }, id: copy.id };
}

export function renameScenario(settings: Settings, id: string, name: string, now = new Date()): Settings {
  const n = name.trim().slice(0, 60);
  if (!n) return settings;
  return { ...settings, massing: { ...settings.massing, scenarios: settings.massing.scenarios.map((s) => (s.id === id ? stamp({ ...s, name: n }, now) : s)) } };
}

/** Remove a scenario (never the last one); removing the active one switches to its neighbour first. */
export function deleteScenario(settings: Settings, id: string, now = new Date()): Settings {
  const m = settings.massing;
  if (m.scenarios.length <= 1 || !m.scenarios.some((s) => s.id === id)) return settings;
  let next = settings;
  if (id === m.active) {
    const i = m.scenarios.findIndex((s) => s.id === id);
    const other = m.scenarios[i + 1] ?? m.scenarios[i - 1];
    next = switchScenario(settings, other.id, now);
  }
  return { ...next, massing: { ...next.massing, scenarios: next.massing.scenarios.filter((s) => s.id !== id) } };
}

/** Change the active scenario's assumptions, mix, targets or note. */
export function patchActive(settings: Settings, patch: Partial<Pick<Scenario, "assumptions" | "mix" | "targets" | "note">>, now = new Date()): Settings {
  const m = settings.massing;
  return { ...settings, massing: { ...m, scenarios: m.scenarios.map((s) => (s.id === m.active ? stamp({ ...s, ...patch }, now) : s)) } };
}

export function uniqueName(list: { name: string }[], want: string): string {
  const names = new Set(list.map((s) => s.name));
  if (!names.has(want)) return want.slice(0, 60);
  for (let i = 2; i < 100; i++) { const n = `${want} ${i}`.slice(0, 60); if (!names.has(n)) return n; }
  return want.slice(0, 60);
}

/** The next free letter name: Scenario B, C, … */
export function nextScenarioName(list: { name: string }[]): string {
  for (let i = 0; i < 26; i++) { const n = `Scenario ${String.fromCharCode(65 + i)}`; if (!list.some((s) => s.name === n)) return n; }
  return uniqueName(list, "Scenario");
}
