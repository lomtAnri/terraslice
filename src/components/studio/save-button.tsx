"use client";

import { CloudUpload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

/**
 * "Save to my files" next to a Download button: generates the same file and keeps it in the
 * user's saved files (object storage) instead of, not in addition to, downloading it.
 */
export function SaveButton({ onSave, saving, disabled, className, size = "md", label = "Save to my files" }: {
  onSave: () => void; saving?: boolean; disabled?: boolean; className?: string; size?: "xs" | "sm" | "md" | "lg"; label?: string;
}) {
  return (
    <Button className={cn("w-full", className)} size={size} variant="outline" icon={<CloudUpload className="size-4" />} onClick={onSave} loading={saving} disabled={disabled}
      title="Keep this file in your saved files (Dashboard → Saved files)">
      {label}
    </Button>
  );
}
