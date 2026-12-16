import "server-only";
import crypto from "node:crypto";

const TOKEN_TTL_MS = 3 * 60 * 60 * 1000;
export const MAX_REVIVES = 2;

interface RunTokenPayload {
  v: 1;
  uid: string;
  jti: string;
  iat: number;
  rev: number;
}

const usedTokens = new Map<string, number>();
let lastPrune = Date.now();

function prune(now: number) {
  if (now - lastPrune < 60_000 && usedTokens.size < 5000) return;
  lastPrune = now;
  for (const [jti, expiresAt] of usedTokens) {
    if (expiresAt <= now) usedTokens.delete(jti);
  }
}

function getSecret(): string {
  const secret = process.env.GAME_RUN_SECRET || process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("Run token secret is not configured.");
  return secret;
}

function sign(body: string): string {
  return crypto.createHmac("sha256", getSecret()).update(body).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

export function issueRunToken(userId: string, rev = 0): { token: string; expiresAt: number } {
  const now = Date.now();
  const payload: RunTokenPayload = {
    v: 1,
    uid: userId,
    jti: crypto.randomUUID(),
    iat: now,
    rev,
  };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const token = `${body}.${sign(body)}`;
  return { token, expiresAt: now + TOKEN_TTL_MS };
}

export function verifyRunToken(token: string): RunTokenPayload | null {
  if (typeof token !== "string" || token.length < 20 || token.length > 2048) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, signature] = parts;
  if (!body || !signature) return null;
  let expected: string;
  try {
    expected = sign(body);
  } catch {
    return null;
  }
  if (!safeEqual(signature, expected)) return null;
  let payload: RunTokenPayload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as RunTokenPayload;
  } catch {
    return null;
  }
  if (!payload || payload.v !== 1) return null;
  if (typeof payload.uid !== "string" || !payload.uid) return null;
  if (typeof payload.jti !== "string" || !payload.jti) return null;
  if (typeof payload.iat !== "number" || !Number.isFinite(payload.iat)) return null;
  if (typeof payload.rev !== "number" || !Number.isInteger(payload.rev) || payload.rev < 0) return null;
  const now = Date.now();
  if (payload.iat > now + 60_000) return null;
  if (now - payload.iat > TOKEN_TTL_MS) return null;
  if (payload.rev > MAX_REVIVES) return null;
  return payload;
}

export function consumeRunToken(jti: string): boolean {
  const now = Date.now();
  prune(now);
  if (usedTokens.has(jti)) return false;
  usedTokens.set(jti, now + TOKEN_TTL_MS);
  return true;
}

export function releaseRunToken(jti: string) {
  usedTokens.delete(jti);
}
