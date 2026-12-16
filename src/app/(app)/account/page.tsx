import Link from "next/link";
import type { Metadata } from "next";
import { ArrowUpRight, Gem, Receipt, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GemGlyph } from "@/components/brand";
import { BalanceCard, GEM_TEXT, GemAmount } from "@/components/gem-color";
import { AccountSettings } from "@/components/account/account-settings";
import { InstallAppButton } from "@/components/install-app-button";
import { ContactButton } from "@/components/contact-button";
import { getSession } from "@/lib/session";
import { ensureProfile, getGemHistory, normalizeGemColor } from "@/lib/game/economy";
import { formatDate, formatGems, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Account — Crystal Land",
};

export default async function AccountPage() {
  const session = await getSession();
  if (!session) return null;
  const profile = await ensureProfile(session.user.id);
  const history = await getGemHistory(session.user.id, 12);
  const balances = {
    white: profile.whiteGems,
    black: profile.blackGems,
    green: profile.greenGems,
  };
  const totalGems = balances.white + balances.black + balances.green;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-fuchsia-300/80">Account</p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">Pilot profile</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your identity, balance and gem activity.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
        <div className="panel rounded-2xl p-4 sm:p-6">
          <div className="flex items-center gap-4">
            <span className="grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-fuchsia-300/25 to-violet-400/25 font-display text-lg font-bold text-fuchsia-100">
              {session.user.name
                .split(/\s+/)
                .map((part) => part[0])
                .slice(0, 2)
                .join("")
                .toUpperCase() || "NR"}
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-lg font-semibold">{session.user.name}</p>
              <p className="truncate text-sm text-muted-foreground">{session.user.email}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Flying since {formatDate(session.user.createdAt)}
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-3 gap-3 border-t border-white/10 pt-5">
            <div>
              <p className="flex items-center gap-1 text-[11px] uppercase tracking-wider text-muted-foreground">
                <Gem className="size-3" /> Gems
              </p>
              <p className="mt-1 font-display text-lg font-bold tabular-nums text-emerald-200">
                {formatGems(totalGems)}
              </p>
            </div>
            <div>
              <p className="flex items-center gap-1 text-[11px] uppercase tracking-wider text-muted-foreground">
                <Trophy className="size-3" /> Best
              </p>
              <p className="mt-1 font-display text-lg font-bold tabular-nums">
                {formatGems(profile.highScore)}
              </p>
            </div>
            <div>
              <p className="flex items-center gap-1 text-[11px] uppercase tracking-wider text-muted-foreground">
                <Receipt className="size-3" /> Runs
              </p>
              <p className="mt-1 font-display text-lg font-bold tabular-nums">
                {formatGems(profile.gamesPlayed)}
              </p>
            </div>
          </div>

          <BalanceCard balances={balances} className="mt-5" />

          <div className="mt-5 flex flex-wrap gap-2">
            <Button asChild size="sm" className="rounded-lg bg-fuchsia-300 text-[#19021c] hover:bg-fuchsia-200">
              <Link href="/gems">
                <GemGlyph className="size-4" /> Buy gems
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline" className="rounded-lg border-white/15 bg-white/[0.03]">
              <Link href="/gems#history">
                Purchase history <ArrowUpRight />
              </Link>
            </Button>
            <ContactButton size="sm" className="rounded-lg" />
          </div>

          <div className="mt-8 border-t border-white/10 pt-6">
            <AccountSettings name={session.user.name} />
          </div>
        </div>

        <div className="panel rounded-2xl p-4 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold tracking-wide">Gem activity</h2>
            <span className="text-xs text-muted-foreground">Last {history.length}</span>
          </div>
          {history.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-white/12 px-4 py-10 text-center sm:px-6 sm:py-12">
              <GemGlyph className="mx-auto size-6 text-muted-foreground" />
              <p className="mt-3 text-sm font-medium">No gem activity yet</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Finish a run or buy a pack and it shows up here.
              </p>
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-white/[0.06]">
              {history.map((entry) => {
                const color = normalizeGemColor(entry.color);
                return (
                  <li key={entry.id} className="flex items-center gap-3 py-3">
                    <span
                      className={cn(
                        "grid size-8 shrink-0 place-items-center rounded-lg border",
                        entry.delta > 0
                          ? "border-emerald-300/20 bg-emerald-400/10 text-emerald-200"
                          : "border-white/10 bg-white/[0.04] text-muted-foreground",
                      )}
                    >
                      <GemGlyph className={cn("size-4", entry.delta > 0 ? GEM_TEXT[color] : null)} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{entry.reason}</p>
                      <p className="text-xs text-muted-foreground">
                        <span className="capitalize">{color}</span> · {formatRelative(entry.createdAt)}
                      </p>
                    </div>
                    <div className="text-right">
                      <GemAmount
                        color={color}
                        amount={`${entry.delta > 0 ? "+" : ""}${formatGems(entry.delta)}`}
                        className={cn(
                          "justify-end text-sm font-semibold",
                          entry.delta > 0 ? GEM_TEXT[color] : "text-foreground",
                        )}
                      />
                      <p className="text-[11px] tabular-nums text-muted-foreground">
                        bal {formatGems(entry.balanceAfter)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <section className="panel rounded-2xl p-4 sm:p-6">
        <InstallAppButton />
      </section>
    </div>
  );
}
