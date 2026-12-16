import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import {
  ArrowRight,
  Crosshair,
  Gem,
  GitFork,
  HeartPulse,
  Magnet,
  Play,
  Shield,
  Sparkles,
  Trophy,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandLink, GemGlyph, ShipGlyph } from "@/components/brand";
import { PublicHeader } from "@/components/public-header";
import { ContactButton } from "@/components/contact-button";
import { getSession } from "@/lib/session";
import {
  GEM_COLORS,
  GEM_PACKS,
  SHIPS,
  UPGRADES,
  upgradeEffect,
  type GemColor,
} from "@/lib/game/config";
import { formatGems, formatINR } from "@/lib/format";

export const metadata: Metadata = {
  title: "Crystal Land — Fly, collect gems, upgrade",
  description:
    "A free arcade space shooter with a real gem economy. Earn gems every run, buy permanent upgrades, and climb the leaderboard.",
};

const ICONS: Record<string, LucideIcon> = {
  "heart-pulse": HeartPulse,
  shield: Shield,
  zap: Zap,
  "git-fork": GitFork,
  magnet: Magnet,
  gem: Gem,
};

const GEM_COLOR_STYLES: Record<GemColor, string> = {
  white: "border-slate-200/30 bg-slate-100/10 text-slate-100",
  black: "border-violet-300/25 bg-[#0b0918] text-violet-200",
  green: "border-emerald-300/25 bg-emerald-400/10 text-emerald-300",
};

const LOOP = [
  {
    icon: Crosshair,
    title: "Survive the waves",
    body: "Dodge fire, clear scouts and lancers, and break the dreadnought every fifth wave.",
  },
  {
    icon: Gem,
    title: "Bank your gems",
    body: "Collect gems mid-run and bank them when the run ends. Your best score is saved.",
  },
  {
    icon: Sparkles,
    title: "Upgrade the ship",
    body: "Spend gems on hull, shields, firepower, magnetism and new ship skins.",
  },
];

export default async function Home() {
  const session = await getSession();
  if (session) redirect("/play");
  const signedIn = Boolean(session);
  const playHref = signedIn ? "/play?start=1" : "/auth/sign-up?redirectTo=%2Fplay%3Fstart%3D1";
  const storeHref = signedIn ? "/gems" : "/auth/sign-up?redirectTo=%2Fgems";

  return (
    <div className="min-h-dvh">
      <PublicHeader signedIn={signedIn} />

      <main>
        <section className="relative overflow-hidden">
          <div className="grid-lines pointer-events-none absolute inset-0" aria-hidden="true" />
          <div className="starfield animate-drift pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
          <div className="pointer-events-none absolute -left-24 top-10 size-80 rounded-full bg-fuchsia-500/20 blur-[110px]" aria-hidden="true" />
          <div className="pointer-events-none absolute -right-20 top-40 size-96 rounded-full bg-emerald-400/15 blur-[120px]" aria-hidden="true" />

          <div className="relative mx-auto grid w-full max-w-6xl items-center gap-12 px-4 pb-16 pt-14 sm:px-6 sm:pt-20 lg:grid-cols-[1.05fr_0.95fr] lg:pb-24">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-fuchsia-300/25 bg-fuchsia-400/5 px-3 py-1 text-xs font-medium text-fuchsia-200">
                <span className="size-1.5 rounded-full bg-fuchsia-300 shadow-[0_0_8px_rgba(255,70,210,0.9)]" />
                Free arcade shooter · runs in your browser
              </span>
              <h1 className="mt-5 max-w-xl font-display text-5xl font-black leading-[1.02] tracking-tight sm:text-6xl">
                Enter Crystal Land.
                <br />
                <span className="bg-gradient-to-r from-fuchsia-300 via-amber-200 to-emerald-300 bg-clip-text text-transparent text-glow">
                  Bank the gems.
                </span>
              </h1>
              <p className="mt-5 max-w-lg text-base leading-7 text-muted-foreground">
                Crystal Land is an endless space shooter with a real economy. Every enemy drops gems,
                every run pays out, and every upgrade makes the next run go further.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Button
                  asChild
                  className="h-12 rounded-xl bg-fuchsia-300 px-6 text-base font-semibold text-[#19021c] shadow-[0_0_40px_-10px_rgba(255,70,210,0.9)] hover:bg-fuchsia-200"
                >
                  <Link href={playHref}>
                    <Play className="fill-current" /> {signedIn ? "Play now" : "Play free"}
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  className="h-12 rounded-xl border-white/15 bg-white/[0.03] px-5 text-base"
                >
                  <a href="#packs">
                    Gem packs <ArrowRight />
                  </a>
                </Button>
              </div>

              <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <GemGlyph className="size-3.5 text-emerald-300" /> Play first · earn gems every run
                </span>
                <span className="flex items-center gap-1.5">
                  <Shield className="size-3.5 text-fuchsia-300" /> Buying is optional
                </span>
                <span className="flex items-center gap-1.5">
                  <Trophy className="size-3.5 text-amber-300" /> Global leaderboard
                </span>
              </p>
            </div>

            <div className="relative">
              <div className="game-surface relative overflow-hidden rounded-3xl border border-fuchsia-300/20 shadow-[0_0_100px_-30px_rgba(255,70,210,0.55)]">
                <div className="starfield animate-drift absolute inset-0 opacity-70" aria-hidden="true" />
                <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#12041f]/80 to-transparent" aria-hidden="true" />

                <div className="relative flex items-center justify-between px-4 pt-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-fuchsia-200/70">
                  <span>Run 01 · Wave 07</span>
                  <span className="flex items-center gap-1.5">
                    <span className="size-1.5 animate-pulse rounded-full bg-rose-400" /> Live
                  </span>
                </div>

                <div className="relative flex h-[340px] items-center justify-center sm:h-[400px]">
                  <div className="absolute left-8 top-16 animate-float-slow">
                    <GemGlyph className="size-7 text-emerald-300 drop-shadow-[0_0_12px_rgba(52,211,153,0.8)]" />
                  </div>
                  <div className="absolute right-12 top-28 animate-float">
                    <GemGlyph className="size-5 text-emerald-200/80" />
                  </div>
                  <div className="absolute bottom-24 left-16 animate-float">
                    <GemGlyph className="size-4 text-emerald-200/60" />
                  </div>
                  <div className="absolute right-8 top-10 size-24 rounded-full bg-fuchsia-400/10 blur-2xl" aria-hidden="true" />
                  <ShipGlyph ship={SHIPS[1]} className="h-44 animate-float sm:h-52" />
                </div>

                <div className="relative flex items-end justify-between gap-3 border-t border-white/10 bg-black/25 px-4 py-3">
                  <div>
                    <p className="text-[9px] uppercase tracking-[0.2em] text-fuchsia-200/60">Score</p>
                    <p className="font-display text-xl font-bold tabular-nums">24,850</p>
                  </div>
                  <div className="flex items-center gap-1.5 pb-1">
                    <HeartPulse className="size-4 fill-rose-400/80 text-rose-400" />
                    <HeartPulse className="size-4 fill-rose-400/80 text-rose-400" />
                    <Shield className="size-4 fill-fuchsia-400/30 text-fuchsia-300" />
                  </div>
                  <div className="rounded-full border border-violet-300/30 bg-violet-500/20 px-2.5 py-1 text-[10px] font-bold text-violet-100">
                    ×2.5 COMBO
                  </div>
                </div>
              </div>

              <div className="absolute -bottom-4 -left-3 flex items-center gap-2 rounded-xl border border-emerald-300/25 bg-[#081712]/95 px-3 py-2 shadow-xl backdrop-blur sm:-left-6">
                <span className="grid size-8 place-items-center rounded-lg bg-emerald-400/15 text-emerald-300">
                  <GemGlyph className="size-4" />
                </span>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-emerald-200/70">Run reward</p>
                  <p className="font-display text-sm font-bold tabular-nums text-emerald-200">+482 gems</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="loop" className="border-y border-white/[0.06] bg-white/[0.015]">
          <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
            <div className="max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-fuchsia-300/80">The loop</p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight">
                One run. Three decisions.
              </h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Crystal Land keeps the arcade loop tight: survive, collect, upgrade. No stamina timers,
                no pay-to-win walls.
              </p>
            </div>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {LOOP.map((step, index) => {
                const Icon = step.icon;
                return (
                  <div key={step.title} className="panel panel-hover relative rounded-2xl p-6">
                    <span className="absolute right-5 top-5 font-display text-3xl font-bold text-white/[0.06]">
                      0{index + 1}
                    </span>
                    <span className="grid size-11 place-items-center rounded-xl border border-fuchsia-300/20 bg-fuchsia-400/5 text-fuchsia-300">
                      <Icon className="size-5" />
                    </span>
                    <h3 className="mt-4 font-display text-base font-semibold">{step.title}</h3>
                    <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{step.body}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section id="upgrades" className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-fuchsia-300/80">Upgrades</p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight">
                Six tracks. Permanent gains.
              </h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Every upgrade is bought with gems you earn in runs. Levels carry across sessions and
                apply the moment the next run begins.
              </p>
            </div>
            <Button asChild variant="outline" className="rounded-lg border-white/15 bg-white/[0.03]">
              <Link href={signedIn ? "/shop" : "/auth/sign-up?redirectTo=%2Fshop"}>
                Open ship shop <ArrowRight />
              </Link>
            </Button>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {UPGRADES.map((upgrade) => {
              const Icon = ICONS[upgrade.icon] ?? Sparkles;
              return (
                <div key={upgrade.id} className="panel panel-hover rounded-2xl p-5">
                  <div className="flex items-center gap-3">
                    <span className="grid size-9 place-items-center rounded-lg border border-fuchsia-300/20 bg-fuchsia-400/5 text-fuchsia-300">
                      <Icon className="size-4" />
                    </span>
                    <h3 className="font-display text-sm font-semibold tracking-wide">{upgrade.name}</h3>
                    <span className="ml-auto text-[10px] uppercase tracking-wider text-muted-foreground">
                      {upgrade.maxLevel} levels
                    </span>
                  </div>
                  <p className="mt-3 text-sm text-muted-foreground">{upgrade.blurb}</p>
                  <p className="mt-3 text-xs text-fuchsia-300/80">{upgradeEffect(upgrade.id, upgrade.maxLevel)}</p>
                </div>
              );
            })}
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SHIPS.map((ship) => (
              <div
                key={ship.id}
                className="panel relative overflow-hidden rounded-2xl p-4 text-center"
                style={{ boxShadow: `0 1px 0 rgba(255,255,255,0.05) inset, 0 26px 60px -36px ${ship.body}` }}
              >
                <div
                  className="pointer-events-none absolute left-1/2 top-6 size-28 -translate-x-1/2 rounded-full opacity-25 blur-2xl"
                  style={{ backgroundColor: ship.body }}
                  aria-hidden="true"
                />
                <p className="relative text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                  {ship.edition}
                </p>
                <div className="relative flex h-24 items-center justify-center">
                  <ShipGlyph ship={ship} className="h-20" />
                </div>
                <p
                  className="relative font-display text-base font-bold tracking-wide"
                  style={{ color: ship.accent, textShadow: `0 0 22px ${ship.body}80` }}
                >
                  {ship.name}
                </p>
                <p className="relative mt-1 text-xs text-muted-foreground">
                  {ship.cost === 0
                    ? "Starter ship"
                    : `${formatGems(ship.cost)} ${ship.currency} gems`}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section id="packs" className="border-y border-white/[0.06] bg-white/[0.015]">
          <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-xl">
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-fuchsia-300/80">Gem packs</p>
                <h2 className="mt-2 font-display text-3xl font-bold tracking-tight">
                  Shortcut the grind. Not the skill.
                </h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  Buy gems when you want to unlock an upgrade now. One-time purchases, usable on
                  upgrades, ships and in-run revives.
                </p>
              </div>
              <Button asChild className="rounded-lg bg-emerald-400 text-[#03140f] hover:bg-emerald-300">
                <Link href={storeHref}>
                  <GemGlyph className="size-4" /> Open gem store
                </Link>
              </Button>
            </div>

            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {GEM_COLORS.map((color) => {
                const packs = GEM_PACKS.filter((pack) => pack.color === color.id);
                return (
                  <div key={color.id} className="panel rounded-2xl p-5">
                    <div className="flex items-center gap-3">
                      <span
                        className={`grid size-10 place-items-center rounded-xl border ${GEM_COLOR_STYLES[color.id]}`}
                      >
                        <GemGlyph className="size-5" />
                      </span>
                      <div>
                        <h3 className="font-display text-sm font-semibold tracking-wide">{color.name}</h3>
                        <p className="text-xs text-muted-foreground">{color.blurb}</p>
                      </div>
                    </div>
                    <ul className="mt-4 divide-y divide-white/[0.06]">
                      {packs.map((pack) => (
                        <li key={pack.id}>
                          <Link
                            href={storeHref}
                            className="flex items-center justify-between gap-3 rounded-lg px-1.5 py-2.5 text-sm transition-colors hover:bg-white/[0.04]"
                          >
                            <span className="tabular-nums">{formatGems(pack.gems)} gems</span>
                            <span className="font-display font-semibold tabular-nums">
                              {formatINR(pack.amountPaise)}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
            <p className="mt-4 text-center text-xs text-muted-foreground">
              White, black and green gems each unlock different upgrades and ships. Every gem is
              worth ₹1. Secure checkout by Razorpay; gems are added after payment is captured and
              verified.
            </p>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
          <div className="panel relative overflow-hidden rounded-3xl px-6 py-12 text-center sm:px-12">
            <div className="starfield absolute inset-0 opacity-40" aria-hidden="true" />
            <div className="pointer-events-none absolute left-1/2 top-1/2 size-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-fuchsia-400/10 blur-[100px]" aria-hidden="true" />
            <div className="relative">
              <span className="mx-auto grid size-12 place-items-center rounded-2xl border border-fuchsia-300/25 bg-fuchsia-400/10 text-fuchsia-300">
                <Play className="size-5 fill-current" />
              </span>
              <h2 className="mt-4 font-display text-3xl font-bold tracking-tight">
                Crystal Land awaits.
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
                Create a pilot, fly your first run, and see how far the starter ship can go.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Button asChild className="h-11 rounded-lg bg-fuchsia-300 px-6 text-[#19021c] hover:bg-fuchsia-200">
                  <Link href={playHref}>
                    {signedIn ? "Enter hangar" : "Create a free pilot"} <ArrowRight />
                  </Link>
                </Button>
                <Button asChild variant="outline" className="h-11 rounded-lg border-white/15 bg-white/[0.03]">
                  <Link href={signedIn ? "/leaderboard" : "/auth/sign-in"}>
                    {signedIn ? "View leaderboard" : "Sign in"}
                  </Link>
                </Button>
                <ContactButton className="h-11 rounded-lg" />
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/[0.06]">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 sm:flex-row sm:px-6">
          <BrandLink />
          <p className="text-xs text-muted-foreground">
            A crystal arcade shooter with a gem economy. Payments secured by Razorpay.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-muted-foreground">
            <Link href="/auth/sign-in" className="hover:text-foreground">Sign in</Link>
            <Link href="/auth/sign-up" className="hover:text-foreground">Create account</Link>
            <ContactButton
              label="Contact us"
              variant="ghost"
              size="sm"
              className="h-auto gap-1.5 px-0 py-0 text-xs text-muted-foreground"
            />
          </div>
        </div>
      </footer>
    </div>
  );
}
