import type { ReactNode } from "react";
export function PageShell({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <div className="container max-w-3xl mx-auto p-4 py-8 space-y-6">
      <div className="space-y-1"><h1 className="text-2xl md:text-3xl font-bold text-primary">{title}</h1>{description && <p className="text-muted-foreground">{description}</p>}</div>
      {children}
    </div>
  );
}
