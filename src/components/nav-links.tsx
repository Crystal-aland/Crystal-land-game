"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Gamepad2, Gem, Trophy, Wrench } from "lucide-react";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/play", label: "Play", icon: Gamepad2 },
  { href: "/shop", label: "Shop", icon: Wrench },
  { href: "/leaderboard", label: "Ranks", icon: Trophy },
  { href: "/gems", label: "Gems", icon: Gem },
];

export function DesktopNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex items-center gap-1">
      {LINKS.map((link) => {
        const active = pathname === link.href;
        const Icon = link.icon;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-fuchsia-400/10 text-fuchsia-200"
                : "text-muted-foreground hover:bg-white/5 hover:text-foreground",
            )}
          >
            <Icon className="size-4" />
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function MobileNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#12041f]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-4">
        {LINKS.map((link) => {
          const active = pathname === link.href;
          const Icon = link.icon;
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-[4rem] flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                active ? "text-fuchsia-300" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className={cn("size-5", active && "drop-shadow-[0_0_8px_rgba(255,70,210,0.7)]")} />
              {link.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
