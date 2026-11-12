import { cn } from "@/lib/utils";

/** Decorative Islamic geometric pattern (eight-pointed stars). Purely visual; fades out toward the bottom. */
export function GeoPattern({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={cn("pointer-events-none absolute inset-0 h-full w-full text-primary/15 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]", className)}>
      <defs>
        <pattern id="geo-star" width="72" height="72" patternUnits="userSpaceOnUse">
          <path d="M36 4 L43 29 L68 36 L43 43 L36 68 L29 43 L4 36 L29 29 Z" fill="none" stroke="currentColor" strokeWidth="1" />
          <circle cx="36" cy="36" r="3" fill="none" stroke="currentColor" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#geo-star)" />
    </svg>
  );
}
