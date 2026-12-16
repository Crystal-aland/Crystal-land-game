import Link from "next/link";
import { BrandLink } from "@/components/brand";
import { AccountMenu } from "@/components/account-menu";
import { DesktopNav, MobileNav } from "@/components/nav-links";
import { BalanceChip, GEM_COLORS } from "@/components/gem-color";
import { formatGems } from "@/lib/format";
import type { GemBalances } from "@/lib/game/config";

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
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#060a16]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-4 px-4 sm:px-6">
          <BrandLink href="/hangar" />
          <div className="ml-4 hidden md:block">
            <DesktopNav />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Link
              href="/gems"
              aria-label={`${total.toLocaleString("en-IN")} gems total. Open gem store.`}
              className="flex h-10 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 transition-colors hover:bg-white/[0.06]"
            >
              {GEM_COLORS.map((color) => (
                <BalanceChip key={color} color={color} value={balances[color]} compact />
              ))}
            </Link>
            <AccountMenu name={name} email={email} gems={total} />
          </div>
        </div>
      </header>
      <MobileNav />
    </>
  );
}
