import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { isOwnerEmail } from "@/lib/owner";
import { listOwnerAccounts } from "@/lib/owner-accounts";
import { OwnerAccounts, type OwnerAccountItem } from "@/components/owner/accounts";

export const metadata: Metadata = {
  title: "Accounts — Crystal Land",
};

export default async function OwnerAccountsPage() {
  const session = await getSession();
  if (!session || !isOwnerEmail(session.user.email)) notFound();

  const accounts = await listOwnerAccounts(200);
  const rows: OwnerAccountItem[] = accounts.map((account) => ({
    id: account.id,
    name: account.name,
    email: account.email,
    emailVerified: account.emailVerified,
    createdAt: account.createdAt.toISOString(),
    lastSeenAt: account.lastSeenAt ? account.lastSeenAt.toISOString() : null,
    whiteGems: account.whiteGems,
    blackGems: account.blackGems,
    greenGems: account.greenGems,
    hasPassword: account.hasPassword,
    passwordUpdatedAt: account.passwordUpdatedAt ? account.passwordUpdatedAt.toISOString() : null,
  }));

  return <OwnerAccounts accounts={rows} />;
}
