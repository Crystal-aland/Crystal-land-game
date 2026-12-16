import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { recordRun } from "@/lib/game/economy";

export const runtime = "nodejs";

const bodySchema = z.object({
  score: z.number().finite(),
  wave: z.number().finite(),
  gemsCollected: z.number().finite(),
  durationMs: z.number().finite(),
});

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Sign in to save this run." }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid run stats." }, { status: 400 });
  }

  try {
    const result = await recordRun(session.user.id, parsed.data);
    return NextResponse.json(result);
  } catch (error) {
    console.error("[game] run save failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Could not save this run. Try again." }, { status: 500 });
  }
}
