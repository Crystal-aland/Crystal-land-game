import Link from "next/link";
import type { Metadata } from "next";
import {
  ArrowRight,
  Crosshair,
  Gem,
  Gauge,
  Play,
  ShoppingBag,
  Sparkles,
  Trophy,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ShipGlyph, GemGlyph } from "@/components/brand";
import { BalanceCard } from "@/components/gem-color";
import { getSession } from "@/lib/session";
import {
  ensureProfile,
  getLeaderboard,
  getRecentRuns,
  getUserRank,
} from "@/lib/game/economy";
import { SHIP_BY_ID, UPGRADES } from "@/lib/game/config";
import { formatGems, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Hangar — Crystal Land",
};

export default async function HangarPage() {
  const session = await getSession();
  if (!session) return null;
  const profile = await ensureProfile(session.user.id);
  const ship = SHIP_BY_ID[profile.selectedShip as keyof typeof SHIP_BY_ID] ?? SHIP_BY_ID.interceptor;
  const [runs, leaderboard, rank] = await Promise.all([
    getRecentRuns(session.user.id, 5),
    getLeaderboard(5),
    getUserRank(session.user.id, profile.highScore),
  ]);

  const upgradeLevels = UPGRADES.reduce(
    (total, upgrade) => total + (profile.upgrades[upgrade.id] ?? 0),
    0,
  );
  const upgradeMax = UPGRADES.reduce((total, upgrade) => total + upgrade.maxLevel, 0);
  const firstName = session.user.name.split(/\s+/)[0] || "pilot";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-fuchsia-300/80">Hangar</p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Ready, {firstName}?
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Your ship is fuelled. Every run earns gems toward the next upgrade.
          </p>
        </div>
        <Button asChild className="h-11 rounded-lg bg-fuchsia-300 px-5 text-[#19021c] hover:bg-fuchsia-200">
          <Link href="/play?start=1">
            <Play className="fill-current" /> Play now
          </Link>
        </Button>
      </div>

      <section className="grid gap-5 lg:grid-cols-[1.45fr_1fr]">
        <div className="panel relative overflow-hidden rounded-2xl p-4 sm:p-6">
          <div className="starfield animate-drift absolute inset-0 opacity-40" aria-hidden="true" />
          <div
            className="absolute -right-16 -top-20 size-72 rounded-full opacity-20 blur-[90px]"
            style={{ backgroundColor: ship.body }}
            aria-hidden="true"
          />
          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                Selected ship
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold" style={{ color: ship.accent }}>
                {ship.name}
              </h2>
              <p className="mt-1 max-w-xs text-sm text-muted-foreground">{ship.blurb}</p>
              <div className="mt-5 flex flex-wrap gap-2">
                <Button asChild variant="outline" className="rounded-lg border-white/15 bg-white/[0.03]">
                  <Link href="/shop">
                    <ShoppingBag /> Ship shop
                  </Link>
                </Button>
                <Button asChild variant="ghost" className="rounded-lg text-muted-foreground">
                  <Link href="/gems">
                    <Gem /> Buy gems
                  </Link>
                </Button>
              </div>
            </div>
            <div className="animate-float shrink-0 self-center">
              <ShipGlyph ship={ship} className="h-36 sm:h-44" />
            </div>
          </div>

          <div className="relative mt-6 grid grid-cols-3 gap-3 border-t border-white/10 pt-5">
            <Stat label="High score" value={formatGems(profile.highScore)} icon={Trophy} />
            <Stat label="Runs flown" value={formatGems(profile.gamesPlayed)} icon={Gauge} />
            <Stat label="Rank" value={rank > 0 ? `#${rank}` : "—"} icon={Crosshair} />
          </div>
        </div>

        <div className="panel flex flex-col rounded-2xl p-4 sm:p-6">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
              Gem wallets
            </p>
            <GemGlyph className="size-5 text-emerald-300" />
          </div>
          <BalanceCard
            className="mt-3"
            balances={{
              white: profile.whiteGems,
              black: profile.blackGems,
              green: profile.greenGems,
            }}
          />
          <p className="mt-2 text-sm text-muted-foreground">
            {formatGems(profile.totalGemsEarned)} gems earned lifetime
          </p>

          <div className="mt-5 space-y-3">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs text-muted-foreground">
                <span>Upgrade progress</span>
                <span className="tabular-nums">
                  {upgradeLevels}/{upgradeMax}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-fuchsia-400 to-violet-400"
                  style={{ width: `${Math.round((upgradeLevels / upgradeMax) * 100)}%` }}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button asChild variant="outline" className="rounded-lg border-white/15 bg-white/[0.03]">
                <Link href="/shop">
                  <Sparkles /> Upgrades
                </Link>
              </Button>
              <Button asChild className="rounded-lg bg-emerald-400 text-[#03140f] hover:bg-emerald-300">
                <Link href="/gems">
                  Get gems <ArrowRight />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <div className="panel rounded-2xl p-4 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold tracking-wide">Recent runs</h2>
            <Link href="/play?start=1" className="text-xs font-medium text-fuchsia-300 hover:text-fuchsia-200">
              Fly again
            </Link>
          </div>
          {runs.length === 0 ? (
            <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-white/12 px-4 py-8 text-center sm:px-6 sm:py-10">
              <span className="grid size-11 place-items-center rounded-full border border-fuchsia-300/20 bg-fuchsia-400/5 text-fuchsia-300">
                <Play className="size-5" />
              </span>
              <p className="mt-3 text-sm font-medium">No runs logged yet</p>
              <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                Launch your first run to start earning gems and setting a high score.
              </p>
              <Button asChild size="sm" className="mt-4 rounded-lg bg-fuchsia-300 text-[#19021c] hover:bg-fuchsia-200">
                <Link href="/play?start=1">Play now</Link>
              </Button>
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-white/[0.06]">
              {runs.map((run) => (
                <li key={run.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium tabular-nums">{formatGems(run.score)} pts</p>
                    <p className="text-xs text-muted-foreground">
                      Wave {run.wave} · {formatRelative(run.createdAt)}
                    </p>
                  </div>
                  <span className="flex items-center gap-1.5 rounded-full border border-emerald-300/20 bg-emerald-400/10 px-2.5 py-1 text-xs font-medium tabular-nums text-emerald-200">
                    <GemGlyph className="size-3" /> +{formatGems(run.gemsEarned)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="panel rounded-2xl p-4 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold tracking-wide">Top pilots</h2>
            <Link href="/leaderboard" className="text-xs font-medium text-fuchsia-300 hover:text-fuchsia-200">
              Full ranks
            </Link>
          </div>
          {leaderboard.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-white/12 px-6 py-10 text-center">
              <Trophy className="mx-auto size-6 text-muted-foreground" />
              <p className="mt-3 text-sm font-medium">The board is empty</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Be the first pilot to post a score.
              </p>
            </div>
          ) : (
            <ol className="mt-3 divide-y divide-white/[0.06]">
              {leaderboard.map((entry, index) => (
                <li
                  key={entry.userId}
                  className={cn(
                    "flex items-center gap-3 py-3",
                    entry.userId === session.user.id && "text-fuchsia-200",
                  )}
                >
                  <span className="w-6 text-center text-xs font-semibold tabular-nums text-muted-foreground">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{entry.name}</span>
                  <span className="text-sm font-semibold tabular-nums">{formatGems(entry.score)}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>
    </div>
  );
}

function Stat({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div>
      <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-muted-foreground">
        <Icon className="size-3.5" /> {label}
      </p>
      <p className="mt-1 font-display text-lg font-semibold tabular-nums">{value}</p>
    </div>
  );
}
