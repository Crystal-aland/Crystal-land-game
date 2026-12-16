"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/session";
import { balancesOf, buyShip, buyUpgrade, ensureProfile, selectShip } from "@/lib/game/economy";
import type { GemBalances } from "@/lib/game/config";

export type ShopActionResult =
  | { ok: true; balances: GemBalances; level?: number; shipId?: string }
  | { ok: false; error: string };

export async function purchaseUpgradeAction(upgradeId: string): Promise<ShopActionResult> {
  const session = await requireSession();
  if (!session) return { ok: false, error: "Sign in to buy upgrades." };

  const result = await buyUpgrade(session.user.id, upgradeId);
  if (!result.ok) return result;

  revalidatePath("/", "layout");
  return { ok: true, balances: result.balances, level: result.level };
}

export async function purchaseShipAction(shipId: string): Promise<ShopActionResult> {
  const session = await requireSession();
  if (!session) return { ok: false, error: "Sign in to buy ships." };

  const result = await buyShip(session.user.id, shipId);
  if (!result.ok) return result;

  revalidatePath("/", "layout");
  return { ok: true, balances: result.balances, shipId };
}

export async function selectShipAction(shipId: string): Promise<ShopActionResult> {
  const session = await requireSession();
  if (!session) return { ok: false, error: "Sign in to change ships." };

  const result = await selectShip(session.user.id, shipId);
  if (!result.ok) return result;

  const profile = await ensureProfile(session.user.id);
  revalidatePath("/", "layout");
  return { ok: true, balances: balancesOf(profile), shipId };
}
