import { HeaderAuth } from "./header-auth";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";

export const NAV = [
  { href: "/features", label: "Features" },
  { href: "/#formats", label: "Formats" },
  { href: "/pricing", label: "Pricing" },
  { href: "/help", label: "Guide" },
  { href: "/data-sources", label: "Data" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-bg/80 backdrop-blur-xl supports-[backdrop-filter]:bg-bg/70">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6 lg:px-8">
        <Logo />
        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {NAV.map((n) => (
            <a key={n.href} href={n.href} className="rounded-lg px-3 py-2 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-fg">
              {n.label}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          <HeaderAuth nav={NAV} />
        </div>
      </div>
    </header>
  );
}
