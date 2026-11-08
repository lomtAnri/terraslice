/**
 * Plans and what they include. Prices are the proposed ones from the launch brief and are shown
 * as planned while billing is off (`BILLING_ENABLED` unset): during that time every account has
 * everything, exactly as before billing existed.
 */

export type PlanId = "free" | "pro" | "studio";

export interface PlanInfo {
  id: PlanId;
  name: string;
  /** proposed monthly price in US dollars, null = free */
  price: number | null;
  /** introductory price for early customers, if any */
  earlyPrice?: number;
  blurb: string;
  features: string[];
  limits: { projects: number; vectorExports: boolean; teamSeats: number };
}

export const PLANS: Record<PlanId, PlanInfo> = {
  free: {
    id: "free", name: "Free", price: null,
    blurb: "Try the whole workflow on small sites.",
    features: ["Up to 3 saved projects", "Terrain, contours, OpenStreetMap layers", "Sections, sun and site analysis", "DXF and PDF exports"],
    limits: { projects: 3, vectorExports: true, teamSeats: 1 },
  },
  pro: {
    id: "pro", name: "Pro", price: 19.99, earlyPrice: 9.99,
    blurb: "For architects and students who work on sites every week.",
    features: ["Unlimited projects", "Every export format, A0 sheets", "Site plan editor with presentation sheets", "Imported files kept with projects"],
    limits: { projects: 500, vectorExports: true, teamSeats: 1 },
  },
  studio: {
    id: "studio", name: "Studio", price: 49.99,
    blurb: "For practices. Team features are planned and not available yet.",
    features: ["Everything in Pro", "Priority support", "Team workspaces (planned)"],
    limits: { projects: 2000, vectorExports: true, teamSeats: 5 },
  },
};

export const isPlanId = (v: unknown): v is PlanId => v === "free" || v === "pro" || v === "studio";

/** Statuses from the provider that keep the paid plan's features. */
export const ACTIVE_STATUSES = new Set(["active", "trialing", "past_due"]);
