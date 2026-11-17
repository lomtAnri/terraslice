import Link from "next/link";
import { Logo } from "@/components/site/logo";

export default function ShareNotFound() {
  return (
    <main className="grid min-h-dvh place-items-center bg-bg p-6 text-center">
      <div className="max-w-sm">
        <Logo href="/" className="mx-auto mb-6 justify-center" />
        <h1 className="text-lg font-semibold tracking-tight">This link does not work</h1>
        <p className="mt-2 text-sm text-muted">It may have expired or been turned off by the person who shared it. Ask them for a new link.</p>
        <Link href="/" className="mt-6 inline-block text-sm font-medium text-accent hover:underline">Go to TOPOLUMA</Link>
      </div>
    </main>
  );
}
