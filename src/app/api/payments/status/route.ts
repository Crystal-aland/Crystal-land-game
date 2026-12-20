import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getPurchaseForUser, syncPurchaseWithProvider } from "@/lib/payments";
import { rateLimitRequest } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({ purchaseId: z.string().uuid() });

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Sign in to check this payment." }, { status: 401 });
  }

  const limited = rateLimitRequest(request, "payments-status", {
    limit: 60,
    windowMs: 60 * 1000,
    userId: session.user.id,
  });
  if (limited) return limited;

  const url = new URL(request.url);
  const parsed = querySchema.safeParse({ purchaseId: url.searchParams.get("purchaseId") });
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid purchase." }, { status: 400 });
  }

  const purchase = await getPurchaseForUser(parsed.data.purchaseId, session.user.id);
  if (!purchase) {
    return NextResponse.json({ error: "Purchase not found." }, { status: 404 });
  }

  try {
    const result = await syncPurchaseWithProvider(purchase);
    return NextResponse.json({
      status: result.status,
      gems: result.gems ?? null,
      color: result.color ?? null,
      balance: result.balance ?? null,
      attempts: result.attempts ?? null,
    });
  } catch (error) {
    console.error("[payments] status failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ status: "pending" });
  }
}
