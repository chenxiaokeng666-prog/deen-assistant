import type { ReactNode } from "react";
import { LogoMark } from "@/components/logo";
import { GeoPattern } from "@/components/geo-pattern";

export function PageHero({ eyebrow, title, subtitle, children }: { eyebrow?: string; title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <section className="relative overflow-hidden border-b bg-gradient-to-b from-primary/10 via-background to-background">
      <GeoPattern />
      <div className="relative mx-auto w-full max-w-5xl px-4 py-12 md:py-16 text-center space-y-4">
        <LogoMark className="h-16 w-16 md:h-20 md:w-20 mx-auto rounded-2xl shadow-lg" />
        {eyebrow && <p className="text-xs md:text-sm font-semibold uppercase tracking-widest text-primary">{eyebrow}</p>}
        <h1 className="text-3xl md:text-5xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="text-muted-foreground text-base md:text-lg max-w-2xl mx-auto">{subtitle}</p>}
        {children && <div className="flex flex-wrap justify-center gap-3 pt-2">{children}</div>}
      </div>
    </section>
  );
}

export function Section({ title, description, children, className }: { title?: string; description?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`mx-auto w-full max-w-6xl px-4 md:px-8 py-8 md:py-10 space-y-6 ${className ?? ""}`}>
      {(title || description) && (
        <div className="space-y-2 text-center">
          {title && <h2 className="text-2xl md:text-3xl font-bold tracking-tight">{title}</h2>}
          {description && <p className="text-muted-foreground max-w-2xl mx-auto">{description}</p>}
        </div>
      )}
      {children}
    </section>
  );
}
