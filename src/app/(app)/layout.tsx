import { Plus } from "lucide-react";
import { Logo } from "@/components/site/logo";
import { ThemeToggle } from "@/components/site/theme-toggle";
import { UserMenu } from "@/components/site/user-menu";
import { AppNav } from "@/components/dashboard/app-nav";
import { ButtonLink } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // each page calls requireUser() with its own path, so the sign-in redirect returns to the right place
  const user = await getCurrentUser();
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b border-border bg-bg/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4 sm:px-6 lg:px-8">
          <Logo href="/dashboard" />
          <AppNav />
          <div className="ml-auto flex items-center gap-1.5">
            <ThemeToggle />
            <ButtonLink href="/studio" size="sm"><Plus className="size-4" /> <span className="hidden sm:inline">New project</span></ButtonLink>
            {user && <UserMenu user={user} />}
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}
