"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Gem, KeyRound, Search, ShieldAlert, ShieldCheck, Users } from "lucide-react";
import { Input } from "@/components/ui/input";
import { RefreshButton } from "@/components/refresh-button";
import { GemGlyph } from "@/components/brand";
import { GEM_TEXT } from "@/components/gem-color";
import { formatDate, formatGems, formatRelative } from "@/lib/format";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

function toastNewSignup(name: string) {
  toast.success(`${name} just signed up.`);
}

export interface OwnerAccountItem {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  createdAt: string;
  lastSeenAt: string | null;
  whiteGems: number;
  blackGems: number;
  greenGems: number;
  hasPassword: boolean;
  passwordUpdatedAt: string | null;
}

export function OwnerAccounts({
  accounts,
  unreadAlerts = 0,
}: {
  accounts: OwnerAccountItem[];
  unreadAlerts?: number;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [live, setLive] = useState(true);
  const [seenIds, setSeenIds] = useState<string[]>(() => accounts.map((a) => a.id));

  // New accounts land in the DB as soon as someone signs up; poll the server
  // component so the list stays current without a manual reload.
  useEffect(() => {
    if (!live) return;
    const id = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      router.refresh();
    }, 15000);
    return () => window.clearInterval(id);
  }, [live, router]);

  useEffect(() => {
    setSeenIds((previous) => {
      const known = new Set(previous);
      const fresh = accounts.filter((account) => !known.has(account.id));
      // Ignore the first render and bulk restores; announce at most 3 new pilots.
      if (previous.length > 0 && fresh.length > 0 && fresh.length <= 3) {
        for (const account of fresh) toastNewSignup(account.name);
      }
      return accounts.map((account) => account.id);
    });
  }, [accounts]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return accounts;
    return accounts.filter(
      (account) =>
        account.name.toLowerCase().includes(term) || account.email.toLowerCase().includes(term),
    );
  }, [accounts, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-fuchsia-300/80">Owner</p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">Accounts</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Every pilot who has signed up, newest first.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-muted-foreground">
            <span
              className={cn(
                "size-1.5 rounded-full",
                live ? "animate-pulse bg-emerald-400" : "bg-muted-foreground",
              )}
            />
            <button type="button" onClick={() => setLive((value) => !value)} className="hover:text-foreground">
              {live ? "Live" : "Paused"}
            </button>
          </div>
          <RefreshButton label="Refresh" />
          <Link
            href="/owner/alerts"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.03] px-3 text-sm font-medium transition-colors hover:bg-white/[0.07]"
          >
            <ShieldAlert className="size-4" /> Alerts
            {unreadAlerts > 0 && (
              <span className="rounded-full bg-rose-500/20 px-1.5 text-[10px] font-semibold text-rose-200">
                {unreadAlerts}
              </span>
            )}
          </Link>
          <Link
            href="/owner/upi"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.03] px-3 text-sm font-medium transition-colors hover:bg-white/[0.07]"
          >
            <ShieldCheck className="size-4" /> UPI claims
          </Link>
        </div>
      </div>

      <div className="panel rounded-2xl p-4 sm:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Users className="size-4 text-fuchsia-300" />
            <h2 className="font-display text-base font-semibold tracking-wide">Registered pilots</h2>
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              {accounts.length} total
            </span>
          </div>
          <div className="relative ml-auto w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name or email"
              aria-label="Search accounts by name or email"
              className="h-9 rounded-lg pl-9"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-white/12 px-4 py-8 text-center">
            <Users className="mx-auto size-6 text-muted-foreground" />
            <p className="mt-3 text-sm font-medium">
              {accounts.length === 0 ? "No accounts yet" : "No match"}
            </p>
            <p className="mx-auto mt-1 max-w-xs text-xs text-muted-foreground">
              {accounts.length === 0
                ? "Pilots appear here as soon as they create an account."
                : "Try a different name or email."}
            </p>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-white/10 hover:bg-transparent">
                  <TableHead className="text-muted-foreground">Username</TableHead>
                  <TableHead className="text-muted-foreground">Email</TableHead>
                  <TableHead className="text-right text-muted-foreground">Gems</TableHead>
                  <TableHead className="text-muted-foreground">Sign-in</TableHead>
                  <TableHead className="text-muted-foreground">Joined</TableHead>
                  <TableHead className="text-muted-foreground">Last seen</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((account) => (
                  <TableRow key={account.id} className="border-white/[0.06]">
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-fuchsia-300/25 to-violet-400/25 text-[11px] font-semibold text-fuchsia-100">
                          {account.name.slice(0, 2).toUpperCase()}
                        </span>
                        <span className="max-w-[10rem] truncate font-medium">{account.name}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="max-w-[14rem] truncate">{account.email}</span>
                        <span className="text-[11px] text-muted-foreground">
                          {account.emailVerified ? "Verified" : "Not verified"}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <span className="inline-flex items-center justify-end gap-2 tabular-nums">
                        {(["white", "black", "green"] as const).map((color) => (
                          <span
                            key={color}
                            className={cn("inline-flex items-center gap-1 text-xs", GEM_TEXT[color])}
                          >
                            <GemGlyph className="size-3" />
                            {formatGems(account[`${color}Gems`])}
                          </span>
                        ))}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-0.5 text-xs">
                        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                          <KeyRound className="size-3.5" />
                          {account.hasPassword ? "Email & password" : "No password set"}
                        </span>
                        {account.hasPassword && (
                          <span className="pl-5 text-[11px] text-muted-foreground/80">
                            changed {account.passwordUpdatedAt ? formatRelative(account.passwordUpdatedAt) : "unknown"}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {formatDate(account.createdAt)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {account.lastSeenAt ? formatRelative(account.lastSeenAt) : "Never"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        <p className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground">
          <Gem className="mt-0.5 size-3.5 shrink-0" />
          Passwords are stored by Better Auth as one-way scrypt hashes — even an owner cannot read them.
          The table shows how each pilot signs in and when the password last changed. Forgotten ones are
          reset from the sign-in screen.
        </p>
      </div>
    </div>
  );
}
