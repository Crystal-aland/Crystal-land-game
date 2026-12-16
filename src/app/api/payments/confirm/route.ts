import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
  getPurchaseForUser,
  fulfillPurchase,
  markPurchaseFailed,
} from "@/lib/payments";
import { getRazorpayPayment } from "@/lib/razorpay";
import { rateLimitRequest, readJsonBody } from "@/lib/security";

export const runtime = "nodejs";

const bodySchema = z
  .object({
    purchaseId: z.string().uuid(),
    razorpay_payment_id: z.string().min(1).max(120),
    razorpay_order_id: z.string().min(1).max(120),
  })
  .strict();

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

  try {
    const payment = await getRazorpayPayment(parsed.data.razorpay_payment_id);
    if (
      payment.order_id !== purchase.providerRef ||
      payment.amount !== purchase.amount ||
      payment.currency !== "INR" ||
      payment.status !== "captured"
    ) {
      console.error("[payments] confirmation rejected", purchase.id, payment.status);
      if (payment.status === "failed") {
        await markPurchaseFailed(purchase.id);
        return NextResponse.json(
          { error: "Payment failed. No gems were added.", gemsAdded: 0 },
          { status: 400 },
        );
      }
      return NextResponse.json(
        { error: "Payment is not captured yet. If money left your account, it will settle shortly." },
        { status: 400 },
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
