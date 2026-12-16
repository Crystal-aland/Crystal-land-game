import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { buyRevive } from "@/lib/game/economy";
import {
  consumeRunToken,
  issueRunToken,
  MAX_REVIVES,
  releaseRunToken,
  verifyRunToken,
} from "@/lib/game/run-token";
import { rateLimitRequest, readJsonBody } from "@/lib/security";

export const runtime = "nodejs";

const bodySchema = z
  .object({
    revives: z.number().int().min(0).max(MAX_REVIVES),
    runToken: z.string().min(20).max(2048),
  })
  .strict();

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Sign in to revive." }, { status: 401 });
  }

  const limited = rateLimitRequest(request, "game-revive", {
    limit: 20,
    windowMs: 5 * 60 * 1000,
    userId: session.user.id,
  });
  if (limited) return limited;

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = bodySchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid revive request." }, { status: 400 });
  }

  const token = verifyRunToken(parsed.data.runToken);
  if (!token || token.uid !== session.user.id) {
    return NextResponse.json({ error: "Run session is invalid or expired." }, { status: 400 });
  }
  if (token.rev !== parsed.data.revives) {
    return NextResponse.json({ error: "Revive count does not match this run." }, { status: 400 });
  }
  if (token.rev >= MAX_REVIVES) {
    return NextResponse.json({ error: "No revives left for this run." }, { status: 400 });
  }

  if (!consumeRunToken(token.jti)) {
    return NextResponse.json({ error: "This revive was already processed." }, { status: 409 });
  }

  try {
    const result = await buyRevive(session.user.id, token.rev);
    if (!result.ok) {
      releaseRunToken(token.jti);
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    const next = issueRunToken(session.user.id, token.rev + 1);
    return NextResponse.json({
      balance: result.balance,
      balances: result.balances,
      currency: result.currency,
      cost: result.cost,
      runToken: next.token,
    });
  } catch (error) {
    releaseRunToken(token.jti);
    console.error("[game] revive failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Could not revive. Try again." }, { status: 500 });
  }
}
