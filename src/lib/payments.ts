import "server-only";
import { and, eq, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  gemTransactions,
  profiles,
  purchases,
  type Purchase,
} from "@/lib/schema/game";
import { GEM_PACK_BY_ID, type GemColor } from "@/lib/game/config";

export interface FulfillResult {
  ok: boolean;
  alreadyPaid: boolean;
  balance?: number;
  gems?: number;
  color?: GemColor;
  error?: string;
}

export function resolvePurchaseColor(purchase: Purchase): GemColor {
  const stored = purchase.gemColor;
  if (stored === "white" || stored === "black" || stored === "green") return stored;
  return GEM_PACK_BY_ID[purchase.productId]?.color ?? "white";
}

function balanceField(color: GemColor) {
  return color === "black" ? "blackGems" : color === "green" ? "greenGems" : "whiteGems";
}

export function purchaseIsPaid(purchase: Purchase): boolean {
  return purchase.status === "paid";
}

export async function getPurchaseForUser(purchaseId: string, userId: string) {
  const [purchase] = await db
    .select()
    .from(purchases)
    .where(eq(purchases.id, purchaseId))
    .limit(1);
  if (!purchase || purchase.userId !== userId) return null;
  return purchase;
}

export async function getPurchaseByProviderRef(providerRef: string) {
  const [purchase] = await db
    .select()
    .from(purchases)
    .where(eq(purchases.providerRef, providerRef))
    .limit(1);
  return purchase ?? null;
}

export async function markPurchaseFailed(purchaseId: string): Promise<boolean> {
  const updated = await db
    .update(purchases)
    .set({ status: "failed", updatedAt: new Date() })
    .where(and(eq(purchases.id, purchaseId), ne(purchases.status, "paid")))
    .returning({ id: purchases.id });
  return updated.length > 0;
}

export async function fulfillPurchase(
  purchaseId: string,
  payment: { paymentId: string; method?: string | null },
): Promise<FulfillResult> {
  return db.transaction(async (tx) => {
    const [purchase] = await tx
      .select()
      .from(purchases)
      .where(eq(purchases.id, purchaseId))
      .for("update");

    if (!purchase) return { ok: false, alreadyPaid: false, error: "Purchase not found." };
    if (purchase.status === "paid") {
      return {
        ok: true,
        alreadyPaid: true,
        gems: purchase.gems,
        color: resolvePurchaseColor(purchase),
        balance: undefined,
      };
    }
    if (!purchase.userId) {
      return { ok: false, alreadyPaid: false, error: "Purchase has no buyer." };
    }

    const color = resolvePurchaseColor(purchase);

    await tx
      .update(purchases)
      .set({
        status: "paid",
        gemColor: color,
        providerPaymentId: payment.paymentId,
        method: payment.method ?? null,
        paidAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(purchases.id, purchase.id));

    await tx
      .insert(profiles)
      .values({ userId: purchase.userId })
      .onConflictDoNothing({ target: profiles.userId });

    const [current] = await tx
      .select()
      .from(profiles)
      .where(eq(profiles.userId, purchase.userId))
      .for("update");
    if (!current) {
      return { ok: false, alreadyPaid: false, error: "Profile not found." };
    }

    const field = balanceField(color);
    const nextBalance = current[field] + purchase.gems;
    const [profile] = await tx
      .update(profiles)
      .set({
        [field]: nextBalance,
        totalGemsEarned: current.totalGemsEarned + purchase.gems,
        updatedAt: new Date(),
      })
      .where(eq(profiles.userId, purchase.userId))
      .returning();

    await tx.insert(gemTransactions).values({
      userId: purchase.userId,
      color,
      delta: purchase.gems,
      reason: `Gem pack — ${purchase.productName}`,
      balanceAfter: profile[balanceField(color)],
      reference: purchase.id,
    });

    return {
      ok: true,
      alreadyPaid: false,
      gems: purchase.gems,
      color,
      balance: profile[balanceField(color)],
    };
  });
}
