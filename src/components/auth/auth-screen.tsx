import Link from "next/link";
import { ArrowLeft, Crosshair, Gem, Trophy } from "lucide-react";
import { BrandLink, GemGlyph, ShipGlyph } from "@/components/brand";
import { SHIP_BY_ID } from "@/lib/game/config";
import { AuthForm } from "./auth-form";

const POINTS = [
  { icon: Crosshair, text: "Survive escalating waves and boss dreadnoughts." },
  { icon: Gem, text: "Collect gems every run and buy permanent upgrades." },
  { icon: Trophy, text: "Push your best score onto the global leaderboard." },
];

export function AuthScreen({
  mode,
  redirectTo,
}: {
  mode: "sign-in" | "sign-up";
  redirectTo: string;
}) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden border-r border-white/10 lg:flex lg:flex-col lg:justify-between lg:p-10">
        <div className="starfield animate-drift absolute inset-0 opacity-60" aria-hidden="true" />
        <div className="absolute -left-24 top-1/4 size-80 rounded-full bg-fuchsia-400/10 blur-[100px]" aria-hidden="true" />
        <div className="absolute -right-16 bottom-10 size-80 rounded-full bg-violet-500/10 blur-[100px]" aria-hidden="true" />

        <div className="relative">
          <BrandLink />
        </div>

        <div className="relative max-w-md">
          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.24em] text-fuchsia-300/80">
            Arcade space shooter
          </p>
          <h2 className="font-display text-4xl font-bold leading-tight tracking-tight text-foreground">
            Every run makes your ship stronger.
          </h2>
          <p className="mt-4 text-sm leading-6 text-muted-foreground">
            Earn gems by playing. Spend them on hull, shields, firepower and new ships. Buy gem
            packs only when you want a shortcut.
          </p>

          <div className="animate-float mt-8 flex justify-center">
            <ShipGlyph ship={SHIP_BY_ID.interceptor} className="h-44" />
          </div>

          <ul className="mt-8 space-y-3">
            {POINTS.map((point) => {
              const Icon = point.icon;
              return (
                <li key={point.text} className="flex items-start gap-3 text-sm text-muted-foreground">
                  <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-md border border-fuchsia-300/20 bg-fuchsia-400/5 text-fuchsia-300">
                    <Icon className="size-4" />
                  </span>
                  {point.text}
                </li>
              );
            })}
          </ul>
        </div>

        <p className="relative flex items-center gap-2 text-xs text-muted-foreground">
          <GemGlyph className="size-3.5 text-emerald-300" />
          Gems are the only currency. No loot boxes.
        </p>
      </aside>

      <main className="relative flex flex-col px-4 py-6 sm:px-8">
        <div className="starfield absolute inset-0 opacity-30 lg:hidden" aria-hidden="true" />
        <div className="relative flex items-center justify-between lg:justify-end">
          <div className="lg:hidden">
            <BrandLink />
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4" /> Home
          </Link>
        </div>

        <div className="relative mx-auto flex w-full max-w-md flex-1 items-center py-10">
          <div className="panel w-full rounded-2xl p-6 sm:p-8">
            <AuthForm mode={mode} redirectTo={redirectTo} />
          </div>
        </div>
      </main>
    </div>
  );
}
