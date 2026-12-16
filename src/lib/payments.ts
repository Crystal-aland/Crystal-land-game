import "server-only";
import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  gemTransactions,
  profiles,
  purchases,
  type Purchase,
} from "@/lib/schema/game";

export interface FulfillResult {
  ok: boolean;
  alreadyPaid: boolean;
  balance?: number;
  gems?: number;
  error?: string;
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
        balance: undefined,
      };
    }
    if (!purchase.userId) {
      return { ok: false, alreadyPaid: false, error: "Purchase has no buyer." };
    }

    await tx
      .update(purchases)
      .set({
        status: "paid",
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

    const [profile] = await tx
      .update(profiles)
      .set({
        gems: sql`${profiles.gems} + ${purchase.gems}`,
        totalGemsEarned: sql`${profiles.totalGemsEarned} + ${purchase.gems}`,
        updatedAt: new Date(),
      })
      .where(eq(profiles.userId, purchase.userId))
      .returning();

    await tx.insert(gemTransactions).values({
      userId: purchase.userId,
      delta: purchase.gems,
      reason: `Gem pack — ${purchase.productName}`,
      balanceAfter: profile.gems,
      reference: purchase.id,
    });

    return {
      ok: true,
      alreadyPaid: false,
      gems: purchase.gems,
      balance: profile.gems,
    };
  });
}
