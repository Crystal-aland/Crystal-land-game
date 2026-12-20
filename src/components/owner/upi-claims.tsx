"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, ShieldCheck, TriangleAlert, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { RefreshButton } from "@/components/refresh-button";
import { GemGlyph } from "@/components/brand";
import { GEM_ICON_BOX, GEM_TEXT } from "@/components/gem-color";
import { formatDate, formatGems, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface OwnerClaimRow {
  id: string;
  utr: string;
  email: string;
  productName: string;
  gems: number;
  gemColor: "white" | "black" | "green";
  amount: number;
  status: string;
  createdAt: string;
  paidAt: string | null;
}

export function OwnerUpiClaims({ initialClaims }: { initialClaims: OwnerClaimRow[] }) {
  const router = useRouter();
  const [claims, setClaims] = useState(initialClaims);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function act(claim: OwnerClaimRow, action: "settle" | "reject") {
    if (busy) return;
    const verb = action === "settle" ? "credit" : "reject";
    const confirmed = window.confirm(
      action === "settle"
        ? `Credit ${formatGems(claim.gems)} ${claim.gemColor} gems to ${claim.email} for UTR ${claim.utr}?\n\nOnly do this after the ${formatINR(claim.amount)} transfer shows in your bank or Razorpay dashboard.`
        : `Reject the claim for UTR ${claim.utr}? No gems will be credited.`,
    );
    if (!confirmed) return;

    setBusy(claim.utr);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/owner/upi-claims", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ utr: claim.utr, action }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        settled?: boolean;
        alreadyPaid?: boolean;
        gems?: number;
        balance?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? `Could not ${verb} this claim. Try again.`);
        return;
      }
      if (action === "settle") {
        const message = data.alreadyPaid
          ? `UTR ${claim.utr} was already settled.`
          : `Credited ${formatGems(data.gems ?? claim.gems)} ${claim.gemColor} gems to ${claim.email}.`;
        setNotice(message);
        toast.success(message);
        setClaims((rows) =>
          rows.map((row) =>
            row.id === claim.id
              ? { ...row, status: "paid", paidAt: new Date().toISOString() }
              : row,
          ),
        );
      } else {
        setNotice(`Rejected UTR ${claim.utr}. No gems were credited.`);
        toast.success("Claim rejected.");
        setClaims((rows) =>
          rows.map((row) => (row.id === claim.id ? { ...row, status: "failed" } : row)),
        );
      }
      router.refresh();
    } catch {
      setError(`Could not ${verb} this claim. Check your connection and try again.`);
    } finally {
      setBusy(null);
    }
  }

  const pending = claims.filter((claim) => claim.status === "created");
  const settled = claims.filter((claim) => claim.status !== "created");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-fuchsia-300/80">Owner</p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">UPI claims</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Confirm the transfer in your bank or Razorpay dashboard, then credit the gems here.
          </p>
        </div>
        <RefreshButton label="Refresh claims" />
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-emerald-300/30 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-100"
        >
          <Check className="mt-0.5 size-4 shrink-0" />
          <p className="flex-1">{notice}</p>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          <p className="flex-1">{error}</p>
          <button
            type="button"
            onClick={() => setError(null)}
            className="-mr-1 rounded-md px-2 py-0.5 text-xs text-rose-200/80 hover:bg-rose-400/10"
          >
            Dismiss
          </button>
        </div>
      )}

      <section className="panel rounded-2xl p-4 sm:p-6">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-4 text-fuchsia-300" />
          <h2 className="font-display text-base font-semibold tracking-wide">Awaiting verification</h2>
          <span className="ml-auto rounded-full border border-amber-300/30 bg-amber-300/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-200">
            {pending.length} pending
          </span>
        </div>

        {pending.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-white/12 px-4 py-8 text-center">
            <GemGlyph className="mx-auto size-6 text-muted-foreground" />
            <p className="mt-3 text-sm font-medium">No claims waiting</p>
            <p className="mx-auto mt-1 max-w-xs text-xs text-muted-foreground">
              New UPI claims appear here as soon as a customer submits a UTR.
            </p>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-white/[0.06]">
            {pending.map((claim) => (
              <li key={claim.id} className="flex flex-wrap items-center gap-3 py-4">
                <span
                  className={cn(
                    "grid size-9 shrink-0 place-items-center rounded-lg border",
                    GEM_ICON_BOX[claim.gemColor],
                  )}
                >
                  <GemGlyph className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{claim.productName}</p>
                  <p className="truncate text-xs text-muted-foreground">{claim.email}</p>
                  <p className="mt-0.5 font-mono text-xs text-fuchsia-200">UTR {claim.utr}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {formatDate(claim.createdAt)} · {formatINR(claim.amount)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy !== null}
                    onClick={() => void act(claim, "settle")}
                    className="h-9 rounded-lg bg-emerald-400 font-semibold text-[#03140f] hover:bg-emerald-300"
                  >
                    {busy === claim.utr ? (
                      <>
                        <Loader2 className="animate-spin" /> Verifying…
                      </>
                    ) : (
                      <>
                        <Check /> Verify &amp; credit
                      </>
                    )}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy !== null}
                    onClick={() => void act(claim, "reject")}
                    className="h-9 rounded-lg border-white/15 bg-white/[0.03] text-rose-200 hover:bg-rose-500/10"
                    aria-label={`Reject claim for UTR ${claim.utr}`}
                  >
                    <X />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel rounded-2xl p-4 sm:p-6">
        <h2 className="font-display text-base font-semibold tracking-wide">Recent claims</h2>
        {settled.length === 0 ? (
          <p className="mt-3 text-xs text-muted-foreground">Settled and rejected claims will show here.</p>
        ) : (
          <ul className="mt-3 divide-y divide-white/[0.06]">
            {settled.map((claim) => {
              const paid = claim.status === "paid";
              return (
                <li key={claim.id} className="flex flex-wrap items-center gap-3 py-3">
                  <span
                    className={cn(
                      "grid size-9 shrink-0 place-items-center rounded-lg border",
                      GEM_ICON_BOX[claim.gemColor],
                    )}
                  >
                    <GemGlyph className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{claim.productName}</p>
                    <p className="truncate text-xs text-muted-foreground">{claim.email}</p>
                    <p className="mt-0.5 font-mono text-xs text-muted-foreground">UTR {claim.utr}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold tabular-nums">{formatINR(claim.amount)}</p>
                    <p className={cn("text-xs", paid ? GEM_TEXT[claim.gemColor] : "text-muted-foreground")}>
                      {paid ? `+${formatGems(claim.gems)} ${claim.gemColor}` : "Not credited"}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                      paid
                        ? "border-emerald-300/30 bg-emerald-400/10 text-emerald-200"
                        : "border-white/15 bg-white/[0.04] text-muted-foreground",
                    )}
                  >
                    {paid ? "Paid" : "Rejected"}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
