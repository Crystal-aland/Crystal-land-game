import "server-only";
import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  gemTransactions,
  profiles,
  purchases,
  type Purchase,
} from "@/lib/schema/game";
import { GEM_PACK_BY_ID, type GemColor } from "@/lib/game/config";
import { listPaymentsForOrder } from "@/lib/razorpay";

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

/**
 * Razorpay's test-mode simulators always report "captured" even when the user
 * cancels inside their UPI app. Such a payment must never grant gems.
 */
const SIMULATOR_VPAS = new Set(["success@razorpay", "failure@razorpay"]);

export function isSettleablePayment(
  payment: {
    status: string;
    amount: number;
    currency: string;
    captured?: boolean;
    vpa?: string | null;
    order_id?: string;
    notes?: Record<string, string>;
  },
  purchase: Purchase,
): boolean {
  if (payment.status !== "captured") return false;
  if (payment.captured === false) return false;
  if (payment.amount !== purchase.amount) return false;
  if (payment.currency !== purchase.currency) return false;
  if (payment.order_id && purchase.providerRef && payment.order_id !== purchase.providerRef) {
    return false;
  }
  const vpa = payment.vpa?.trim().toLowerCase();
  if (vpa && SIMULATOR_VPAS.has(vpa)) return false;
  const notedPurchaseId = payment.notes?.purchaseId;
  if (notedPurchaseId && notedPurchaseId !== purchase.id) return false;
  return true;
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

export interface SyncPurchaseResult {
  status: "paid" | "pending" | "failed";
  gems?: number;
  color?: GemColor;
  balance?: number;
  alreadyPaid?: boolean;
  attempts?: number;
}

/**
 * The single source of truth for "did this purchase actually get paid?".
 * Gems are only granted when Razorpay reports the matching payment as
 * captured — never because the checkout closed, the app was dismissed, or a
 * browser callback fired before the UPI app confirmed.
 */
export async function syncPurchaseWithProvider(purchase: Purchase): Promise<SyncPurchaseResult> {
  if (purchase.status === "paid") {
    return {
      status: "paid",
      alreadyPaid: true,
      gems: purchase.gems,
      color: resolvePurchaseColor(purchase),
    };
  }

  // UPI transfers claimed from a bank app are settled by an operator after the
  // money is matched; the provider API cannot confirm them, so never guess.
  if (purchase.provider !== "razorpay") {
    return { status: "pending" };
  }

  if (!purchase.providerRef) {
    return { status: "pending" };
  }

  const payments = await listPaymentsForOrder(purchase.providerRef);

  const captured = payments.find((payment) => isSettleablePayment(payment, purchase));
  if (captured) {
    const result = await fulfillPurchase(purchase.id, {
      paymentId: captured.id,
      method: captured.method,
    });
    if (!result.ok) return { status: "pending" };
    return {
      status: "paid",
      gems: result.gems ?? purchase.gems,
      color: result.color ?? resolvePurchaseColor(purchase),
      balance: result.balance,
      alreadyPaid: result.alreadyPaid,
    };
  }

  if (payments.length > 0 && payments.every((payment) => payment.status === "failed")) {
    await markPurchaseFailed(purchase.id);
    return { status: "failed" };
  }

  // Every attempt reached a terminal state but none was a settleable capture
  // (e.g. a test-mode simulator payment). No money moved, so close it out
  // instead of leaving it "pending" forever.
  const inFlight = payments.some(
    (payment) => payment.status === "created" || payment.status === "authorized",
  );
  if (payments.length > 0 && !inFlight) {
    await markPurchaseFailed(purchase.id);
    return { status: "failed", attempts: payments.length };
  }

  return { status: "pending", attempts: payments.length };
}

/**
 * Re-checks unfinished purchases against Razorpay and settles them.
 * Resolution only ever comes from the provider's payment list, so a cancelled
 * checkout cannot be credited and a paid one self-heals.
 */
export async function reconcilePendingPurchases(userId: string): Promise<void> {
  const pending = await db
    .select()
    .from(purchases)
    .where(and(eq(purchases.userId, userId), inArray(purchases.status, ["created", "failed"])))
    .orderBy(desc(purchases.createdAt))
    .limit(5);

  const releasable = pending
    .filter(
      (purchase) =>
        purchase.provider === "razorpay" &&
        Boolean(purchase.providerRef) &&
        purchase.createdAt instanceof Date &&
        Date.now() - purchase.createdAt.getTime() > 60 * 1000,
    )
    .slice(0, 3);

  await Promise.allSettled(
    releasable.map(async (purchase) => {
      try {
        const result = await syncPurchaseWithProvider(purchase);
        if (result.status !== "pending") return;
        // No captured payment and the order is old: treat as abandoned so it
        // stops showing as "Pending" forever. Gems are never granted here.
        const ageMs = purchase.createdAt instanceof Date ? Date.now() - purchase.createdAt.getTime() : 0;
        if (purchase.status === "created" && ageMs > 24 * 60 * 60 * 1000) {
          await markPurchaseFailed(purchase.id);
        }
      } catch (error) {
        console.error(
          "[payments] reconcile failed",
          purchase.id,
          error instanceof Error ? error.message : error,
        );
      }
    }),
  );
}
