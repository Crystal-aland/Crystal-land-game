"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Gem,
  GitFork,
  HeartPulse,
  Loader2,
  Lock,
  Magnet,
  Shield,
  Sparkles,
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
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-cyan-300/80">Ship shop</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight">Upgrade the rift runner</h1>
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
          <TabsTrigger value="upgrades" className="rounded-md px-4 data-[state=active]:bg-cyan-400/15 data-[state=active]:text-cyan-100">
            Upgrades
          </TabsTrigger>
          <TabsTrigger value="ships" className="rounded-md px-4 data-[state=active]:bg-cyan-400/15 data-[state=active]:text-cyan-100">
            Ships <span className="ml-1.5 text-xs text-muted-foreground">{ownedShips}/{ships.length}</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="upgrades">
          <div className="grid gap-4 sm:grid-cols-2">
            {upgrades.map((upgrade) => {
              const Icon = ICONS[upgrade.icon] ?? Sparkles;
              const currency: GemColor = upgrade.currency;
              const maxed = upgrade.cost === null || upgrade.level >= upgrade.maxLevel;
              const have = balances[currency];
              const affordable = !maxed && have >= (upgrade.cost ?? 0);
              const busy = pending === `upgrade:${upgrade.id}`;
              return (
                <div key={upgrade.id} className="panel panel-hover flex flex-col rounded-2xl p-5">
                  <div className="flex items-start gap-3">
                    <span
                      className={cn(
                        "grid size-10 shrink-0 place-items-center rounded-xl border",
                        GEM_ICON_BOX[currency],
                      )}
                    >
                      <Icon className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="flex flex-wrap items-center gap-2 font-display text-sm font-semibold tracking-wide">
                          {upgrade.name}
                          <span
                            className={cn(
                              "rounded-full border px-2 py-0.5 text-[10px] font-medium capitalize",
                              GEM_CHIP[currency],
                            )}
                          >
                            {currency}
                          </span>
                        </h2>
                        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                          Lv {upgrade.level}/{upgrade.maxLevel}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">{upgrade.blurb}</p>
                    </div>
                  </div>

                  <div className="mt-4 flex gap-1" aria-label={`Level ${upgrade.level} of ${upgrade.maxLevel}`}>
                    {Array.from({ length: upgrade.maxLevel }, (_, index) => (
                      <span
                        key={index}
                        className={cn(
                          "h-1.5 flex-1 rounded-full",
                          index < upgrade.level ? "bg-cyan-300" : "bg-white/10",
                        )}
                      />
                    ))}
                  </div>

                  <div className="mt-auto flex items-end justify-between gap-3 pt-5">
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        {upgradeEffect(upgrade.id, upgrade.level)}
                      </p>
                      {!maxed && (
                        <p className="mt-0.5 text-xs text-cyan-300/80">
                          Next: {upgradeEffect(upgrade.id, upgrade.level + 1)}
                        </p>
                      )}
                    </div>
                    {maxed ? (
                      <span className="flex h-9 items-center gap-1.5 rounded-lg border border-cyan-300/25 bg-cyan-400/10 px-3 text-xs font-semibold uppercase tracking-wider text-cyan-200">
                        <Check className="size-3.5" /> Maxed
                      </span>
                    ) : affordable ? (
                      <Button
                        size="sm"
                        className={cn("h-9 rounded-lg", GEM_BUTTON[currency])}
                        disabled={busy}
                        onClick={() => void handleUpgrade(upgrade)}
                      >
                        {busy ? <Loader2 className="animate-spin" /> : <GemGlyph className="size-3.5" />}
                        {busy ? "Upgrading…" : formatGems(upgrade.cost ?? 0)}
                      </Button>
                    ) : (
                      <Button
                        asChild
                        size="sm"
                        variant="outline"
                        className="h-9 rounded-lg border-white/15 bg-white/[0.03] text-xs"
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
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {ships.map((ship) => {
              const busy = pending === `ship:${ship.id}`;
              const currency: GemColor = ship.currency;
              const have = balances[currency];
              const affordable = have >= ship.cost;
              return (
                <div
                  key={ship.id}
                  className={cn(
                    "panel panel-hover relative flex flex-col overflow-hidden rounded-2xl p-5",
                    ship.selected && "border-cyan-300/40",
                  )}
                >
                  {ship.selected && (
                    <span className="absolute right-3 top-3 rounded-full border border-cyan-300/30 bg-cyan-400/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-cyan-200">
                      Active
                    </span>
                  )}
                  <div
                    className="mx-auto mt-2 size-28 rounded-full opacity-20 blur-2xl"
                    style={{ backgroundColor: ship.body }}
                    aria-hidden="true"
                  />
                  <div className="-mt-20 flex flex-1 items-center justify-center">
                    <ShipGlyph ship={ship} className="h-28" />
                  </div>
                  <div className="mt-2">
                    <h2 className="font-display text-base font-semibold" style={{ color: ship.accent }}>
                      {ship.name}
                    </h2>
                    <p className="mt-1 min-h-10 text-xs text-muted-foreground">{ship.blurb}</p>
                    {ship.cost > 0 && (
                      <p
                        className={cn(
                          "mt-2 inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium capitalize",
                          GEM_CHIP[currency],
                        )}
                      >
                        <GemGlyph className="size-3" /> {gemColorName(currency)}
                      </p>
                    )}
                  </div>
                  <div className="mt-4">
                    {ship.owned ? (
                      <Button
                        size="sm"
                        variant={ship.selected ? "outline" : "default"}
                        className={cn(
                          "w-full rounded-lg",
                          ship.selected
                            ? "border-white/15 bg-white/[0.03]"
                            : "bg-cyan-300 text-[#031018] hover:bg-cyan-200",
                        )}
                        disabled={ship.selected || busy}
                        onClick={() => void handleShip(ship)}
                      >
                        {busy ? (
                          <Loader2 className="animate-spin" />
                        ) : ship.selected ? (
                          <Check />
                        ) : null}
                        {busy ? "Equipping…" : ship.selected ? "Equipped" : "Select ship"}
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        className={cn(
                          "w-full rounded-lg disabled:bg-white/10 disabled:text-muted-foreground",
                          GEM_BUTTON[currency],
                        )}
                        disabled={!affordable || busy}
                        onClick={() => void handleShip(ship)}
                      >
                        {busy ? (
                          <Loader2 className="animate-spin" />
                        ) : (
                          <GemGlyph className={cn("size-3.5", affordable ? null : GEM_TEXT[currency])} />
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
            })}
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
