import Link from "next/link";
import type { Metadata } from "next";
import { Medal, Play, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RefreshButton } from "@/components/refresh-button";
import { getSession } from "@/lib/session";
import { ensureProfile, getLeaderboard, getUserRank } from "@/lib/game/economy";
import { formatGems } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Leaderboard — Crystal Land",
};

const PODIUM_STYLES = [
  { ring: "border-amber-300/40", glow: "bg-amber-300/10", text: "text-amber-200" },
  { ring: "border-slate-300/40", glow: "bg-slate-300/10", text: "text-slate-200" },
  { ring: "border-orange-400/40", glow: "bg-orange-400/10", text: "text-orange-200" },
];

export default async function LeaderboardPage() {
  const session = await getSession();
  if (!session) return null;
  const profile = await ensureProfile(session.user.id);
  const [entries, rank] = await Promise.all([
    getLeaderboard(50),
    getUserRank(session.user.id, profile.highScore),
  ]);

  const podium = entries.slice(0, 3);
  const rest = entries.slice(3);
  const inTop = entries.some((entry) => entry.userId === session.user.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-fuchsia-300/80">Ranks</p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">Leaderboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Best score per pilot. One run is all it takes.
          </p>
        </div>
        <RefreshButton />
      </div>

      <div className="panel flex flex-wrap items-center justify-between gap-4 rounded-2xl px-4 py-4 sm:px-6 sm:py-5">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Your best</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums">
            {formatGems(profile.highScore)} <span className="text-sm font-medium text-muted-foreground">pts</span>
          </p>
        </div>
        <div className="flex w-full items-center justify-between gap-4 sm:w-auto sm:justify-start sm:gap-6">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Global rank</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-fuchsia-200">
              {rank > 0 ? `#${rank}` : "—"}
            </p>
          </div>
          <Button asChild className="rounded-lg bg-fuchsia-300 text-[#19021c] hover:bg-fuchsia-200">
            <Link href="/play">
              <Play className="fill-current" /> Beat it
            </Link>
          </Button>
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="panel rounded-2xl px-4 py-12 text-center sm:px-6 sm:py-16">
          <span className="mx-auto grid size-14 place-items-center rounded-full border border-fuchsia-300/20 bg-fuchsia-400/5 text-fuchsia-300">
            <Trophy className="size-6" />
          </span>
          <h2 className="mt-4 font-display text-lg font-semibold">No scores on the board</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
            Fly a run and your best score becomes the score to beat.
          </p>
          <Button asChild className="mt-5 rounded-lg bg-fuchsia-300 text-[#19021c] hover:bg-fuchsia-200">
            <Link href="/play">Launch the first run</Link>
          </Button>
        </div>
      ) : (
        <>
          {podium.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-3">
              {podium.map((entry, index) => {
                const style = PODIUM_STYLES[index];
                const isMe = entry.userId === session.user.id;
                return (
                  <div
                    key={entry.userId}
                    className={cn(
                      "panel relative overflow-hidden rounded-2xl border p-4 sm:p-5",
                      style.ring,
                      isMe && "ring-1 ring-fuchsia-300/40",
                    )}
                  >
                    <div className={cn("absolute -right-8 -top-8 size-28 rounded-full blur-3xl", style.glow)} />
                    <div className="relative flex items-center justify-between">
                      <span className={cn("flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider", style.text)}>
                        <Medal className="size-4" /> Rank {index + 1}
                      </span>
                      {isMe && (
                        <span className="rounded-full border border-fuchsia-300/30 bg-fuchsia-400/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-fuchsia-200">
                          You
                        </span>
                      )}
                    </div>
                    <p className="relative mt-3 truncate font-display text-lg font-semibold sm:mt-4">{entry.name}</p>
                    <p className="relative mt-1 font-display text-2xl font-bold tabular-nums text-foreground">
                      {formatGems(entry.score)} <span className="text-xs font-medium text-muted-foreground">pts</span>
                    </p>
                    <p className="relative mt-1 text-xs text-muted-foreground">Best wave {entry.bestWave}</p>
                  </div>
                );
              })}
            </div>
          )}

          {rest.length > 0 && (
            <div className="panel overflow-hidden rounded-2xl">
              <div className="grid grid-cols-[2.25rem_1fr_auto] items-center gap-2 border-b border-white/10 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:grid-cols-[3rem_1fr_7rem_7rem] sm:gap-4 sm:px-5 sm:py-3">
                <span>Rank</span>
                <span>Pilot</span>
                <span className="hidden text-right sm:block">Wave</span>
                <span className="text-right">Score</span>
              </div>
              <ul className="divide-y divide-white/[0.06]">
                {rest.map((entry, index) => {
                  const isMe = entry.userId === session.user.id;
                  return (
                    <li
                      key={entry.userId}
                      className={cn(
                        "grid grid-cols-[2.25rem_1fr_auto] items-center gap-2 px-4 py-2.5 text-sm sm:grid-cols-[3rem_1fr_7rem_7rem] sm:gap-4 sm:px-5 sm:py-3",
                        isMe && "bg-fuchsia-400/[0.06]",
                      )}
                    >
                      <span className="font-semibold tabular-nums text-muted-foreground">#{index + 4}</span>
                      <span className={cn("min-w-0 truncate font-medium", isMe && "text-fuchsia-200")}>
                        {entry.name}
                        {isMe && <span className="ml-2 text-[10px] uppercase tracking-wider text-fuchsia-300/80">you</span>}
                      </span>
                      <span className="hidden text-right tabular-nums text-muted-foreground sm:block">{entry.bestWave}</span>
                      <span className="text-right font-semibold tabular-nums">{formatGems(entry.score)}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {!inTop && profile.highScore > 0 && (
            <p className="text-center text-xs text-muted-foreground">
              Your best is {formatGems(profile.highScore)} pts. Keep flying to break into the top 50.
            </p>
          )}
        </>
      )}
    </div>
  );
}
