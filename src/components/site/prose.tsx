import type { ReactNode } from "react";

/** Long-form page wrapper with consistent typography (no typography plugin needed). */
export function Prose({ title, intro, children, updated }: { title: string; intro?: ReactNode; children: ReactNode; updated?: string }) {
  return (
    <article className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
      <header className="border-b border-border pb-8">
        <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        {intro && <p className="mt-4 text-lg text-muted">{intro}</p>}
        {updated && <p className="mt-3 text-sm text-subtle">Last updated {updated}</p>}
      </header>
      <div className="prose-body mt-8 space-y-5 text-[15px] leading-relaxed text-fg/90 [&_a]:font-medium [&_a]:text-accent hover:[&_a]:underline [&_code]:rounded [&_code]:bg-surface-2 [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[13px] [&_h2]:mt-12 [&_h2]:scroll-mt-24 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_h3]:mt-6 [&_h3]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_ol>li]:list-decimal [&_table]:w-full [&_table]:text-sm [&_td]:border-t [&_td]:border-border [&_td]:py-2 [&_td]:pr-4 [&_td]:align-top [&_th]:pb-2 [&_th]:pr-4 [&_th]:text-left [&_th]:font-medium [&_th]:text-muted [&_ul]:space-y-1.5">
        {children}
      </div>
    </article>
  );
}
