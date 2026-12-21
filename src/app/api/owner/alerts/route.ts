import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { isOwnerEmail } from "@/lib/owner";
import { acknowledgeAlert } from "@/lib/alerts";
import { readJsonBody } from "@/lib/security";

export const runtime = "nodejs";

const bodySchema = z.object({ id: z.string().uuid() }).strict();

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!isOwnerEmail(session.user.email)) {
    return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  }

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = bodySchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid alert." }, { status: 400 });
  }

  const ok = await acknowledgeAlert(parsed.data.id);
  if (!ok) return NextResponse.json({ error: "Alert not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
