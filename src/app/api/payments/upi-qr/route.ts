import QRCode from "qrcode";
import { NextResponse } from "next/server";
import { z } from "zod";
import { GEM_PACK_BY_ID } from "@/lib/game/config";
import { buildUpiUri } from "@/lib/pay-link";

export const runtime = "nodejs";

const querySchema = z.object({ packId: z.string().min(1).max(80) });

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = querySchema.safeParse({ packId: url.searchParams.get("packId") });
  if (!parsed.success) {
    return NextResponse.json({ error: "Unknown gem pack." }, { status: 400 });
  }

  const pack = GEM_PACK_BY_ID[parsed.data.packId];
  if (!pack) {
    return NextResponse.json({ error: "Unknown gem pack." }, { status: 404 });
  }

  const uri = buildUpiUri({ amountPaise: pack.amountPaise, note: `Crystal Land - ${pack.name}` });

  try {
    const png = await QRCode.toBuffer(uri, {
      type: "png",
      errorCorrectionLevel: "M",
      margin: 3,
      width: 512,
      color: { dark: "#000000ff", light: "#ffffffff" },
    });
    return new NextResponse(new Uint8Array(png), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=86400, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("[upi-qr] render failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Could not draw the QR code." }, { status: 500 });
  }
}
