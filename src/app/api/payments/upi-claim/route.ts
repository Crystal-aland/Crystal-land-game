import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { purchases } from "@/lib/schema/game";
import { GEM_PACK_BY_ID } from "@/lib/game/config";
import { rateLimitRequest, readJsonBody, getClientIp } from "@/lib/security";
import { recordAlert } from "@/lib/alerts";

export const runtime = "nodejs";

const bodySchema = z
  .object({
    productId: z.string().min(1).max(80),
    utr: z
      .string()
      .trim()
      .regex(/^[0-9]{12}$/, "Enter the 12-digit UTR / reference number from your UPI app."),
  })
  .strict();

/**
 * Records a direct UPI transfer the customer says they made. Nothing is
 * credited here: the row stays "created" until an operator matches the UTR in
 * the bank/Razorpay dashboard and settles it, so an unverified claim can never
 * mint gems.
 */
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Sign in to claim a payment." }, { status: 401 });
  }

  const limited = rateLimitRequest(request, "payments-upi-claim", {
    limit: 5,
    windowMs: 10 * 60 * 1000,
    userId: session.user.id,
  });
  if (limited) return limited;

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = bodySchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payment details." },
      { status: 400 },
    );
  }

  const pack = GEM_PACK_BY_ID[parsed.data.productId];
  if (!pack) {
    return NextResponse.json({ error: "Gem pack not found." }, { status: 400 });
  }

  const reference = `upi_${parsed.data.utr}`;
  const existing = await db
    .select({ id: purchases.id, userId: purchases.userId, status: purchases.status })
    .from(purchases)
    .where(eq(purchases.providerRef, reference))
    .limit(1);

  if (existing.length > 0) {
    const row = existing[0];
    if (row.userId === session.user.id) {
      return NextResponse.json({
        ok: true,
        duplicate: true,
        status: row.status,
        message: "We already have this UTR. Gems are added once it is verified.",
      });
    }
    void recordAlert({
      kind: "upi_claim_conflict",
      severity: "critical",
      title: "Duplicate UTR claimed by another account",
      detail: `UTR ${parsed.data.utr} was already claimed by another account (${row.status}). The new claim from ${session.user.email} was refused. Someone may be reusing a payment reference.`,
      actorEmail: session.user.email,
      ip: getClientIp(request),
      path: "/api/payments/upi-claim",
      metadata: { utr: parsed.data.utr, existingStatus: row.status, productId: parsed.data.productId },
    }).catch(() => undefined);
    return NextResponse.json(
      { error: "This UTR has already been submitted." },
      { status: 409 },
    );
  }

  const [purchase] = await db
    .insert(purchases)
    .values({
      userId: session.user.id,
      buyerEmail: session.user.email,
      type: "one_time",
      productId: pack.id,
      productName: pack.name,
      amount: pack.amountPaise,
      currency: "INR",
      gems: pack.gems,
      gemColor: pack.color,
      status: "created",
      provider: "upi_direct",
      providerRef: reference,
      method: "upi",
    })
    .returning({ id: purchases.id });

  console.log("[upi-claim] recorded", purchase.id, pack.id, parsed.data.utr);

  return NextResponse.json({
    ok: true,
    purchaseId: purchase.id,
    status: "created",
    message:
      "Payment noted. We will verify it with the bank and add your gems — usually within a few hours.",
  });
}
