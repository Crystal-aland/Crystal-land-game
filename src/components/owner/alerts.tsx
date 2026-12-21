"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Loader2, ShieldAlert, ShieldCheck, TriangleAlert, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { RefreshButton } from "@/components/refresh-button";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface OwnerAlertItem {
  id: string;
  kind: string;
  severity: "info" | "warning" | "critical";
  title: string;
  detail: string;
  actorEmail: string | null;
  ip: string | null;
  path: string | null;
  emailStatus: string;
  emailError: string | null;
  acknowledgedAt: string | null;
  createdAt: string;
}

const SEVERITY_STYLE: Record<OwnerAlertItem["severity"], string> = {
  info: "border-violet-300/25 bg-violet-400/10 text-violet-200",
  warning: "border-amber-300/30 bg-amber-300/10 text-amber-200",
  critical: "border-rose-400/30 bg-rose-500/10 text-rose-200",
};

function EmailBadge({ alert }: { alert: OwnerAlertItem }) {
  if (alert.emailStatus === "sent") {
    return <span className="text-emerald-300/80">emailed</span>;
  }
  if (alert.emailStatus === "failed") {
    return (
      <span className="text-amber-300/80" title={alert.emailError ?? undefined}>
        email failed
      </span>
    );
  }
  if (alert.emailStatus === "throttled") {
    return <span className="text-muted-foreground/70">email throttled</span>;
  }
  return <span className="text-muted-foreground/70">no email</span>;
}

export function OwnerAlerts({ initialAlerts }: { initialAlerts: OwnerAlertItem[] }) {
  const router = useRouter();
  const [alerts, setAlerts] = useState(initialAlerts);
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "unread">("unread");

  const unread = useMemo(() => alerts.filter((alert) => !alert.acknowledgedAt), [alerts]);
  const visible = filter === "unread" ? unread : alerts;

  async function acknowledge(alert: OwnerAlertItem) {
    setBusy(alert.id);
    try {
      const res = await fetch("/api/owner/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: alert.id }),
      });
      if (!res.ok) {
        toast.error("Could not acknowledge this alert. Try again.");
        return;
      }
      setAlerts((rows) =>
        rows.map((row) =>
          row.id === alert.id ? { ...row, acknowledgedAt: new Date().toISOString() } : row,
        ),
      );
      router.refresh();
    } catch {
      toast.error("Could not acknowledge this alert. Check your connection.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-fuchsia-300/80">Owner</p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">Security alerts</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Sign-ups, failed logins, rate-limit trips and forged webhooks.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <RefreshButton label="Refresh" />
          <Link
            href="/owner"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.03] px-3 text-sm font-medium transition-colors hover:bg-white/[0.07]"
          >
            <Users className="size-4" /> Accounts
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/30 bg-rose-500/10 px-3 py-1 text-xs font-semibold text-rose-200">
          <ShieldAlert className="size-3.5" /> {unread.length} unread
        </span>
        <div className="ml-auto inline-flex rounded-lg border border-white/10 bg-white/[0.03] p-0.5">
          {(["unread", "all"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              className={cn(
                "rounded-md px-3 py-1 text-xs font-medium capitalize transition-colors",
                filter === value
                  ? "bg-white/10 text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {value}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="panel rounded-2xl px-4 py-12 text-center">
          <ShieldCheck className="mx-auto size-7 text-emerald-300/80" />
          <p className="mt-3 text-sm font-medium">
            {filter === "unread" ? "Nothing needs your attention" : "No alerts yet"}
          </p>
          <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
            New sign-ups and suspicious activity will appear here and be emailed to you.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {visible.map((alert) => (
            <li key={alert.id} className="panel rounded-2xl p-4 sm:p-5">
              <div className="flex flex-wrap items-start gap-3">
                <span
                  className={cn(
                    "grid size-9 shrink-0 place-items-center rounded-lg border",
                    SEVERITY_STYLE[alert.severity],
                  )}
                >
                  <TriangleAlert className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold">{alert.title}</p>
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                        SEVERITY_STYLE[alert.severity],
                      )}
                    >
                      {alert.severity}
                    </span>
                    {alert.acknowledgedAt && (
                      <span className="rounded-full border border-emerald-300/30 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-200">
                        acknowledged
                      </span>
                    )}
                  </div>
                  {alert.detail && (
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{alert.detail}</p>
                  )}
                  <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                    <span>{formatRelative(alert.createdAt)}</span>
                    {alert.actorEmail && <span>· {alert.actorEmail}</span>}
                    {alert.ip && <span>· IP {alert.ip}</span>}
                    {alert.path && <span>· {alert.path}</span>}
                    <span>· <EmailBadge alert={alert} /></span>
                  </p>
                </div>
                {!alert.acknowledgedAt && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy !== null}
                    onClick={() => void acknowledge(alert)}
                    className="h-8 rounded-lg border-white/15 bg-white/[0.03]"
                  >
                    {busy === alert.id ? (
                      <>
                        <Loader2 className="animate-spin" /> Saving…
                      </>
                    ) : (
                      <>
                        <Check /> Acknowledge
                      </>
                    )}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
