"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { GemGlyph } from "@/components/brand";
import { RefreshButton } from "@/components/refresh-button";
import {
  BalanceList,
  GEM_BUTTON,
  GEM_CARD,
  GEM_ICON_BOX,
  GEM_TEXT,
  GemAmount,
} from "@/components/gem-color";
import {
  GEM_COLORS,
  GEM_PACKS,
  type GemBalances,
  type GemColor,
} from "@/lib/game/config";
import { formatDate, formatGems, formatINR } from "@/lib/format";
import { RAZORPAY_QR_IMAGE, RAZORPAY_UPI_NAME, RAZORPAY_UPI_VPA } from "@/lib/pay-link";
import { UpiQrDialog } from "@/components/gems/upi-qr-dialog";
import { cn } from "@/lib/utils";

export interface PurchaseHistoryItem {
  id: string;
  productName: string;
  gems: number;
  gemColor: string;
  amount: number;
  currency: string;
  status: string;
  method: string | null;
  provider: string;
  paidAt: string | Date | null;
  createdAt: string | Date;
}

function toGemColor(value: string): GemColor {
  return value === "black" || value === "green" ? value : "white";
}

export function GemStore({
  initialBalances,
  history,
}: {
  initialBalances: GemBalances;
  history: PurchaseHistoryItem[];
}) {
  const [balances, setBalances] = useState(initialBalances);

  useEffect(() => {
    // After router.refresh() the server sends authoritative balances; keep the
    // client in sync so a verified payment is visible without a hard reload.
    setBalances(initialBalances);
  }, [initialBalances.white, initialBalances.black, initialBalances.green]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-fuchsia-300/80">Gem store</p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">Fuel the next upgrade</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Buy gems with UPI. Scan the QR, pay the exact amount, then enter the 12-digit UTR — every pack is a
            one-time purchase you can buy again.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <BalanceList balances={balances} />
          <Button asChild variant="outline" className="rounded-lg border-white/15 bg-white/[0.03]">
            <Link href="/shop">
              <Sparkles /> Spend gems
            </Link>
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs text-muted-foreground">
        <GemGlyph className="size-3.5 text-fuchsia-300" />
        Each colour funds different upgrades and ships. Every gem is worth ₹1.
      </div>

      <div className="space-y-8">
        {GEM_COLORS.map((color) => {
          const packs = GEM_PACKS.filter((pack) => pack.color === color.id);
          return (
            <section key={color.id} aria-labelledby={`gem-color-${color.id}`}>
              <div className="mb-3 flex items-center gap-3">
                <span
                  className={cn(
                    "grid size-9 place-items-center rounded-xl border",
                    GEM_CARD[color.id],
                    GEM_TEXT[color.id],
                    GEM_ICON_BOX[color.id],
                  )}
                >
                  <GemGlyph className="size-4" />
                </span>
                <div>
                  <h2
                    id={`gem-color-${color.id}`}
                    className="font-display text-sm font-semibold tracking-wide"
                  >
                    {color.name}
                  </h2>
                  <p className="text-xs text-muted-foreground">{color.blurb}</p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {packs.map((pack) => (
                  <div
                    key={pack.id}
                    className={cn(
                      "panel panel-hover relative flex flex-col overflow-hidden rounded-2xl p-4 sm:p-5",
                      GEM_CARD[pack.color],
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={cn(
                          "grid size-12 place-items-center rounded-2xl border",
                          GEM_ICON_BOX[pack.color],
                        )}
                      >
                        <GemGlyph className="size-6" />
                      </span>
                      <div>
                        <h3 className="font-display text-sm font-semibold tracking-wide">{pack.name}</h3>
                        <p className="text-xs text-muted-foreground">{pack.tagline}</p>
                      </div>
                    </div>

                    <div className="mt-5 flex items-end gap-2">
                      <span
                        className={cn(
                          "font-display text-3xl font-bold tabular-nums",
                          GEM_TEXT[pack.color],
                        )}
                      >
                        {formatGems(pack.gems)}
                      </span>
                      <span className="mb-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                        gems
                      </span>
                      <span className="mb-1 ml-auto rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                        ₹1 per gem
                      </span>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/10 pt-4">
                      <div>
                        <p className="font-display text-lg font-semibold tabular-nums">
                          {formatINR(pack.amountPaise)}
                        </p>
                        <p className="text-[11px] text-muted-foreground">one-time purchase</p>
                      </div>
                      <UpiQrDialog
                        packId={pack.id}
                        packName={pack.name}
                        amountPaise={pack.amountPaise}
                        triggerLabel="Buy with UPI"
                        triggerClassName={cn("h-9", GEM_BUTTON[pack.color])}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <section id="history" className="panel rounded-2xl p-4 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold tracking-wide">Purchase history</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">Payments confirmed for this account.</p>
            </div>
            <RefreshButton label="Refresh" />
          </div>

          {history.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-white/12 px-4 py-8 text-center sm:px-6 sm:py-10">
              <GemGlyph className="mx-auto size-6 text-muted-foreground" />
              <p className="mt-3 text-sm font-medium">No purchases yet</p>
              <p className="mx-auto mt-1 max-w-xs text-xs text-muted-foreground">
                You can earn every upgrade by playing. Buy a pack when you want to skip ahead.
              </p>
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-white/[0.06]">
              {history.map((item) => {
                const paid = item.status === "paid";
                const pending = item.status === "created";
                const verifying = item.provider === "upi_direct" && !paid;
                const color = toGemColor(item.gemColor);
                return (
                  <li key={item.id} className="flex flex-wrap items-center gap-3 py-3">
                    <span
                      className={cn(
                        "grid size-9 shrink-0 place-items-center rounded-lg border",
                        GEM_ICON_BOX[color],
                      )}
                    >
                      <GemGlyph className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{item.productName}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatDate(item.paidAt ?? item.createdAt)}
                        {item.method ? ` · ${item.method}` : ""}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold tabular-nums">{formatINR(item.amount)}</p>
                      {paid ? (
                        <GemAmount
                          color={color}
                          amount={`+${formatGems(item.gems)}`}
                          className="justify-end text-xs"
                        />
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          {verifying ? "Verifying UTR" : pending ? "Awaiting payment" : "Not charged"}
                        </p>
                      )}
                    </div>
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                        paid
                          ? "border-emerald-300/30 bg-emerald-400/10 text-emerald-200"
                          : pending
                            ? "border-amber-300/30 bg-amber-300/10 text-amber-200"
                            : "border-white/15 bg-white/[0.04] text-muted-foreground",
                      )}
                    >
                      {paid ? "Paid" : verifying ? "Verifying" : pending ? "Pending" : "Cancelled"}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside className="space-y-4">
          <div className="panel rounded-2xl p-4 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-base font-semibold tracking-wide">
              <ShieldCheck className="size-4 text-fuchsia-300" /> Pay by UPI
            </h2>
            <ul className="mt-4 space-y-3 text-sm text-muted-foreground">
              <li className="flex gap-2.5">
                <Check className="mt-0.5 size-4 shrink-0 text-emerald-300/80" />
                Tap “Buy with UPI” on any pack — the QR and amount are filled in for you.
              </li>
              <li className="flex gap-2.5">
                <Check className="mt-0.5 size-4 shrink-0 text-emerald-300/80" />
                After paying, enter the 12-digit UTR from your UPI app to claim the gems.
              </li>
              <li className="flex gap-2.5">
                <RefreshCw className="mt-0.5 size-4 shrink-0 text-violet-300/80" />
                Gems are added once the transfer is verified — usually within minutes.
              </li>
            </ul>
            <div className="mt-4 border-t border-white/10 pt-4">
              <p className="text-sm font-medium">Payee</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Scan the QR, or open the pay page to pay the exact amount.
              </p>
              <div className="mt-3 flex justify-center rounded-xl border border-white/10 bg-white p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={RAZORPAY_QR_IMAGE}
                  alt={`UPI QR code to pay ${RAZORPAY_UPI_NAME}`}
                  width={180}
                  height={180}
                  className="size-[180px] rounded-lg"
                />
              </div>
              <p className="mt-2 text-center font-mono text-xs text-muted-foreground">{RAZORPAY_UPI_VPA}</p>
              <p className="mt-3 text-center text-[11px] text-muted-foreground">
                Only UPI transfers to this payee are accepted. Pay the exact pack amount.
              </p>
            </div>
          </div>
          <div className="panel rounded-2xl p-4 sm:p-6">
            <h2 className="font-display text-base font-semibold tracking-wide">What gems buy</h2>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li>Permanent hull, shield and firepower upgrades</li>
              <li>Four cosmetic ships with distinct trails</li>
              <li>In-run revives when a run is going well</li>
            </ul>
            <Button asChild variant="outline" className="mt-4 w-full rounded-lg border-white/15 bg-white/[0.03]">
              <Link href="/shop">Open ship shop</Link>
            </Button>
          </div>
        </aside>
      </div>
    </div>
  );
}
