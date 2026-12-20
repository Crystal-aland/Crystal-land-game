import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { isOwnerEmail } from "@/lib/owner";
import { rejectUpiClaim, settleUpiClaim } from "@/lib/upi-settle";
import { rateLimitRequest, readJsonBody } from "@/lib/security";

export const runtime = "nodejs";

const bodySchema = z
  .object({
    utr: z.string().trim().regex(/^[0-9]{12}$/),
    action: z.enum(["settle", "reject"]),
  })
  .strict();

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }
  if (!isOwnerEmail(session.user.email)) {
    return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  }

  const limited = rateLimitRequest(request, "owner-upi-settle", {
    limit: 30,
    windowMs: 60 * 1000,
    userId: session.user.id,
  });
  if (limited) return limited;

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = bodySchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a 12-digit UTR." }, { status: 400 });
  }

  const result =
    parsed.data.action === "settle"
      ? await settleUpiClaim(parsed.data.utr)
      : await rejectUpiClaim(parsed.data.utr);

  if (!result.ok) {
    return NextResponse.json({ error: result.error ?? "Could not update the claim." }, { status: 400 });
  }

  return NextResponse.json(result);
}
