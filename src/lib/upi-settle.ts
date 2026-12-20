import "server-only";
import { and, desc, eq, like, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { gemTransactions, profiles, purchases, type Purchase } from "@/lib/schema/game";
import { resolvePurchaseColor } from "@/lib/payments";
import type { GemColor } from "@/lib/game/config";

export const UPI_CLAIM_PREFIX = "upi_";

export interface UpiClaim {
  id: string;
  utr: string;
  userId: string | null;
  email: string;
  productName: string;
  gems: number;
  gemColor: GemColor;
  amount: number;
  status: string;
  createdAt: Date;
  paidAt: Date | null;
}

export function utrFromProviderRef(providerRef: string | null): string | null {
  if (!providerRef || !providerRef.startsWith(UPI_CLAIM_PREFIX)) return null;
  const utr = providerRef.slice(UPI_CLAIM_PREFIX.length);
  return /^[0-9]{12}$/.test(utr) ? utr : null;
}

export function toUpiClaim(purchase: Purchase): UpiClaim | null {
  const utr = utrFromProviderRef(purchase.providerRef);
  if (!utr || purchase.provider !== "upi_direct") return null;
  return {
    id: purchase.id,
    utr,
    userId: purchase.userId,
    email: purchase.buyerEmail ?? "",
    productName: purchase.productName,
    gems: purchase.gems,
    gemColor: resolvePurchaseColor(purchase),
    amount: purchase.amount,
    status: purchase.status,
    createdAt: purchase.createdAt,
    paidAt: purchase.paidAt,
  };
}

export async function listUpiClaims(limit = 50): Promise<UpiClaim[]> {
  const rows = await db
    .select()
    .from(purchases)
    .where(and(eq(purchases.provider, "upi_direct"), like(purchases.providerRef, `${UPI_CLAIM_PREFIX}%`)))
    .orderBy(desc(purchases.createdAt))
    .limit(limit);
  return rows.map(toUpiClaim).filter((claim): claim is UpiClaim => claim !== null);
}

export interface SettleResult {
  ok: boolean;
  settled: boolean;
  alreadyPaid: boolean;
  gems?: number;
  color?: GemColor;
  balance?: number;
  error?: string;
}

/**
 * Credits a direct-UPI claim after the operator has confirmed the transfer
 * landed. Runs in one transaction with a row lock so a claim can only ever be
 * settled once, even if the button is double-clicked or two tabs race.
 */
export async function settleUpiClaim(utr: string): Promise<SettleResult> {
  if (!/^[0-9]{12}$/.test(utr)) {
    return { ok: false, settled: false, alreadyPaid: false, error: "Enter a 12-digit UTR." };
  }

  return db.transaction(async (tx) => {
    const [purchase] = await tx
      .select()
      .from(purchases)
      .where(eq(purchases.providerRef, `${UPI_CLAIM_PREFIX}${utr}`))
      .for("update");

    if (!purchase) {
      return {
        ok: false,
        settled: false,
        alreadyPaid: false,
        error: "No claim found for this UTR. The customer must submit it on the gem store first.",
      };
    }
    if (purchase.provider !== "upi_direct") {
      return {
        ok: false,
        settled: false,
        alreadyPaid: false,
        error: "This reference belongs to a Razorpay order, not a UPI claim.",
      };
    }
    if (purchase.status === "paid") {
      return {
        ok: true,
        settled: false,
        alreadyPaid: true,
        gems: purchase.gems,
        color: resolvePurchaseColor(purchase),
      };
    }
    if (!purchase.userId) {
      return { ok: false, settled: false, alreadyPaid: false, error: "Claim has no buyer." };
    }

    const color = resolvePurchaseColor(purchase);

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
      return { ok: false, settled: false, alreadyPaid: false, error: "Profile not found." };
    }

    const field =
      color === "black" ? "blackGems" : color === "green" ? "greenGems" : "whiteGems";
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

    await tx
      .update(purchases)
      .set({
        status: "paid",
        gemColor: color,
        method: "upi",
        providerPaymentId: `${UPI_CLAIM_PREFIX}${utr}`,
        paidAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(purchases.id, purchase.id));

    await tx.insert(gemTransactions).values({
      userId: purchase.userId,
      color,
      delta: purchase.gems,
      reason: `Gem pack — ${purchase.productName} (UPI ${utr})`,
      balanceAfter: profile[field],
      reference: purchase.id,
    });

    return {
      ok: true,
      settled: true,
      alreadyPaid: false,
      gems: purchase.gems,
      color,
      balance: profile[field],
    };
  });
}

export async function rejectUpiClaim(utr: string): Promise<SettleResult> {
  if (!/^[0-9]{12}$/.test(utr)) {
    return { ok: false, settled: false, alreadyPaid: false, error: "Enter a 12-digit UTR." };
  }
  const updated = await db
    .update(purchases)
    .set({ status: "failed", updatedAt: new Date() })
    .where(
      and(
        eq(purchases.providerRef, `${UPI_CLAIM_PREFIX}${utr}`),
        eq(purchases.provider, "upi_direct"),
        ne(purchases.status, "paid"),
      ),
    )
    .returning({ id: purchases.id });

  if (updated.length === 0) {
    return {
      ok: false,
      settled: false,
      alreadyPaid: false,
      error: "Claim not found, already settled, or already rejected.",
    };
  }
  return { ok: true, settled: false, alreadyPaid: false };
}
