import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
  getPurchaseForUser,
  fulfillPurchase,
  markPurchaseFailed,
} from "@/lib/payments";
import { getRazorpayPayment, type RazorpayPayment } from "@/lib/razorpay";
import { rateLimitRequest, readJsonBody } from "@/lib/security";

export const runtime = "nodejs";

const bodySchema = z
  .object({
    purchaseId: z.string().uuid(),
    razorpay_payment_id: z.string().min(1).max(120),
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

async function readCapturedPayment(
  paymentId: string,
  purchase: { providerRef: string | null; amount: number },
): Promise<{ payment: RazorpayPayment | null; mismatch: boolean }> {
  let payment: RazorpayPayment | null = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    payment = await getRazorpayPayment(paymentId);
    const belongsToOrder =
      payment.order_id === purchase.providerRef &&
      payment.amount === purchase.amount &&
      payment.currency === "INR";
    if (!belongsToOrder) return { payment, mismatch: true };
    if (payment.status === "captured") return { payment, mismatch: false };
    if (payment.status === "failed") return { payment, mismatch: false };
    // UPI/authorised payments can take a moment to be captured — wait briefly.
    await new Promise((resolve) => setTimeout(resolve, 1200));
  }
  return { payment, mismatch: false };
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
    const { payment, mismatch } = await readCapturedPayment(
      parsed.data.razorpay_payment_id,
      purchase,
    );
    if (!payment) {
      return NextResponse.json({ error: "Payment not found." }, { status: 400 });
    }
    if (mismatch) {
      console.error("[payments] confirmation rejected — order/amount mismatch", purchase.id);
      return NextResponse.json({ error: "Payment does not match this order." }, { status: 400 });
    }
    if (payment.status === "failed") {
      await markPurchaseFailed(purchase.id);
      return NextResponse.json(
        { error: "Payment failed. No gems were added.", gemsAdded: 0 },
        { status: 400 },
      );
    }
    if (payment.status !== "captured") {
      console.error("[payments] confirmation pending", purchase.id, payment.status);
      return NextResponse.json(
        {
          error:
            "Payment is still processing. Gems appear automatically once your bank confirms it — no need to pay again.",
          pending: true,
        },
        { status: 202 },
      );
    }

    const result = await fulfillPurchase(purchase.id, {
      paymentId: payment.id,
      method: payment.method,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error ?? "Could not apply payment." }, { status: 400 });
    }

    return NextResponse.json({
      gems: purchase.gems,
      color: result.color ?? purchase.gemColor,
      balance: result.balance ?? null,
      alreadyPaid: result.alreadyPaid,
    });
  } catch (error) {
    console.error("[payments] confirm failed", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: "Could not confirm the payment. Please contact support if you were charged." },
      { status: 500 },
    );
  }
}
