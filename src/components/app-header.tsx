import Link from "next/link";
import { BrandLink } from "@/components/brand";
import { AccountMenu } from "@/components/account-menu";
import { DesktopNav, MobileNav } from "@/components/nav-links";
import { BalanceChip, GEM_COLORS } from "@/components/gem-color";
import { formatGems } from "@/lib/format";
import type { GemBalances } from "@/lib/game/config";
import { isOwnerEmail } from "@/lib/owner";

export function AppHeader({
  name,
  email,
  balances,
}: {
  name: string;
  email: string;
  balances: GemBalances;
}) {
  const total = GEM_COLORS.reduce((sum, color) => sum + balances[color], 0);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#060a16]/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-2 px-3 sm:gap-4 sm:px-6">
          <BrandLink href="/hangar" markOnlyOnMobile />
          <div className="ml-4 hidden md:block">
            <DesktopNav />
          </div>
          <div className="ml-auto flex min-w-0 items-center gap-1.5 sm:gap-2">
            <Link
              href="/gems"
              aria-label={`${total.toLocaleString("en-IN")} gems total. Open gem store.`}
              className="flex h-9 items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] px-1.5 transition-colors hover:bg-white/[0.06] sm:gap-1.5 sm:px-2.5"
            >
              {GEM_COLORS.map((color) => (
                <BalanceChip key={color} color={color} value={balances[color]} compact />
              ))}
            </Link>
            <AccountMenu name={name} email={email} gems={total} isOwner={isOwnerEmail(email)} />
          </div>
        </div>
      </header>
      <MobileNav />
    </>
  );
}
