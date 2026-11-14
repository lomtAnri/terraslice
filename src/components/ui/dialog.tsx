"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Accessible modal built on <dialog> (focus trap, Esc to close, inert background). */
export function Dialog({ open, onClose, title, description, children, footer, className }: { open: boolean; onClose: () => void; title: ReactNode; description?: ReactNode; children?: ReactNode; footer?: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      aria-describedby={description ? `${id}-desc` : undefined}
      onClose={onClose}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className={cn(
        "m-auto w-[min(480px,calc(100vw-2rem))] rounded-2xl border border-border bg-surface p-0 text-fg shadow-float backdrop:bg-[#0e1011]/45 backdrop:backdrop-blur-[1px] open:animate-rise",
        className,
      )}
    >
      {open && (
        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id={`${id}-title`} className="text-[17px] font-semibold tracking-tight">{title}</h2>
              {description && <p id={`${id}-desc`} className="mt-1 text-sm text-muted">{description}</p>}
            </div>
            <button type="button" onClick={onClose} className="-mr-2 -mt-1 rounded-md p-1.5 text-subtle transition-colors hover:bg-surface-2 hover:text-fg" aria-label="Close">
              <X className="size-4" />
            </button>
          </div>
          {children && <div className="mt-5">{children}</div>}
          {footer && <div className="-mx-6 -mb-6 mt-6 flex flex-wrap justify-end gap-2 rounded-b-2xl border-t border-border bg-surface-2/50 px-6 py-3.5">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}
