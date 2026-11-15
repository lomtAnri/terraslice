import type { Metadata } from "next";
import Link from "next/link";
import { LogoMark } from "@/components/site/logo";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main id="main" className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <Link href="/" aria-label="TOPOLUMA home"><LogoMark className="size-10" /></Link>
      <p className="mt-8 font-mono text-sm text-accent">404</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">This page is off the map</h1>
      <p className="mt-3 max-w-md text-muted">The link may be broken, or the project may have been deleted or belong to another account.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <ButtonLink href="/">Go home</ButtonLink>
        <ButtonLink href="/studio" variant="outline">Open the studio</ButtonLink>
      </div>
    </main>
  );
}
