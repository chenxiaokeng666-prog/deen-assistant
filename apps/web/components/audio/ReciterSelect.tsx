"use client";
import type { ReciterInfo } from "@/hooks/use-reciter";
import { cn } from "@/lib/utils";

/** Native select (accessible, works on every phone). The API already orders popular reciters first. */
export function ReciterSelect({ value, onChange, reciters, className, label = "Reciter" }: { value: string; onChange: (id: string) => void; reciters: ReciterInfo[]; className?: string; label?: string }) {
  const popular = reciters.slice(0, 16), rest = reciters.slice(16);
  return (
    <label className={cn("flex items-center gap-2 text-sm", className)}>
      <span className="text-muted-foreground shrink-0">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}
        className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {reciters.length === 0 && <option value={value}>{value}</option>}
        <optgroup label="Popular">{popular.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</optgroup>
        {rest.length > 0 && <optgroup label="All reciters">{rest.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</optgroup>}
      </select>
    </label>
  );
}
