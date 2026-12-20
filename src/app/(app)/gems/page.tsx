import type { Metadata } from "next";
import { getSession } from "@/lib/session";
import { ensureProfile, getPurchaseHistory } from "@/lib/game/economy";
import { reconcilePendingPurchases } from "@/lib/payments";
import { GemStore, type PurchaseHistoryItem } from "@/components/gems/gem-store";

export const metadata: Metadata = {
  title: "Gem store — Crystal Land",
};

export default async function GemsPage() {
  const session = await getSession();
  if (!session) return null;

  await reconcilePendingPurchases(session.user.id).catch(() => undefined);

  const [profile, purchases] = await Promise.all([
    ensureProfile(session.user.id),
    getPurchaseHistory(session.user.id),
  ]);

  const history: PurchaseHistoryItem[] = purchases.map((purchase) => ({
    id: purchase.id,
    productName: purchase.productName,
    gems: purchase.gems,
    gemColor: purchase.gemColor,
    amount: purchase.amount,
    currency: purchase.currency,
    status: purchase.status,
    method: purchase.method,
    provider: purchase.provider,
    paidAt: purchase.paidAt,
    createdAt: purchase.createdAt,
  }));

  return (
    <GemStore
      initialBalances={{
        white: profile.whiteGems,
        black: profile.blackGems,
        green: profile.greenGems,
      }}
      history={history}
    />
  );
}
