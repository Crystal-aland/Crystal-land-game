import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { isOwnerEmail } from "@/lib/owner";
import { listUpiClaims } from "@/lib/upi-settle";
import { OwnerUpiClaims, type OwnerClaimRow } from "@/components/owner/upi-claims";

export const metadata: Metadata = {
  title: "UPI claims — Crystal Land",
};

export default async function OwnerUpiPage() {
  const session = await getSession();
  if (!session || !isOwnerEmail(session.user.email)) notFound();

  const claims = await listUpiClaims(50);
  const rows: OwnerClaimRow[] = claims.map((claim) => ({
    id: claim.id,
    utr: claim.utr,
    email: claim.email,
    productName: claim.productName,
    gems: claim.gems,
    gemColor: claim.gemColor,
    amount: claim.amount,
    status: claim.status,
    createdAt: claim.createdAt.toISOString(),
    paidAt: claim.paidAt ? claim.paidAt.toISOString() : null,
  }));

  return <OwnerUpiClaims initialClaims={rows} />;
}
