import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { activeSocialProfiles, SOCIAL_ICON_PATHS, type SocialId, type SocialProfile } from "@/lib/social";

/** A platform mark, drawn in the current text colour. */
export function SocialIcon({ id, className }: { id: SocialId; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("size-4", className)} aria-hidden="true" focusable="false">
      <path d={SOCIAL_ICON_PATHS[id]} fill="currentColor" />
    </svg>
  );
}

const external = { target: "_blank", rel: "noopener noreferrer" } as const;
const label = (p: SocialProfile) => `TOPOLUMA on ${p.label} (opens in a new tab)`;

/**
 * Icon row for the footer. Renders nothing until at least one profile URL is set in
 * src/lib/social.ts, so the site never links to an account that does not exist.
 */
export function SocialLinks({ className, profiles = activeSocialProfiles() }: { className?: string; profiles?: SocialProfile[] }) {
  if (!profiles.length) return null;
  return (
    <ul className={cn("flex flex-wrap items-center gap-2", className)} aria-label="TOPOLUMA on social media">
      {profiles.map((p) => (
        <li key={p.id}>
          <a
            href={p.url}
            {...external}
            aria-label={label(p)}
            title={p.label}
            data-social={p.id}
            className="inline-flex size-9 items-center justify-center rounded-lg border border-border bg-surface text-muted transition-colors hover:border-accent/40 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <SocialIcon id={p.id} />
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Homepage "Follow TOPOLUMA" band; hidden while no profile is configured. */
export function SocialSection({ profiles = activeSocialProfiles() }: { profiles?: SocialProfile[] }) {
  if (!profiles.length) return null;
  return (
    <section aria-labelledby="social-heading" data-testid="social-section" className="border-t border-border bg-surface">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_2fr] lg:px-8">
        <div className="max-w-md">
          <p className="eyebrow flex items-center gap-2 !text-accent"><span className="h-px w-5 bg-accent/60" />Community</p>
          <h2 id="social-heading" className="mt-3 text-balance text-3xl font-semibold tracking-[-0.025em] sm:text-4xl">Follow TOPOLUMA</h2>
          <p className="mt-4 text-muted">Release notes, workflow tips and site studies made with the studio.</p>
        </div>
        <ul className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2">
          {profiles.map((p, i) => (
            // an odd last item spans both columns, so the grid has no empty cell
            <li key={p.id} className={cn("bg-surface", profiles.length % 2 === 1 && i === profiles.length - 1 && "sm:col-span-2")}>
              <a href={p.url} {...external} aria-label={label(p)} data-social={p.id} className="group flex h-full items-center gap-4 p-5 transition-colors hover:bg-surface-2/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-bg text-fg transition-colors group-hover:border-accent/40 group-hover:text-accent">
                  <SocialIcon id={p.id} className="size-[18px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold tracking-tight">{p.label}</span>
                  <span className="block text-sm text-muted">{p.blurb}</span>
                </span>
                <ArrowUpRight className="size-4 shrink-0 text-subtle transition-colors group-hover:text-accent" aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
