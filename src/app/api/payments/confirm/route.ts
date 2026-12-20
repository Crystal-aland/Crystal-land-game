import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getPurchaseForUser, syncPurchaseWithProvider } from "@/lib/payments";
import { rateLimitRequest, readJsonBody } from "@/lib/security";

export const runtime = "nodejs";

const bodySchema = z
  .object({
    purchaseId: z.string().uuid(),
    razorpay_payment_id: z.string().min(1).max(120).optional(),
    razorpay_order_id: z.string().min(1).max(120),
    razorpay_signature: z.string().min(1).max(256).optional(),
  })
  .strict();

function signatureMatches(orderId: string, paymentId: string, signature: string, secret: string) {
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Sign in to confirm this payment." }, { status: 401 });
  }

  const limited = rateLimitRequest(request, "payments-confirm", {
    limit: 20,
    windowMs: 60 * 1000,
    userId: session.user.id,
  });
  if (limited) return limited;

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = bodySchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payment details." }, { status: 400 });
  }

  const purchase = await getPurchaseForUser(parsed.data.purchaseId, session.user.id);
  if (!purchase) {
    return NextResponse.json({ error: "Purchase not found." }, { status: 404 });
  }
  if (!purchase.providerRef || purchase.providerRef !== parsed.data.razorpay_order_id) {
    return NextResponse.json({ error: "Payment does not match this order." }, { status: 400 });
  }

  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (
    keySecret &&
    parsed.data.razorpay_payment_id &&
    parsed.data.razorpay_signature &&
    !signatureMatches(
      parsed.data.razorpay_order_id,
      parsed.data.razorpay_payment_id,
      parsed.data.razorpay_signature,
      keySecret,
    )
  ) {
    return NextResponse.json({ error: "Payment signature is invalid." }, { status: 400 });
  }

  try {
    // Provider is the source of truth: gems are only added once Razorpay
    // reports the matching payment as captured. A checkout callback alone,
    // with no captured payment, resolves to "pending", never "paid".
    const result = await syncPurchaseWithProvider(purchase);

    if (result.status === "paid") {
      return NextResponse.json({
        gems: result.gems,
        color: result.color,
        balance: result.balance ?? null,
        alreadyPaid: result.alreadyPaid ?? false,
        status: "paid",
      });
    }

    if (result.status === "failed") {
      return NextResponse.json(
        { error: "Payment failed. No gems were added.", gemsAdded: 0, status: "failed" },
        { status: 400 },
      );
    }

    return NextResponse.json(
      {
        error:
          "Waiting for your bank to confirm the payment. Gems appear automatically the moment it clears — no need to pay again.",
        pending: true,
        status: "pending",
      },
      { status: 202 },
    );
  } catch (error) {
    console.error("[payments] confirm failed", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: "Could not confirm the payment. Please contact support if you were charged." },
      { status: 500 },
    );
  }
}
