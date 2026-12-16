import Link from "next/link";
import { BrandLink, GemGlyph } from "@/components/brand";
import { AccountMenu } from "@/components/account-menu";
import { DesktopNav, MobileNav } from "@/components/nav-links";

export function AppHeader({
  name,
  email,
  gems,
}: {
  name: string;
  email: string;
  gems: number;
}) {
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
              aria-label={`${gems.toLocaleString("en-IN")} gems. Open gem store.`}
              className="flex h-10 items-center gap-2 rounded-full border border-emerald-300/25 bg-emerald-400/10 px-3 text-sm font-semibold text-emerald-200 transition-colors hover:bg-emerald-400/15"
            >
              <GemGlyph className="size-4" />
              <span className="tabular-nums">{gems.toLocaleString("en-IN")}</span>
            </Link>
            <AccountMenu name={name} email={email} gems={gems} />
          </div>
        </div>
      </header>
      <MobileNav />
    </>
  );
}
