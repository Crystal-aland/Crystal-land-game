"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/session";
import { balancesOf, buyShip, buyUpgrade, ensureProfile, selectShip } from "@/lib/game/economy";
import type { GemBalances } from "@/lib/game/config";

const idSchema = z.string().min(1).max(40).regex(/^[a-zA-Z][a-zA-Z0-9]*$/);

export type ShopActionResult =
  | { ok: true; balances: GemBalances; level?: number; shipId?: string }
  | { ok: false; error: string };

export async function purchaseUpgradeAction(upgradeId: string): Promise<ShopActionResult> {
  const session = await requireSession();
  if (!session) return { ok: false, error: "Sign in to buy upgrades." };
  if (!idSchema.safeParse(upgradeId).success) return { ok: false, error: "Unknown upgrade." };

  const result = await buyUpgrade(session.user.id, upgradeId);
  if (!result.ok) return result;

  revalidatePath("/", "layout");
  return { ok: true, balances: result.balances, level: result.level };
}

export async function purchaseShipAction(shipId: string): Promise<ShopActionResult> {
  const session = await requireSession();
  if (!session) return { ok: false, error: "Sign in to buy ships." };
  if (!idSchema.safeParse(shipId).success) return { ok: false, error: "Unknown ship." };

  const result = await buyShip(session.user.id, shipId);
  if (!result.ok) return result;

  revalidatePath("/", "layout");
  return { ok: true, balances: result.balances, shipId };
}

export async function selectShipAction(shipId: string): Promise<ShopActionResult> {
  const session = await requireSession();
  if (!session) return { ok: false, error: "Sign in to change ships." };
  if (!idSchema.safeParse(shipId).success) return { ok: false, error: "Unknown ship." };

  const result = await selectShip(session.user.id, shipId);
  if (!result.ok) return result;

  const profile = await ensureProfile(session.user.id);
  revalidatePath("/", "layout");
  return { ok: true, balances: balancesOf(profile), shipId };
}
