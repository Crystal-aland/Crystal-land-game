import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { purchases } from "@/lib/schema/game";
import { GEM_PACK_BY_ID } from "@/lib/game/config";
import { createRazorpayOrder, getPublicRazorpayKeyId, getRazorpayMode } from "@/lib/razorpay";
import { rateLimitRequest, readJsonBody } from "@/lib/security";

export const runtime = "nodejs";

const bodySchema = z
  .object({
    productId: z.string().min(1).max(80),
  })
  .strict();

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Sign in to buy gems." }, { status: 401 });
  }

  const limited = rateLimitRequest(request, "payments-create", {
    limit: 10,
    windowMs: 60 * 1000,
    userId: session.user.id,
  });
  if (limited) return limited;

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = bodySchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid gem pack." }, { status: 400 });
  }

  const pack = GEM_PACK_BY_ID[parsed.data.productId];
  if (!pack) {
    return NextResponse.json({ error: "Gem pack not found." }, { status: 400 });
  }

  const keyId = getPublicRazorpayKeyId();
  if (!keyId) {
    return NextResponse.json({ error: "Payments are not configured yet." }, { status: 503 });
  }

  // Until live API keys are configured, Razorpay checkout would only run in
  // test mode. UPI QR + UTR claim is the sole purchase path in that state.
  if (getRazorpayMode() !== "live") {
    return NextResponse.json(
      { error: "Card/UPI checkout is temporarily unavailable. Use the UPI QR option to buy gems." },
      { status: 503 },
    );
  }

  let purchaseId: string | null = null;

  try {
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
        provider: "razorpay",
      })
      .returning();

    purchaseId = purchase.id;

    const order = await createRazorpayOrder({
      amountPaise: pack.amountPaise,
      receipt: purchase.id,
      notes: {
        purchaseId: purchase.id,
        productId: pack.id,
        userId: session.user.id,
      },
    });

    if (order.amount !== pack.amountPaise || order.currency !== "INR") {
      console.error("[payments] order mismatch", order.id, order.amount, order.currency);
      return NextResponse.json({ error: "Could not start checkout." }, { status: 502 });
    }

    await db
      .update(purchases)
      .set({ providerRef: order.id, updatedAt: new Date() })
      .where(eq(purchases.id, purchase.id));

    return NextResponse.json({
      purchaseId: purchase.id,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId,
      mode: getRazorpayMode(),
      packName: pack.name,
      gems: pack.gems,
      color: pack.color,
      prefill: {
        name: session.user.name,
        email: session.user.email,
      },
    });
  } catch (error) {
    console.error("[payments] create failed", error instanceof Error ? error.message : error);
    if (purchaseId) {
      await db
        .update(purchases)
        .set({ status: "failed", updatedAt: new Date() })
        .where(eq(purchases.id, purchaseId))
        .catch(() => undefined);
    }
    return NextResponse.json(
      { error: "Could not start checkout. Try again in a moment." },
      { status: 500 },
    );
  }
}
