import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { buyRevive } from "@/lib/game/economy";

export const runtime = "nodejs";

const bodySchema = z.object({
  revives: z.number().int().min(0).max(10),
});

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Sign in to revive." }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid revive request." }, { status: 400 });
  }

  try {
    const result = await buyRevive(session.user.id, parsed.data.revives);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    return NextResponse.json({
      balance: result.balance,
      balances: result.balances,
      currency: result.currency,
      cost: result.cost,
    });
  } catch (error) {
    console.error("[game] revive failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Could not revive. Try again." }, { status: 500 });
  }
}
