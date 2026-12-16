import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { recordRun } from "@/lib/game/economy";
import { consumeRunToken, releaseRunToken, verifyRunToken } from "@/lib/game/run-token";
import { rateLimitRequest, readJsonBody } from "@/lib/security";

export const runtime = "nodejs";

const bodySchema = z
  .object({
    score: z.number().int().min(0).max(100_000_000),
    wave: z.number().int().min(1).max(10_000),
    gemsCollected: z.number().int().min(0).max(1_000_000),
    durationMs: z.number().int().min(0).max(6 * 60 * 60 * 1000),
    runToken: z.string().min(20).max(2048),
  })
  .strict();

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Sign in to save this run." }, { status: 401 });
  }

  const limited = rateLimitRequest(request, "game-run", {
    limit: 20,
    windowMs: 5 * 60 * 1000,
    userId: session.user.id,
  });
  if (limited) return limited;

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = bodySchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid run stats." }, { status: 400 });
  }

  const token = verifyRunToken(parsed.data.runToken);
  if (!token || token.uid !== session.user.id) {
    return NextResponse.json(
      { error: "Run session is invalid or expired. Start a new run." },
      { status: 400 },
    );
  }

  const elapsedMs = Date.now() - token.iat;
  if (elapsedMs < 1500) {
    return NextResponse.json({ error: "Run ended too quickly to bank." }, { status: 400 });
  }

  if (!consumeRunToken(token.jti)) {
    return NextResponse.json({ error: "This run has already been banked." }, { status: 409 });
  }

  try {
    const result = await recordRun(
      session.user.id,
      {
        score: parsed.data.score,
        wave: parsed.data.wave,
        gemsCollected: parsed.data.gemsCollected,
        durationMs: Math.min(parsed.data.durationMs, elapsedMs),
      },
      { elapsedMs },
    );
    return NextResponse.json(result);
  } catch (error) {
    releaseRunToken(token.jti);
    console.error("[game] run save failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Could not save this run. Try again." }, { status: 500 });
  }
}
