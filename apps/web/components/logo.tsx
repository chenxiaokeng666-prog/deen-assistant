import { cn } from "@/lib/utils";

/** Deen Assistant mark: crescent + eight-pointed star on a green badge. Pure SVG, scales from 16px up. */
export function LogoMark({ className, title = "Deen Assistant" }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 128 128" className={cn("h-8 w-8 shrink-0", className)} role="img" aria-label={title} xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="dg1" x1="14" y1="6" x2="116" y2="124" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#22c55e" /><stop offset="1" stopColor="#0f7a3a" /></linearGradient>
        <linearGradient id="dg2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fde68a" /><stop offset="1" stopColor="#f59e0b" /></linearGradient>
      </defs>
      <rect width="128" height="128" rx="30" fill="url(#dg1)" />
      <rect x="4" y="4" width="120" height="120" rx="26" fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="1.5" />
      <path d="M64.00 4.00 L77.78 30.74 L106.43 21.57 L97.26 50.22 L124.00 64.00 L97.26 77.78 L106.43 106.43 L77.78 97.26 L64.00 124.00 L50.22 97.26 L21.57 106.43 L30.74 77.78 L4.00 64.00 L30.74 50.22 L21.57 21.57 L50.22 30.74 Z" fill="#fff" fillOpacity=".07" />
      <path d="M86.96 8.57 L89.46 38.54 L119.43 41.04 L100.00 64.00 L119.43 86.96 L89.46 89.46 L86.96 119.43 L64.00 100.00 L41.04 119.43 L38.54 89.46 L8.57 86.96 L28.00 64.00 L8.57 41.04 L38.54 38.54 L41.04 8.57 L64.00 28.00 Z" fill="#fff" fillOpacity=".05" />
      <path d="M57.34 32.00 A35.0 35.0 0 1 0 88.61 82.03 A29.5 29.5 0 0 1 57.34 32.00 Z" fill="#fff" />
      <path d="M82.92 38.30 L85.06 45.63 L91.76 41.96 L88.09 48.66 L95.42 50.80 L88.09 52.94 L91.76 59.64 L85.06 55.97 L82.92 63.30 L80.78 55.97 L74.08 59.64 L77.75 52.94 L70.42 50.80 L77.75 48.66 L74.08 41.96 L80.78 45.63 Z" fill="url(#dg2)" />
    </svg>
  );
}

export default function Logo({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <LogoMark className="h-8 w-8" />
      <span className="whitespace-nowrap text-lg sm:text-xl font-bold tracking-tight">Deen <span className="text-primary">Assistant</span></span>
    </div>
  );
}
