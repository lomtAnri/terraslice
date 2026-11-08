import { isPlaceholder } from "@/lib/legal";

/** A company detail; placeholders are highlighted so they cannot go live unnoticed. */
export function LegalValue({ value }: { value: string }) {
  if (!isPlaceholder(value)) return <>{value}</>;
  return <mark className="rounded bg-warning-soft px-1 font-mono text-[13px] text-warning" title="To be completed by the owner before launch">{value}</mark>;
}
