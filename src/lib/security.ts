import "server-only";
import { NextResponse } from "next/server";
import { recordAlert } from "./alerts";

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
let lastPrune = Date.now();

function prune(now: number) {
  if (now - lastPrune < 30_000 && buckets.size < 5000) return;
  lastPrune = now;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { allowed: boolean; retryAfterSec: number; remaining: number } {
  const now = Date.now();
  prune(now);
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0, remaining: Math.max(0, limit - 1) };
  }
  if (existing.count >= limit) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      remaining: 0,
    };
  }
  existing.count += 1;
  return { allowed: true, retryAfterSec: 0, remaining: Math.max(0, limit - existing.count) };
}

export function getClientIp(request: Request): string {
  const headers = request.headers;
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return (
    headers.get("x-real-ip")?.trim() ||
    headers.get("cf-connecting-ip")?.trim() ||
    headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

export function tooManyRequests(retryAfterSec: number): NextResponse {
  return NextResponse.json(
    { error: "Too many requests. Please wait a moment and try again." },
    { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
  );
}

export function rateLimitRequest(
  request: Request,
  bucket: string,
  options: { limit: number; windowMs: number; userId?: string },
): NextResponse | null {
  const ip = getClientIp(request);
  const subject = options.userId ? `user:${options.userId}` : `ip:${ip}`;
  const result = checkRateLimit(`${bucket}:${subject}`, options.limit, options.windowMs);
  if (!result.allowed) return blockedResponse(request, bucket, ip, result.retryAfterSec, false);
  if (options.userId) {
    const ipResult = checkRateLimit(`${bucket}:ip:${ip}`, options.limit * 4, options.windowMs);
    if (!ipResult.allowed) return blockedResponse(request, bucket, ip, ipResult.retryAfterSec, true);
  }
  return null;
}

/**
 * A rate-limit rejection is the clearest signal of someone hammering an
 * endpoint, so the owner is alerted (throttled per bucket) as well as blocked.
 */
function blockedResponse(
  request: Request,
  bucket: string,
  ip: string,
  retryAfterSec: number,
  byIp: boolean,
): NextResponse {
  let path: string | null = null;
  try {
    path = new URL(request.url).pathname;
  } catch {
    path = null;
  }
  void recordAlert({
    kind: `rate_limit:${bucket}`,
    severity: "warning",
    title: "Rate limit tripped",
    detail: `Too many requests to ${path ?? bucket} from ${ip}. Requests were blocked for ${retryAfterSec}s.`,
    ip,
    path,
    metadata: { bucket, byIp, retryAfterSec, method: request.method },
    emailCooldownMs: 15 * 60 * 1000,
  }).catch(() => undefined);
  return tooManyRequests(retryAfterSec);
}

const MAX_JSON_BYTES = 16 * 1024;

export async function readJsonBody(
  request: Request,
  maxBytes = MAX_JSON_BYTES,
): Promise<{ ok: true; data: unknown } | { ok: false; response: NextResponse }> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unsupported content type." }, { status: 415 }),
    };
  }
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Request body too large." }, { status: 413 }),
    };
  }
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: "Invalid request." }, { status: 400 }),
    };
  }
  if (raw.length > maxBytes) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Request body too large." }, { status: 413 }),
    };
  }
  try {
    const data = JSON.parse(raw) as unknown;
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return {
        ok: false,
        response: NextResponse.json({ error: "Invalid request." }, { status: 400 }),
      };
    }
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: "Invalid request." }, { status: 400 }),
    };
  }
}
