import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { recordAlert } from "@/lib/alerts";
import { getClientIp } from "@/lib/security";
import {
  fulfillPurchase,
  getPurchaseByProviderRef,
  isSettleablePayment,
  markPurchaseFailed,
} from "@/lib/payments";

export const runtime = "nodejs";

interface RazorpayWebhookPayment {
  id: string;
  order_id?: string;
  amount?: number;
  currency?: string;
  status?: string;
  method?: string;
  captured?: boolean;
  vpa?: string | null;
  notes?: Record<string, string>;
}

interface RazorpayWebhookBody {
  event?: string;
  payload?: {
    payment?: { entity?: RazorpayWebhookPayment };
    order?: { entity?: { id?: string; amount?: number; currency?: string } };
  };
}

function verifySignature(raw: string, signature: string | null, secret: string): boolean {
  if (!signature) return false;
  const expected = crypto.createHmac("sha256", secret).update(raw).digest("hex");
  const expectedBuffer = Buffer.from(expected);
  const receivedBuffer = Buffer.from(signature);
  if (expectedBuffer.length !== receivedBuffer.length) return false;
  return crypto.timingSafeEqual(expectedBuffer, receivedBuffer);
}

export async function POST(request: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) {
    console.error("[razorpay webhook] RAZORPAY_WEBHOOK_SECRET is not set");
    return NextResponse.json({ error: "Webhook not configured." }, { status: 500 });
  }

  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > 256 * 1024) {
    return NextResponse.json({ error: "Payload too large." }, { status: 413 });
  }

  const raw = await request.text();
  if (raw.length > 256 * 1024) {
    return NextResponse.json({ error: "Payload too large." }, { status: 413 });
  }
  const signature = request.headers.get("x-razorpay-signature");
  if (!verifySignature(raw, signature, secret)) {
    void recordAlert({
      kind: "webhook_bad_signature",
      severity: "critical",
      title: "Forged payment webhook rejected",
      detail: `A request to the Razorpay webhook had a missing or invalid signature and was rejected. Someone may be trying to fake a payment.`,
      ip: getClientIp(request),
      path: "/api/webhooks/razorpay",
      metadata: { signed: Boolean(signature), bytes: raw.length },
    }).catch(() => undefined);
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  let body: RazorpayWebhookBody;
  try {
    body = JSON.parse(raw) as RazorpayWebhookBody;
  } catch {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  try {
    if (body.event === "payment.failed" || body.event === "order.payment.failed") {
      const payment = body.payload?.payment?.entity;
      const orderId = payment?.order_id ?? body.payload?.order?.entity?.id;
      if (orderId) {
        const purchase = await getPurchaseByProviderRef(orderId);
        if (purchase && purchase.status !== "paid") {
          await markPurchaseFailed(purchase.id);
        }
      }
      return NextResponse.json({ ok: true });
    }

    if (body.event === "payment.captured" || body.event === "order.paid") {
      const payment = body.payload?.payment?.entity;
      const orderId = payment?.order_id ?? body.payload?.order?.entity?.id;
      if (!payment || !orderId) {
        return NextResponse.json({ ok: true });
      }

      const purchase = await getPurchaseByProviderRef(orderId);
      if (!purchase || purchase.status === "paid") {
        return NextResponse.json({ ok: true });
      }
      if (!purchase.userId) {
        return NextResponse.json({ ok: true });
      }
      if (
        typeof payment.amount !== "number" ||
        typeof payment.currency !== "string" ||
        !isSettleablePayment(
          {
            status: payment.status ?? "captured",
            amount: payment.amount,
            currency: payment.currency,
            captured: payment.captured,
            vpa: payment.vpa,
            order_id: payment.order_id,
            notes: payment.notes,
          },
          purchase,
        )
      ) {
        console.error("[razorpay webhook] payment rejected", purchase.id, payment.status);
        return NextResponse.json({ ok: true });
      }

      await fulfillPurchase(purchase.id, { paymentId: payment.id, method: payment.method });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(
      "[razorpay webhook] processing failed",
      error instanceof Error ? error.message : error,
    );
    return NextResponse.json({ error: "Processing failed." }, { status: 500 });
  }
}
