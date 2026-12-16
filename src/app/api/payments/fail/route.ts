import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getPurchaseForUser, markPurchaseFailed } from "@/lib/payments";

export const runtime = "nodejs";

const bodySchema = z.object({
  purchaseId: z.string().uuid(),
  razorpay_order_id: z.string().min(1).max(120).optional(),
});

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Sign in to update this payment." }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payment details." }, { status: 400 });
  }

  const purchase = await getPurchaseForUser(parsed.data.purchaseId, session.user.id);
  if (!purchase) {
    return NextResponse.json({ error: "Purchase not found." }, { status: 404 });
  }
  if (purchase.status === "paid") {
    return NextResponse.json(
      { error: "This payment is already captured. Gems were added." },
      { status: 409 },
    );
  }
  if (
    parsed.data.razorpay_order_id &&
    purchase.providerRef &&
    purchase.providerRef !== parsed.data.razorpay_order_id
  ) {
    return NextResponse.json({ error: "Payment does not match this order." }, { status: 400 });
  }

  await markPurchaseFailed(purchase.id);
  return NextResponse.json({ ok: true, status: "failed", gemsAdded: 0 });
}
