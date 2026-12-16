import Link from "next/link";
import type { ShipDef } from "@/lib/game/config";
import { cn } from "@/lib/utils";

export function RiftMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      aria-hidden="true"
      className={cn("size-8", className)}
      fill="none"
    >
      <defs>
        <linearGradient id="rift-mark-gradient" x1="4" y1="2" x2="36" y2="38">
          <stop stopColor="#3dffe0" />
          <stop offset="0.33" stopColor="#ffd23d" />
          <stop offset="0.66" stopColor="#ff46d2" />
          <stop offset="1" stopColor="#8b5cf6" />
        </linearGradient>
      </defs>
      <path
        d="M20 2.5 36 11.5v17L20 37.5 4 28.5v-17z"
        stroke="url(#rift-mark-gradient)"
        strokeWidth="2"
      />
      <path
        d="M20 9 29 14.5v11L20 31l-9-5.5v-11z"
        fill="url(#rift-mark-gradient)"
        opacity="0.16"
      />
      <path
        d="M24.5 12.5 17 20l7.5 7.5"
        stroke="url(#rift-mark-gradient)"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BrandLink({
  href = "/",
  className,
  markOnlyOnMobile = false,
}: {
  href?: string;
  className?: string;
  markOnlyOnMobile?: boolean;
}) {
  return (
    <Link href={href} className={cn("group flex shrink-0 items-center gap-2.5", className)}>
      <span className="relative grid size-9 shrink-0 place-items-center rounded-xl border border-fuchsia-300/25 bg-fuchsia-400/5">
        <span className="absolute inset-0 rounded-xl bg-fuchsia-400/10 blur-md transition-opacity group-hover:opacity-100 opacity-60" />
        <RiftMark className="relative size-6" />
      </span>
      <span
        className={cn(
          "font-display text-lg font-bold tracking-[0.18em] text-foreground",
          markOnlyOnMobile && "hidden sm:inline",
        )}
      >
        CRYSTAL<span className="bg-gradient-to-r from-fuchsia-300 via-amber-200 to-emerald-300 bg-clip-text text-transparent"> LAND</span>
      </span>
    </Link>
  );
}

export function ShipGlyph({
  ship,
  className,
}: {
  ship: ShipDef;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 100 130"
      aria-hidden="true"
      className={cn("h-24 w-auto", className)}
      style={{ filter: `drop-shadow(0 0 16px ${ship.body}66)` }}
      fill="none"
    >
      <path d="M38 92 50 126 62 92Z" fill={ship.trail} opacity="0.62" />
      <path d="M43 92 50 116 57 92Z" fill="#f8fafc" opacity="0.7" />
      <path
        d="M50 5 89 79 65 71 50 108 35 71 11 79Z"
        fill={ship.body}
        stroke={ship.accent}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path
        d="M50 24 69 66 50 58 31 66Z"
        fill="#040a18"
        opacity="0.72"
      />
      <path
        d="M50 30 58 55 50 51 42 55Z"
        fill={ship.accent}
        opacity="0.9"
      />
    </svg>
  );
}

export function GemGlyph({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={cn("size-4", className)}
      fill="none"
    >
      <path
        d="M12 2.5 20 9l-8 12.5L4 9z"
        fill="currentColor"
        fillOpacity="0.22"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M4 9h16M12 2.5 8.5 9l3.5 12.5L15.5 9z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}
