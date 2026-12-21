import "server-only";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { securityAlerts, type SecurityAlert } from "@/lib/schema/game";
import { getOwnerEmails } from "@/lib/owner";

export type AlertSeverity = "info" | "warning" | "critical";

export interface AlertInput {
  kind: string;
  title: string;
  detail?: string;
  severity?: AlertSeverity;
  actorEmail?: string | null;
  ip?: string | null;
  path?: string | null;
  metadata?: Record<string, unknown>;
  /** Suppress repeat emails for the same kind within this window. */
  emailCooldownMs?: number;
}

const DEFAULT_COOLDOWN_MS = 10 * 60 * 1000;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function alertRecipients(): string[] {
  const configured = (process.env.OWNER_ALERT_EMAIL ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  return configured.length > 0 ? configured : getOwnerEmails();
}

function alertFrom(): string {
  return (
    process.env.ALERT_EMAIL_FROM?.trim() ||
    "Crystal Land Alerts <onboarding@resend.dev>"
  );
}

async function sendAlertEmail(alert: SecurityAlert): Promise<{ ok: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { ok: false, error: "RESEND_API_KEY is not set" };

  const recipients = alertRecipients();
  if (recipients.length === 0) return { ok: false, error: "No owner alert email configured" };

  const severityColor =
    alert.severity === "critical" ? "#f43f5e" : alert.severity === "warning" ? "#f59e0b" : "#a78bfa";

  const rows: [string, string][] = [
    ["Event", alert.kind],
    ["Severity", alert.severity],
    ["When", alert.createdAt.toISOString()],
  ];
  if (alert.actorEmail) rows.push(["Account", alert.actorEmail]);
  if (alert.ip) rows.push(["IP", alert.ip]);
  if (alert.path) rows.push(["Path", alert.path]);

  const html = `<!doctype html><html><body style="margin:0;background:#0b0f1a;padding:24px;font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#e5e7eb">
  <div style="max-width:560px;margin:0 auto;background:#111827;border:1px solid #1f2937;border-radius:14px;overflow:hidden">
    <div style="padding:18px 22px;border-bottom:1px solid #1f2937">
      <div style="font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:${severityColor};font-weight:700">Crystal Land security alert</div>
      <div style="margin-top:6px;font-size:18px;font-weight:700">${escapeHtml(alert.title)}</div>
    </div>
    <div style="padding:18px 22px">
      ${alert.detail ? `<p style="margin:0 0 14px;font-size:14px;line-height:1.55;color:#cbd5e1">${escapeHtml(alert.detail)}</p>` : ""}
      <table style="width:100%;border-collapse:collapse;font-size:13px">
        ${rows
          .map(
            ([label, value]) =>
              `<tr><td style="padding:6px 0;color:#94a3b8;width:110px">${escapeHtml(label)}</td><td style="padding:6px 0;color:#e5e7eb;word-break:break-word">${escapeHtml(value)}</td></tr>`,
          )
          .join("")}
      </table>
    </div>
    <div style="padding:14px 22px;border-top:1px solid #1f2937;font-size:12px;color:#64748b">
      Review all alerts in the owner dashboard.
    </div>
  </div></body></html>`;

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: alertFrom(),
        to: recipients,
        subject: `[Crystal Land] ${alert.severity.toUpperCase()} — ${alert.title}`,
        html,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      return { ok: false, error: `Resend ${response.status}: ${text.slice(0, 200)}` };
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Email send failed" };
  }
}

async function shouldEmail(kind: string, cooldownMs: number): Promise<boolean> {
  if (cooldownMs <= 0) return true;
  const since = new Date(Date.now() - cooldownMs);
  const [recent] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(securityAlerts)
    .where(
      sql`${securityAlerts.kind} = ${kind} and ${securityAlerts.createdAt} >= ${since} and ${securityAlerts.emailStatus} = 'sent'`,
    );
  return Number(recent?.count ?? 0) === 0;
}

/**
 * Records a security event and emails the owner. Never throws: alerting must
 * not break the request that triggered it.
 */
export async function recordAlert(input: AlertInput): Promise<void> {
  try {
    const [alert] = await db
      .insert(securityAlerts)
      .values({
        kind: input.kind,
        severity: input.severity ?? "info",
        title: input.title,
        detail: input.detail ?? "",
        actorEmail: input.actorEmail ?? null,
        ip: input.ip ?? null,
        path: input.path ?? null,
        metadata: input.metadata ?? {},
      })
      .returning();

    if (!alert) return;

    const cooldown = input.emailCooldownMs ?? DEFAULT_COOLDOWN_MS;
    if (!(await shouldEmail(alert.kind, cooldown))) {
      await db
        .update(securityAlerts)
        .set({ emailStatus: "throttled" })
        .where(eq(securityAlerts.id, alert.id));
      return;
    }

    const result = await sendAlertEmail(alert);
    await db
      .update(securityAlerts)
      .set({
        emailStatus: result.ok ? "sent" : "failed",
        emailError: result.ok ? null : (result.error ?? "unknown").slice(0, 500),
      })
      .where(eq(securityAlerts.id, alert.id));
  } catch (error) {
    console.error(
      "[alerts] failed to record alert",
      input.kind,
      error instanceof Error ? error.message : error,
    );
  }
}

export async function listAlerts(limit = 100): Promise<SecurityAlert[]> {
  return db.select().from(securityAlerts).orderBy(desc(securityAlerts.createdAt)).limit(limit);
}

export async function countUnreadAlerts(): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(securityAlerts)
    .where(sql`${securityAlerts.acknowledgedAt} is null`);
  return Number(row?.count ?? 0);
}

export async function acknowledgeAlert(id: string): Promise<boolean> {
  const updated = await db
    .update(securityAlerts)
    .set({ acknowledgedAt: new Date() })
    .where(eq(securityAlerts.id, id))
    .returning({ id: securityAlerts.id });
  return updated.length > 0;
}
