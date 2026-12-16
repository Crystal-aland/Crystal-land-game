"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Crown,
  Gem,
  GitFork,
  HeartPulse,
  Loader2,
  Lock,
  Magnet,
  Shield,
  Sparkles,
  Star,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ShipGlyph, GemGlyph } from "@/components/brand";
import {
  BalanceList,
  GEM_BUTTON,
  GEM_CHIP,
  GEM_ICON_BOX,
  GEM_TEXT,
  gemColorName,
} from "@/components/gem-color";
import {
  UPGRADE_BY_ID as upgradeDefs,
  upgradeCost,
  upgradeEffect,
  type GemBalances,
  type GemColor,
  type Rarity,
  type ShipDef,
  type UpgradeDef,
} from "@/lib/game/config";
import { formatGems } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  purchaseShipAction,
  purchaseUpgradeAction,
  selectShipAction,
} from "@/app/(app)/shop/actions";

export interface UpgradeView extends UpgradeDef {
  level: number;
  cost: number | null;
}

export interface ShipView extends ShipDef {
  owned: boolean;
  selected: boolean;
}

const ICONS: Record<string, LucideIcon> = {
  "heart-pulse": HeartPulse,
  shield: Shield,
  zap: Zap,
  "git-fork": GitFork,
  magnet: Magnet,
  gem: Gem,
};

const RARITY_STYLE: Record<
  Rarity,
  {
    label: string;
    chip: string;
    frame: string;
    glow: string;
    aura: string;
  }
> = {
  starter: {
    label: "Starter",
    chip: "border-slate-300/25 bg-slate-100/[0.06] text-slate-200",
    frame: "border-white/10",
    glow: "rgba(148,163,184,0.22)",
    aura: "rgba(148,163,184,0.16)",
  },
  rare: {
    label: "Rare",
    chip: "border-sky-300/35 bg-sky-400/10 text-sky-200",
    frame: "border-sky-300/30",
    glow: "rgba(56,189,248,0.42)",
    aura: "rgba(56,189,248,0.22)",
  },
  epic: {
    label: "Epic",
    chip: "border-violet-300/40 bg-violet-500/15 text-violet-200",
    frame: "border-violet-300/35",
    glow: "rgba(167,139,250,0.5)",
    aura: "rgba(167,139,250,0.26)",
  },
  legendary: {
    label: "Legendary",
    chip: "border-amber-300/45 bg-amber-300/15 text-amber-200",
    frame: "border-amber-300/40",
    glow: "rgba(251,191,36,0.55)",
    aura: "rgba(251,191,36,0.26)",
  },
};

function RarityBadge({ rarity, className }: { rarity: Rarity; className?: string }) {
  const style = RARITY_STYLE[rarity];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em]",
        style.chip,
        className,
      )}
    >
      {rarity === "legendary" ? (
        <Crown className="size-3" />
      ) : rarity === "epic" ? (
        <Sparkles className="size-3" />
      ) : rarity === "rare" ? (
        <Star className="size-3" />
      ) : null}
      {style.label}
    </span>
  );
}

export function ShopClient({
  initialBalances,
  initialUpgrades,
  initialShips,
}: {
  initialBalances: GemBalances;
  initialUpgrades: UpgradeView[];
  initialShips: ShipView[];
}) {
  const router = useRouter();
  const [balances, setBalances] = useState(initialBalances);
  const [upgrades, setUpgrades] = useState(initialUpgrades);
  const [ships, setShips] = useState(initialShips);
  const [pending, setPending] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const ownedShips = useMemo(() => ships.filter((ship) => ship.owned).length, [ships]);

  function refreshHeader() {
    startTransition(() => router.refresh());
  }

  async function handleUpgrade(upgrade: UpgradeView) {
    if (pending) return;
    setPending(`upgrade:${upgrade.id}`);
    try {
      const result = await purchaseUpgradeAction(upgrade.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const newLevel = result.level ?? upgrade.level + 1;
      const def = upgradeDefs[upgrade.id as keyof typeof upgradeDefs];
      setUpgrades((current) =>
        current.map((item) =>
          item.id === upgrade.id
            ? {
                ...item,
                level: newLevel,
                cost: newLevel >= def.maxLevel ? null : upgradeCost(def, newLevel),
              }
            : item,
        ),
      );
      setBalances(result.balances);
      toast.success(`${upgrade.name} upgraded to level ${newLevel}.`);
      refreshHeader();
    } catch {
      toast.error("Could not buy this upgrade. Try again.");
    } finally {
      setPending(null);
    }
  }

  async function handleShip(ship: ShipView) {
    if (pending) return;
    setPending(`ship:${ship.id}`);
    try {
      if (ship.owned) {
        const result = await selectShipAction(ship.id);
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        setBalances(result.balances);
        setShips((current) =>
          current.map((item) => ({ ...item, selected: item.id === ship.id })),
        );
        toast.success(`${ship.name} is now your active ship.`);
      } else {
        const result = await purchaseShipAction(ship.id);
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        setBalances(result.balances);
        setShips((current) =>
          current.map((item) =>
            item.id === ship.id
              ? { ...item, owned: true, selected: true }
              : { ...item, selected: false },
          ),
        );
        toast.success(`${ship.name} unlocked and equipped.`);
      }
      refreshHeader();
    } catch {
      toast.error("Could not update your hangar. Try again.");
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-fuchsia-300/80">Ship shop</p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">Upgrade your crystal runner</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            White, black and green gems each unlock different upgrades and ships.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <BalanceList balances={balances} />
          <Button asChild className="h-10 rounded-lg bg-emerald-400 text-[#03140f] hover:bg-emerald-300">
            <Link href="/gems">Buy gems</Link>
          </Button>
        </div>
      </div>

      <Tabs defaultValue="upgrades" className="gap-5">
        <TabsList className="h-10 rounded-lg border border-white/10 bg-white/[0.03] p-1">
          <TabsTrigger value="upgrades" className="rounded-md px-3 data-[state=active]:bg-fuchsia-400/15 data-[state=active]:text-fuchsia-100 sm:px-4">
            Upgrades
          </TabsTrigger>
          <TabsTrigger value="ships" className="rounded-md px-3 data-[state=active]:bg-fuchsia-400/15 data-[state=active]:text-fuchsia-100 sm:px-4">
            Ships <span className="ml-1.5 text-xs text-muted-foreground">{ownedShips}/{ships.length}</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="upgrades">
          <div className="grid gap-4 sm:grid-cols-2">
            {upgrades.map((upgrade) => {
              const Icon = ICONS[upgrade.icon] ?? Sparkles;
              const currency: GemColor = upgrade.currency;
              const rarity = RARITY_STYLE[upgrade.rarity];
              const maxed = upgrade.cost === null || upgrade.level >= upgrade.maxLevel;
              const have = balances[currency];
              const affordable = !maxed && have >= (upgrade.cost ?? 0);
              const busy = pending === `upgrade:${upgrade.id}`;
              return (
                <div
                  key={upgrade.id}
                  className={cn(
                    "panel panel-hover group relative flex flex-col overflow-hidden rounded-2xl p-4 sm:p-5",
                    rarity.frame,
                  )}
                  style={{
                    boxShadow: `0 1px 0 rgba(255,255,255,0.05) inset, 0 24px 60px -34px ${rarity.glow}`,
                  }}
                >
                  <div
                    className="pointer-events-none absolute inset-x-0 top-0 h-px opacity-80"
                    style={{
                      background: `linear-gradient(90deg, transparent, ${rarity.glow}, transparent)`,
                    }}
                    aria-hidden="true"
                  />
                  <div
                    className="pointer-events-none absolute -right-16 -top-20 size-48 rounded-full opacity-50 blur-3xl transition-opacity group-hover:opacity-80"
                    style={{ backgroundColor: rarity.aura }}
                    aria-hidden="true"
                  />

                  <div className="relative flex items-start gap-3">
                    <span
                      className={cn(
                        "relative grid size-12 shrink-0 place-items-center rounded-2xl border",
                        GEM_ICON_BOX[currency],
                      )}
                    >
                      <span
                        className="absolute inset-1 rounded-xl blur-md opacity-60"
                        style={{ backgroundColor: rarity.aura }}
                        aria-hidden="true"
                      />
                      <Icon className="relative size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                            {upgrade.edition}
                          </p>
                          <h2 className="mt-0.5 font-display text-base font-semibold tracking-wide">
                            {upgrade.name}
                          </h2>
                        </div>
                        <span className="shrink-0 rounded-lg border border-white/10 bg-black/25 px-2 py-1 text-xs font-semibold tabular-nums text-foreground">
                          Lv {upgrade.level}/{upgrade.maxLevel}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <RarityBadge rarity={upgrade.rarity} />
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium capitalize",
                            GEM_CHIP[currency],
                          )}
                        >
                          <GemGlyph className="size-3" /> {currency} gems
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-muted-foreground">{upgrade.blurb}</p>
                    </div>
                  </div>

                  <div className="relative mt-4 flex gap-1" aria-label={`Level ${upgrade.level} of ${upgrade.maxLevel}`}>
                    {Array.from({ length: upgrade.maxLevel }, (_, index) => (
                      <span
                        key={index}
                        className={cn(
                          "h-1.5 flex-1 rounded-full",
                          index < upgrade.level
                            ? "bg-gradient-to-r from-fuchsia-300 to-violet-300 shadow-[0_0_10px_rgba(255,70,210,0.6)]"
                            : "bg-white/10",
                        )}
                      />
                    ))}
                  </div>

                  <div className="relative mt-auto flex flex-wrap items-end justify-between gap-3 pt-5">
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        {upgradeEffect(upgrade.id, upgrade.level)}
                      </p>
                      {!maxed && (
                        <p className="mt-0.5 text-xs text-fuchsia-300/80">
                          Next: {upgradeEffect(upgrade.id, upgrade.level + 1)}
                        </p>
                      )}
                    </div>
                    {maxed ? (
                      <span className="flex h-9 items-center gap-1.5 rounded-lg border border-amber-300/30 bg-amber-300/10 px-3 text-xs font-semibold uppercase tracking-wider text-amber-200">
                        <Crown className="size-3.5" /> Maxed
                      </span>
                    ) : affordable ? (
                      <Button
                        size="sm"
                        className={cn(
                          "h-10 rounded-lg px-4 font-semibold shadow-[0_0_24px_-8px_rgba(255,255,255,0.4)]",
                          GEM_BUTTON[currency],
                        )}
                        disabled={busy}
                        onClick={() => void handleUpgrade(upgrade)}
                      >
                        {busy ? <Loader2 className="animate-spin" /> : <GemGlyph className="size-3.5" />}
                        {busy ? "Upgrading…" : `Buy · ${formatGems(upgrade.cost ?? 0)}`}
                      </Button>
                    ) : (
                      <Button
                        asChild
                        size="sm"
                        variant="outline"
                        className="h-10 rounded-lg border-white/15 bg-white/[0.03] text-xs"
                      >
                        <Link href="/gems">
                          <Lock /> Need {formatGems((upgrade.cost ?? 0) - have)} {currency}
                        </Link>
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </TabsContent>

        <TabsContent value="ships">
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {ships.map((ship) => (
              <ShipShowcase
                key={ship.id}
                ship={ship}
                balances={balances}
                busy={pending === `ship:${ship.id}`}
                onAction={() => void handleShip(ship)}
              />
            ))}
          </div>
        </TabsContent>
      </Tabs>

      <p className="text-center text-xs text-muted-foreground">
        Upgrades apply from your next run. Cosmetic ships never change damage or speed. White gems
        come from every run; black and green gems come from runs in smaller amounts or from gem packs.
      </p>
    </div>
  );
}

function ShipShowcase({
  ship,
  balances,
  busy,
  onAction,
}: {
  ship: ShipView;
  balances: GemBalances;
  busy: boolean;
  onAction: () => void;
}) {
  const rarity = RARITY_STYLE[ship.rarity];
  const currency: GemColor = ship.currency;
  const have = balances[currency];
  const affordable = have >= ship.cost;
  const isLegendary = ship.rarity === "legendary";

  return (
    <div
      className={cn(
        "panel panel-hover group relative flex flex-col overflow-hidden rounded-3xl",
        ship.selected ? "border-fuchsia-300/50" : rarity.frame,
      )}
      style={{
        boxShadow: ship.selected
          ? `0 1px 0 rgba(255,255,255,0.08) inset, 0 30px 80px -36px ${rarity.glow}, 0 0 0 1px rgba(255,70,210,0.25)`
          : `0 1px 0 rgba(255,255,255,0.05) inset, 0 30px 80px -38px ${rarity.glow}`,
      }}
    >
      <div className="starfield animate-drift pointer-events-none absolute inset-0 opacity-30" aria-hidden="true" />
      <div
        className="pointer-events-none absolute -top-24 left-1/2 h-56 w-56 -translate-x-1/2 rounded-full opacity-60 blur-3xl transition-opacity duration-300 group-hover:opacity-90"
        style={{ backgroundColor: rarity.aura }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px opacity-90"
        style={{ background: `linear-gradient(90deg, transparent, ${rarity.glow}, transparent)` }}
        aria-hidden="true"
      />

      <div className="relative flex items-center justify-between gap-2 px-4 pt-4 sm:px-5">
        <RarityBadge rarity={ship.rarity} />
        {ship.selected ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-fuchsia-300/35 bg-fuchsia-400/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-fuchsia-100">
            <Check className="size-3" /> Active
          </span>
        ) : ship.owned ? (
          <span className="rounded-full border border-emerald-300/25 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-200">
            Owned
          </span>
        ) : (
          <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            {ship.edition}
          </span>
        )}
      </div>

      <div className="relative mt-1 flex h-40 items-center justify-center sm:h-44">
        <div
          className="absolute size-36 rounded-full border opacity-30"
          style={{ borderColor: ship.body }}
          aria-hidden="true"
        />
        <div
          className="absolute size-24 rounded-full border opacity-20"
          style={{ borderColor: ship.accent }}
          aria-hidden="true"
        />
        <div
          className={cn(
            "absolute size-28 rounded-full blur-2xl opacity-40",
            isLegendary && "animate-pulse-glow",
          )}
          style={{ backgroundColor: ship.body }}
          aria-hidden="true"
        />
        {isLegendary && (
          <>
            <span className="absolute left-8 top-6 animate-float text-amber-200/80" aria-hidden="true">
              <Star className="size-3 fill-current" />
            </span>
            <span className="absolute right-9 top-16 animate-float-slow text-amber-100/70" aria-hidden="true">
              <Sparkles className="size-4" />
            </span>
            <span className="absolute bottom-8 left-12 animate-float-slow text-amber-200/60" aria-hidden="true">
              <Star className="size-2.5 fill-current" />
            </span>
          </>
        )}
        <ShipGlyph
          ship={ship}
          className={cn("relative h-36 drop-shadow-2xl", !ship.owned && "animate-float")}
        />
      </div>

      <div className="relative px-4 sm:px-5">
        <h2
          className="font-display text-2xl font-bold tracking-wide"
          style={{
            color: ship.accent,
            textShadow: `0 0 26px ${ship.body}80`,
          }}
        >
          {ship.name}
        </h2>
        <p className="mt-1 min-h-10 text-xs leading-5 text-muted-foreground">{ship.blurb}</p>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {ship.cost > 0 ? (
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold capitalize",
                GEM_CHIP[currency],
              )}
            >
              <GemGlyph className="size-3.5" /> {formatGems(ship.cost)} {gemColorName(currency)}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
              Starter ship
            </span>
          )}
          {!ship.owned && ship.cost > 0 && (
            <span className="rounded-full border border-white/10 bg-black/25 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
              {isLegendary ? "One of a kind" : "Special edition"}
            </span>
          )}
        </div>
      </div>

      <div className="relative mt-auto p-4 pt-4 sm:p-5 sm:pt-4">
        {ship.owned ? (
          <Button
            size="sm"
            variant={ship.selected ? "outline" : "default"}
            className={cn(
              "h-11 w-full rounded-xl font-semibold",
              ship.selected
                ? "border-white/15 bg-white/[0.03]"
                : "bg-fuchsia-300 text-[#19021c] hover:bg-fuchsia-200",
            )}
            disabled={ship.selected || busy}
            onClick={onAction}
          >
            {busy ? <Loader2 className="animate-spin" /> : ship.selected ? <Check /> : null}
            {busy ? "Equipping…" : ship.selected ? "Equipped" : "Select ship"}
          </Button>
        ) : (
          <Button
            size="sm"
            className={cn(
              "h-11 w-full rounded-xl font-semibold shadow-[0_0_30px_-10px_rgba(255,255,255,0.45)] disabled:bg-white/10 disabled:text-muted-foreground disabled:shadow-none",
              GEM_BUTTON[currency],
            )}
            disabled={!affordable || busy}
            onClick={onAction}
          >
            {busy ? (
              <Loader2 className="animate-spin" />
            ) : (
              <GemGlyph className={cn("size-4", affordable ? null : GEM_TEXT[currency])} />
            )}
            {busy
              ? "Unlocking…"
              : affordable
                ? `Unlock · ${formatGems(ship.cost)}`
                : `Need ${formatGems(ship.cost - have)} ${currency}`}
          </Button>
        )}
      </div>
    </div>
  );
}
