"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  ExternalLink,
  Gem,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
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
  type GemPack,
} from "@/lib/game/config";
import { formatDate, formatGems, formatINR } from "@/lib/format";
import { RAZORPAY_PAYMENT_LINK, RAZORPAY_QR_IMAGE, RAZORPAY_UPI_NAME, RAZORPAY_UPI_VPA } from "@/lib/pay-link";
import { UpiQrDialog } from "@/components/gems/upi-qr-dialog";
import { cn } from "@/lib/utils";

interface RazorpayResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open: () => void;
  on: (
    event: string,
    handler: (response: { error?: { description?: string } }) => void,
  ) => void;
}

type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayInstance;

const RAZORPAY_CHECKOUT_DISPLAY = {
  hide: [{ method: "paylater" }, { method: "emi" }, { method: "cardless_emi" }],
};

const RAZORPAY_METHODS = {
  upi: true,
  upi_intent: true,
  card: true,
  netbanking: true,
  wallet: true,
  emi: false,
  cardless_emi: false,
  paylater: false,
};

let scriptPromise: Promise<void> | null = null;

function loadRazorpay(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Checkout is unavailable here."));
  }
  if ((window as Window & { Razorpay?: RazorpayConstructor }).Razorpay) {
    return Promise.resolve();
  }
  if (!scriptPromise) {
    scriptPromise = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        scriptPromise = null;
        reject(new Error("Could not load checkout. Check your connection."));
      };
      document.body.appendChild(script);
    });
  }
  return scriptPromise;
}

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
  const router = useRouter();
  const [balances, setBalances] = useState(initialBalances);
  const [pendingPack, setPendingPack] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{
    packName: string;
    gems: number;
    color: GemColor;
  } | null>(null);

  useEffect(() => {
    // After router.refresh() the server sends authoritative balances; keep the
    // client in sync so a confirmed payment is visible without a hard reload.
    setBalances(initialBalances);
  }, [initialBalances.white, initialBalances.black, initialBalances.green]);

  const busy = pendingPack !== null || confirming;

  async function reportFailure(purchaseId: string, orderId: string, message: string) {
    setError(message);
    setSuccess(null);
    try {
      const status = (await fetch(
        `/api/payments/status?purchaseId=${encodeURIComponent(purchaseId)}`,
        { cache: "no-store" },
      ).then((r) => r.json())) as {
        status?: string;
        balance?: number | null;
        gems?: number | null;
        color?: GemColor | null;
      };

      if (status.status === "paid") {
        // The provider captured it despite the error callback — credit now.
        setError(null);
        toast.success("Payment confirmed — gems added to your account.");
        return;
      }

      if (status.status === "failed") {
        await fetch("/api/payments/fail", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ purchaseId, razorpay_order_id: orderId }),
        });
      }
    } catch {
      // Leave it pending; the gems page reconciles against the provider.
    } finally {
      router.refresh();
    }
  }

  function applyPaid(pack: GemPack, data: { balance?: number | null; gems?: number | null; color?: GemColor | null }) {
    const color = data.color ?? pack.color;
    const credited = data.gems ?? pack.gems;
    if (typeof data.balance === "number") {
      setBalances((current) => ({ ...current, [color]: data.balance as number }));
    }
    setSuccess({ packName: pack.name, gems: credited, color });
    toast.success(`${credited} ${color} gems added to your account.`);
  }

  async function waitForProviderConfirmation(purchaseId: string, pack: GemPack) {
    // The UPI app / bank is the authority. Poll until Razorpay reports the
    // payment as captured; only then are gems shown as added.
    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      try {
        const res = await fetch(`/api/payments/status?purchaseId=${encodeURIComponent(purchaseId)}`, {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          status?: "paid" | "pending" | "failed";
          balance?: number | null;
          gems?: number | null;
          color?: GemColor | null;
        };
        if (data.status === "paid") {
          applyPaid(pack, data);
          router.refresh();
          return;
        }
        if (data.status === "failed") {
          setError("Payment failed. No gems were added — you can try again.");
          router.refresh();
          return;
        }
      } catch {
        // keep polling until the deadline
      }
    }
    setError(
      "We are still waiting for your bank to confirm the payment. Gems appear automatically once it clears — no need to pay again.",
    );
    router.refresh();
  }

  async function confirmPayment(
    purchaseId: string,
    pack: GemPack,
    response: RazorpayResponse,
  ) {
    setConfirming(true);
    setPendingPack(null);
    try {
      const res = await fetch("/api/payments/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purchaseId,
          razorpay_payment_id: response.razorpay_payment_id,
          razorpay_order_id: response.razorpay_order_id,
          razorpay_signature: response.razorpay_signature,
        }),
      });
      const data = (await res.json()) as {
        balance?: number;
        gems?: number;
        color?: GemColor;
        pending?: boolean;
        error?: string;
      };

      if (res.ok && !data.pending) {
        applyPaid(pack, data);
        router.refresh();
        return;
      }

      if (data.pending || res.status === 202) {
        // Payment is authorised but not captured yet — wait for the provider.
        await waitForProviderConfirmation(purchaseId, pack);
        return;
      }

      setError(
        data.error ??
          "We could not confirm the payment yet. If you were charged, the gems will arrive automatically.",
      );
      router.refresh();
    } catch {
      setError(
        "Payment sent, but confirmation failed. If you were charged, refresh in a minute — gems arrive automatically.",
      );
    } finally {
      setConfirming(false);
    }
  }

  async function buyPack(pack: GemPack) {
    if (busy) return;
    setError(null);
    setSuccess(null);
    setPendingPack(pack.id);

    try {
      const res = await fetch("/api/payments/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: pack.id }),
      });
      const data = (await res.json()) as {
        purchaseId?: string;
        orderId?: string;
        amount?: number;
        currency?: string;
        keyId?: string;
        packName?: string;
        gems?: number;
        prefill?: { name: string; email: string };
        error?: string;
      };

      if (!res.ok || !data.purchaseId || !data.orderId || !data.keyId) {
        setError(data.error ?? "Could not start checkout. Try again in a moment.");
        setPendingPack(null);
        return;
      }

      await loadRazorpay();

      const RazorpayCtor = (window as Window & { Razorpay?: RazorpayConstructor }).Razorpay;
      if (!RazorpayCtor) {
        setError("Checkout did not load. Disable any script blocker and try again.");
        setPendingPack(null);
        return;
      }

      let settled = false;

      const razorpay = new RazorpayCtor({
        key: data.keyId,
        amount: data.amount,
        currency: data.currency,
        name: "Crystal Land",
        description: `${data.gems} ${pack.color} gems — ${data.packName}`,
        order_id: data.orderId,
        prefill: data.prefill,
        config: { display: RAZORPAY_CHECKOUT_DISPLAY },
        method: RAZORPAY_METHODS,
        webview_intent: true,
        theme: { color: "#ff46d2" },
        handler: (response: RazorpayResponse) => {
          settled = true;
          void confirmPayment(data.purchaseId as string, pack, response);
        },
        modal: {
          ondismiss: () => {
            setPendingPack(null);
            setConfirming(false);
            if (settled) return;
            // The sheet can close while the UPI app is still confirming.
            // Never assume failure — ask the provider what actually happened.
            const purchaseId = data.purchaseId as string;
            void (async () => {
              try {
                const status = await fetch(
                  `/api/payments/status?purchaseId=${encodeURIComponent(purchaseId)}`,
                  { cache: "no-store" },
                ).then((r) => r.json() as Promise<{ status?: string; attempts?: number | null }>);
                if (status.status === "paid") {
                  setError(null);
                  toast.success("Payment confirmed — gems added to your account.");
                  router.refresh();
                  return;
                }
                if (status.status === "failed" || status.attempts === 0) {
                  setError("Checkout closed — no payment was made and no gems were added.");
                  return;
                }
                if (status.status === "pending") {
                  setError(
                    "We are waiting for your bank to confirm this payment. If it went through, gems appear automatically.",
                  );
                }
              } catch {
                // Leave the row pending; the gems page reconciles on load.
              } finally {
                router.refresh();
              }
            })();
          },
        },
      });

      razorpay.on("payment.failed", (response) => {
        settled = true;
        const detail = response.error?.description?.trim();
        void reportFailure(
          data.purchaseId as string,
          data.orderId as string,
          detail
            ? `Payment failed — no gems were added. ${detail}`
            : "Payment failed — no gems were added. You can try again.",
        );
        setPendingPack(null);
        setConfirming(false);
      });

      razorpay.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open checkout. Try again.");
      setPendingPack(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-fuchsia-300/80">Gem store</p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">Fuel the next upgrade</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Buy gems with Razorpay using UPI, cards or netbanking. Every pack is a one-time purchase you can buy
            again.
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

      {success && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-xl border border-emerald-300/30 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-100"
        >
          <span className="grid size-8 place-items-center rounded-full bg-emerald-400/20">
            <Check className="size-4" />
          </span>
          <span>
            +{formatGems(success.gems)} {success.color} gems added from {success.packName}. New{" "}
            {success.color} balance:{" "}
            <strong className="tabular-nums">{formatGems(balances[success.color])}</strong>.
          </span>
          <Link href="/shop" className="ml-auto text-xs font-medium text-emerald-200 underline-offset-4 hover:underline">
            Spend them
          </Link>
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
                {packs.map((pack) => {
                  const isPending = pendingPack === pack.id;
                  return (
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
                        <div className="flex items-center gap-2">
                          <UpiQrDialog packId={pack.id} packName={pack.name} amountPaise={pack.amountPaise} />
                          <Button
                            type="button"
                            size="sm"
                            disabled={busy}
                            onClick={() => void buyPack(pack)}
                            className={cn("h-9 rounded-lg", GEM_BUTTON[pack.color])}
                          >
                            {isPending ? (
                              <>
                                <Loader2 className="animate-spin" />
                                {confirming ? "Confirming…" : "Opening…"}
                              </>
                            ) : (
                              <>
                                <Gem className="size-3.5" /> Buy
                              </>
                            )}
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {confirming && (
        <p className="flex items-center justify-center gap-2 text-sm text-fuchsia-200" role="status">
          <Loader2 className="animate-spin" /> Waiting for your bank to confirm the payment…
        </p>
      )}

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
              <ShieldCheck className="size-4 text-fuchsia-300" /> Secure checkout
            </h2>
            <ul className="mt-4 space-y-3 text-sm text-muted-foreground">
              <li className="flex gap-2.5">
                <Lock className="mt-0.5 size-4 shrink-0 text-fuchsia-300/80" />
                Payments are handled by Razorpay. Pay by UPI, card or netbanking — details never touch Crystal Land.
              </li>
              <li className="flex gap-2.5">
                <Check className="mt-0.5 size-4 shrink-0 text-emerald-300/80" />
                Gems are added only after the payment is captured and verified.
              </li>
              <li className="flex gap-2.5">
                <RefreshCw className="mt-0.5 size-4 shrink-0 text-violet-300/80" />
                If checkout closes after paying, the webhook still delivers your gems.
              </li>
            </ul>
            <div className="mt-4 border-t border-white/10 pt-4">
              <p className="text-sm font-medium">Prefer UPI?</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Tap “UPI QR” on any pack to scan, pay the exact amount, then enter the 12-digit UTR from your UPI app.
                Gems are added once the transfer is verified.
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
              <Button
                asChild
                variant="outline"
                className="mt-3 w-full rounded-lg border-white/15 bg-white/[0.03]"
              >
                <a href={RAZORPAY_PAYMENT_LINK} target="_blank" rel="noopener noreferrer">
                  <ExternalLink /> Pay on Razorpay
                </a>
              </Button>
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
