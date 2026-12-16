import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { issueRunToken } from "@/lib/game/run-token";
import { rateLimitRequest } from "@/lib/security";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Sign in to start a run." }, { status: 401 });
  }

  const limited = rateLimitRequest(request, "game-start", {
    limit: 30,
    windowMs: 10 * 60 * 1000,
    userId: session.user.id,
  });
  if (limited) return limited;

  try {
    const { token, expiresAt } = issueRunToken(session.user.id);
    return NextResponse.json({ token, expiresAt });
  } catch (error) {
    console.error("[game] run start failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Could not start this run. Try again." }, { status: 500 });
  }
}
