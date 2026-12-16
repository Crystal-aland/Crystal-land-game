import type { Metadata } from "next";
import { getSession } from "@/lib/session";
import { ensureProfile, getPurchaseHistory } from "@/lib/game/economy";
import { GemStore, type PurchaseHistoryItem } from "@/components/gems/gem-store";

export const metadata: Metadata = {
  title: "Gem store — Neon Rift",
};

export default async function GemsPage() {
  const session = await getSession();
  if (!session) return null;
  const [profile, purchases] = await Promise.all([
    ensureProfile(session.user.id),
    getPurchaseHistory(session.user.id),
  ]);

  const history: PurchaseHistoryItem[] = purchases.map((purchase) => ({
    id: purchase.id,
    productName: purchase.productName,
    gems: purchase.gems,
    amount: purchase.amount,
    currency: purchase.currency,
    status: purchase.status,
    method: purchase.method,
    paidAt: purchase.paidAt,
    createdAt: purchase.createdAt,
  }));

  return <GemStore initialBalance={profile.gems} history={history} />;
}
