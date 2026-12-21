"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Gamepad2,
  Gem,
  LogOut,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
  ShoppingBag,
  Trophy,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { TELEGRAM_URL } from "@/lib/contact";
import { initials } from "@/lib/session-display";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function AccountMenu({
  name,
  email,
  gems,
  isOwner = false,
}: {
  name: string;
  email: string;
  gems: number;
  isOwner?: boolean;
}) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const { error } = await authClient.signOut();
      if (error) {
        toast.error("Could not sign out. Try again.");
        setSigningOut(false);
        return;
      }
      router.replace("/auth/sign-in");
      router.refresh();
    } catch {
      toast.error("Could not sign out. Try again.");
      setSigningOut(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          className="h-9 gap-2 rounded-full border-white/10 bg-white/[0.03] px-0 hover:bg-white/[0.07] sm:h-10 sm:pl-1 sm:pr-3"
          aria-label="Open account menu"
        >
          <span className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-fuchsia-300/25 to-violet-400/25 text-xs font-semibold text-fuchsia-100 sm:size-8">
            {initials(name)}
          </span>
          <span className="hidden max-w-28 truncate text-sm sm:block">
            {name.split(" ")[0] || "Pilot"}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="flex items-center gap-3 py-2">
          <span className="grid size-10 place-items-center rounded-full bg-gradient-to-br from-fuchsia-300/25 to-violet-400/25 text-sm font-semibold text-fuchsia-100">
            {initials(name)}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-foreground">{name}</span>
            <span className="block truncate text-xs font-normal text-muted-foreground">{email}</span>
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem asChild>
            <Link href="/play">
              <Gamepad2 /> Play
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/shop">
              <ShoppingBag /> Ship shop
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/gems">
              <Gem /> Gem store
              <span className="ml-auto text-xs text-muted-foreground">{gems.toLocaleString("en-IN")}</span>
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/leaderboard">
              <Trophy /> Leaderboard
            </Link>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem asChild>
            <Link href="/account">
              <UserRound /> Account
            </Link>
          </DropdownMenuItem>
          {isOwner && (
            <>
              <DropdownMenuItem asChild>
                <Link href="/owner">
                  <Users /> Accounts
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/owner/alerts">
                  <ShieldAlert /> Alerts
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/owner/upi">
                  <ShieldCheck /> UPI claims
                </Link>
              </DropdownMenuItem>
            </>
          )}
          <DropdownMenuItem asChild>
            <Link href="/account#security">
              <Settings /> Security
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer">
              <Send /> Contact us on Telegram
            </a>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault();
            void handleSignOut();
          }}
          disabled={signingOut}
          className="text-rose-200 focus:text-rose-100"
        >
          <LogOut /> {signingOut ? "Signing out…" : "Sign out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
