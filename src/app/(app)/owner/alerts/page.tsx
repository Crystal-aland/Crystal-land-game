import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { isOwnerEmail } from "@/lib/owner";
import { listAlerts } from "@/lib/alerts";
import { OwnerAlerts, type OwnerAlertItem } from "@/components/owner/alerts";

export const metadata: Metadata = {
  title: "Security alerts — Crystal Land",
};

export const dynamic = "force-dynamic";

export default async function OwnerAlertsPage() {
  const session = await getSession();
  if (!session || !isOwnerEmail(session.user.email)) notFound();

  const alerts = await listAlerts(100);
  const rows: OwnerAlertItem[] = alerts.map((alert) => ({
    id: alert.id,
    kind: alert.kind,
    severity:
      alert.severity === "critical" || alert.severity === "warning" ? alert.severity : "info",
    title: alert.title,
    detail: alert.detail,
    actorEmail: alert.actorEmail,
    ip: alert.ip,
    path: alert.path,
    emailStatus: alert.emailStatus,
    emailError: alert.emailError,
    acknowledgedAt: alert.acknowledgedAt ? alert.acknowledgedAt.toISOString() : null,
    createdAt: alert.createdAt.toISOString(),
  }));

  return <OwnerAlerts initialAlerts={rows} />;
}
