import "server-only";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { account, session, user } from "@/lib/schema/auth-schema";
import { profiles } from "@/lib/schema/game";

export interface OwnerAccountRow {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  createdAt: Date;
  lastSeenAt: Date | null;
  whiteGems: number;
  blackGems: number;
  greenGems: number;
  hasPassword: boolean;
  passwordUpdatedAt: Date | null;
}

/**
 * Lists every registered pilot. Passwords are stored as one-way scrypt hashes
 * by Better Auth, so the real value can never be displayed — only whether a
 * password is set on the account.
 */
export async function listOwnerAccounts(limit = 200): Promise<OwnerAccountRow[]> {
  const lastSession = db
    .select({
      userId: session.userId,
      lastSeenAt: sql<Date>`max(${session.createdAt})`.as("last_seen_at"),
    })
    .from(session)
    .groupBy(session.userId)
    .as("last_session");

  const credentials = db
    .select({
      userId: account.userId,
      hasPassword: sql<boolean>`bool_or(${account.password} is not null)`.as("has_password"),
      passwordUpdatedAt: sql<Date | null>`max(${account.updatedAt})`.as("password_updated_at"),
    })
    .from(account)
    .groupBy(account.userId)
    .as("credentials");

  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      createdAt: user.createdAt,
      lastSeenAt: lastSession.lastSeenAt,
      whiteGems: profiles.whiteGems,
      blackGems: profiles.blackGems,
      greenGems: profiles.greenGems,
      hasPassword: credentials.hasPassword,
      passwordUpdatedAt: credentials.passwordUpdatedAt,
    })
    .from(user)
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .leftJoin(lastSession, eq(lastSession.userId, user.id))
    .leftJoin(credentials, eq(credentials.userId, user.id))
    .orderBy(desc(user.createdAt))
    .limit(limit);

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    emailVerified: row.emailVerified,
    createdAt: row.createdAt,
    lastSeenAt: row.lastSeenAt ? new Date(row.lastSeenAt) : null,
    whiteGems: row.whiteGems ?? 0,
    blackGems: row.blackGems ?? 0,
    greenGems: row.greenGems ?? 0,
    hasPassword: Boolean(row.hasPassword),
    passwordUpdatedAt: row.passwordUpdatedAt ? new Date(row.passwordUpdatedAt) : null,
  }));
}
