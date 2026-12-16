import type { Metadata } from "next";
import { getSession } from "@/lib/session";
import { ensureProfile } from "@/lib/game/economy";
import { SHIPS, UPGRADES, upgradeCost } from "@/lib/game/config";
import { ShopClient } from "@/components/shop/shop-client";

export const metadata: Metadata = {
  title: "Ship shop — Crystal Land",
};

export default async function ShopPage() {
  const session = await getSession();
  if (!session) return null;
  const profile = await ensureProfile(session.user.id);

  const upgrades = UPGRADES.map((def) => {
    const level = profile.upgrades[def.id] ?? 0;
    return {
      ...def,
      level,
      cost: level >= def.maxLevel ? null : upgradeCost(def, level),
    };
  });

  const ships = SHIPS.map((ship) => ({
    ...ship,
    owned: profile.ownedShips.includes(ship.id),
    selected: profile.selectedShip === ship.id,
  }));

  return (
    <ShopClient
      initialBalances={{
        white: profile.whiteGems,
        black: profile.blackGems,
        green: profile.greenGems,
      }}
      initialUpgrades={upgrades}
      initialShips={ships}
    />
  );
}
