"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Copy, Loader2, QrCode, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { buildUpiUri, RAZORPAY_UPI_NAME, RAZORPAY_UPI_VPA } from "@/lib/pay-link";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

export function UpiQrDialog({
  packId,
  packName,
  amountPaise,
  triggerLabel = "Pay by UPI",
  triggerClassName,
}: {
  packId: string;
  packName: string;
  amountPaise: number;
  triggerLabel?: string;
  triggerClassName?: string;
}) {
  const router = useRouter();
  const [utr, setUtr] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const upiUri = buildUpiUri({ amountPaise, note: `Crystal Land - ${packName}` });
  const qrSrc = `/api/payments/upi-qr?packId=${encodeURIComponent(packId)}`;

  async function copyVpa() {
    try {
      await navigator.clipboard.writeText(RAZORPAY_UPI_VPA);
      toast.success("UPI ID copied.");
    } catch {
      toast.error(`UPI ID: ${RAZORPAY_UPI_VPA}`);
    }
  }

  async function submitClaim() {
    const clean = utr.replace(/\s+/g, "");
    if (!/^[0-9]{12}$/.test(clean)) {
      setError("Enter the 12-digit UTR / reference number from your UPI app.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/payments/upi-claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: packId, utr: clean }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setError(data.error ?? "Could not submit the payment. Try again.");
        return;
      }
      setSubmitted(data.message ?? "Payment noted. We will verify it shortly.");
      toast.success("Payment submitted for verification.");
      router.refresh();
    } catch {
      setError("Could not submit the payment. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          type="button"
          size="sm"
          className={cn(
            "h-9 gap-1.5 rounded-lg px-3 font-semibold shadow-sm",
            triggerClassName,
          )}
        >
          <QrCode className="size-4" /> {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Pay {formatINR(amountPaise)} by UPI</DialogTitle>
          <DialogDescription>
            Scan the QR or open your UPI app — the amount is filled in. Then enter the UTR to claim your gems.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center gap-3">
          <div className="grid aspect-square w-full max-w-[240px] place-items-center overflow-hidden rounded-xl border border-white/10 bg-white p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrSrc}
              alt={`UPI QR code to pay ${formatINR(amountPaise)}`}
              width={512}
              height={512}
              className="size-full"
            />
          </div>

          <div className="w-full rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-center">
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Payee</p>
            <p className="text-sm font-medium">{RAZORPAY_UPI_NAME}</p>
            <button
              type="button"
              onClick={() => void copyVpa()}
              className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-xs text-fuchsia-200 hover:underline"
            >
              {RAZORPAY_UPI_VPA} <Copy className="size-3" />
            </button>
          </div>

          <Button asChild className="w-full rounded-lg">
            <a href={upiUri}>
              <Smartphone /> Open in UPI app
            </a>
          </Button>

          {submitted ? (
            <div className="w-full rounded-lg border border-emerald-300/30 bg-emerald-400/10 px-3 py-3 text-center">
              <CheckCircle2 className="mx-auto size-5 text-emerald-300" />
              <p className="mt-1 text-xs text-emerald-100">{submitted}</p>
              <p className="mt-1 text-[11px] text-emerald-100/70">
                It shows as pending in your purchase history until verified.
              </p>
            </div>
          ) : (
            <div className="w-full space-y-2 rounded-lg border border-white/10 bg-white/[0.03] p-3">
              <Label htmlFor={`utr-${packId}`} className="text-xs">
                Paid? Enter the 12-digit UTR from your UPI app
              </Label>
              <Input
                id={`utr-${packId}`}
                inputMode="numeric"
                autoComplete="off"
                maxLength={14}
                placeholder="e.g. 412345678901"
                value={utr}
                onChange={(event) => setUtr(event.target.value)}
                className="h-9 rounded-lg"
              />
              <Button
                type="button"
                size="sm"
                disabled={submitting}
                onClick={() => void submitClaim()}
                className="w-full rounded-lg"
              >
                {submitting ? (
                  <>
                    <Loader2 className="animate-spin" /> Submitting…
                  </>
                ) : (
                  "I have paid — claim gems"
                )}
              </Button>
              {error && <p className="text-[11px] text-rose-200">{error}</p>}
              <p className="text-[10px] leading-relaxed text-muted-foreground">
                Gems are added after we match the UTR with the bank. Never pay twice if the first transfer went
                through.
              </p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
