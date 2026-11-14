import Link from "next/link";
import { Logo } from "@/components/site/logo";
import { ThemeToggle } from "@/components/site/theme-toggle";

/** Contour lines for the brand panel, generated so they never look like clip art. */
function PanelContours() {
  const lines = Array.from({ length: 16 }, (_, i) => {
    const r = 40 + i * 34, cx = 360 - i * 6, cy = 330 + i * 4;
    return `M${cx - r} ${cy}C${cx - r} ${cy - r * 0.95} ${cx - r * 0.35} ${cy - r * 1.05} ${cx + r * 0.15} ${cy - r * 0.92}C${cx + r * 0.75} ${cy - r * 0.8} ${cx + r} ${cy - r * 0.3} ${cx + r * 0.96} ${cy + r * 0.12}C${cx + r * 0.9} ${cy + r * 0.72} ${cx + r * 0.3} ${cy + r * 0.98} ${cx - r * 0.25} ${cy + r * 0.9}C${cx - r * 0.78} ${cy + r * 0.82} ${cx - r} ${cy + r * 0.45} ${cx - r} ${cy}Z`;
  });
  return (
    <svg aria-hidden="true" viewBox="0 0 600 800" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full">
      {lines.map((d, i) => <path key={i} d={d} fill="none" stroke={i % 5 === 0 ? "#c3a274" : "#34312d"} strokeWidth={i % 5 === 0 ? 1.4 : 0.8} />)}
      <ellipse cx="362" cy="328" rx="18" ry="14" fill="#86ad8f" />
    </svg>
  );
}

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="flex min-h-dvh flex-col">
        <header className="flex w-full items-center justify-between px-5 py-4 sm:px-8">
          <Logo />
          <ThemeToggle />
        </header>
        <main id="main" className="flex flex-1 items-center justify-center px-5 py-10">
          <div className="w-full max-w-[380px] animate-rise">{children}</div>
        </main>
        <footer className="px-5 py-6 text-center text-xs text-subtle">
          <Link href="/privacy" className="hover:text-fg">Privacy</Link> · <Link href="/terms" className="hover:text-fg">Terms</Link>
        </footer>
      </div>
      <aside aria-hidden="true" className="relative hidden overflow-hidden border-l border-border bg-[#141618] lg:block">
        <PanelContours />
        <div className="absolute inset-x-0 bottom-0 p-10 text-[#ecebe6]">
          <p className="eyebrow !text-[#86ad8f]">Terrain intelligence</p>
          <p className="mt-3 max-w-md text-2xl font-semibold leading-snug tracking-tight">Contours, context, sections and analysis for any place on Earth.</p>
          <p className="mt-4 font-mono text-xs text-[#6e7472]">41.6931° N · 44.8015° E · 512 m</p>
        </div>
      </aside>
    </div>
  );
}
