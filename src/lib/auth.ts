import { betterAuth } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "./db";
import * as schema from "./schema";
import { recordAlert } from "./alerts";
import { getClientIp } from "./security";

function authPathFromRequest(request: Request | undefined): string | null {
  if (!request) return null;
  try {
    return new URL(request.url).pathname;
  } catch {
    return null;
  }
}

function readEmailFromBody(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const email = (body as { email?: unknown }).email;
  return typeof email === "string" ? email.trim().toLowerCase().slice(0, 200) : null;
}

const isProduction = process.env.NODE_ENV === "production";

function sanitizeName(name: unknown): string | null {
  if (typeof name !== "string") return null;
  const cleaned = name.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
  if (!cleaned) return "Pilot";
  return cleaned.slice(0, 40);
}

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 120,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 300, max: 5 },
      "/update-user": { window: 60, max: 10 },
      "/change-password": { window: 300, max: 5 },
    },
  },
  hooks: {
    after: createAuthMiddleware(async (ctx) => {
      const path = authPathFromRequest(ctx.request);
      if (!path) return;

      if (path.endsWith("/sign-up/email") && ctx.context.newSession) {
        const created = ctx.context.newSession.user;
        ctx.context.runInBackground(
          recordAlert({
            kind: "new_signup",
            severity: "info",
            title: "New pilot signed up",
            detail: `${created.name} (${created.email}) created an account.`,
            actorEmail: created.email,
            ip: getClientIp(ctx.request as Request),
            path,
            emailCooldownMs: 0,
          }),
        );
        return;
      }

      if (path.endsWith("/sign-in/email") && ctx.context.returned instanceof Error) {
        const actor = readEmailFromBody(ctx.body);
        ctx.context.runInBackground(
          recordAlert({
            kind: "failed_signin",
            severity: "warning",
            title: "Failed sign-in attempt",
            detail: `A sign-in attempt${actor ? ` for ${actor}` : ""} was rejected. Repeated attempts may indicate someone guessing credentials.`,
            actorEmail: actor,
            ip: getClientIp(ctx.request as Request),
            path,
            emailCooldownMs: 15 * 60 * 1000,
          }),
        );
      }
    }),
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const name = sanitizeName(user.name) ?? "Pilot";
          return { data: { ...user, name } };
        },
      },
      update: {
        before: async (user) => {
          if (typeof user.name === "string") {
            const name = sanitizeName(user.name);
            if (name) return { data: { ...user, name } };
          }
          return { data: user };
        },
      },
    },
  },
  baseURL: process.env.BETTER_AUTH_URL
    ? process.env.BETTER_AUTH_URL
    : { allowedHosts: ["**"], protocol: "auto" as const },
  advanced: {
    ...(isProduction
      ? {}
      : {
          defaultCookieAttributes: {
            sameSite: "none" as const,
            secure: true,
            partitioned: true,
          },
        }),
    ipAddress: {
      ipAddressHeaders: ["x-forwarded-for", "x-real-ip", "cf-connecting-ip"],
    },
  },
});
