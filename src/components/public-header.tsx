import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BrandLink } from "@/components/brand";
import { Button } from "@/components/ui/button";

export function PublicHeader({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#05060f]/70 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-2 px-4 sm:gap-0 sm:px-6">
        <BrandLink markOnlyOnMobile />
        <nav aria-label="Sections" className="ml-8 hidden items-center gap-6 text-sm text-muted-foreground md:flex">
          <a href="#loop" className="transition-colors hover:text-foreground">The loop</a>
          <a href="#upgrades" className="transition-colors hover:text-foreground">Upgrades</a>
          <a href="#packs" className="transition-colors hover:text-foreground">Gem packs</a>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {signedIn ? (
            <Button asChild className="rounded-full">
              <Link href="/play?start=1">
                Play now <ArrowRight />
              </Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" className="rounded-full">
                <Link href="/auth/sign-in">Sign in</Link>
              </Button>
              <Button asChild className="rounded-full">
                <Link href="/auth/sign-up?redirectTo=%2Fplay%3Fstart%3D1">
                  Play free <ArrowRight />
                </Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
