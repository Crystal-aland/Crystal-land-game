import "server-only";

const API_BASE = "https://api.razorpay.com/v1";

export interface RazorpayOrder {
  id: string;
  amount: number;
  currency: string;
  status: string;
  receipt?: string;
}

export interface RazorpayPayment {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: string;
  method?: string;
  created_at?: number;
  captured?: boolean;
  vpa?: string | null;
  notes?: Record<string, string>;
}

export interface RazorpayPaymentList {
  entity: string;
  count: number;
  items: RazorpayPayment[];
}

function authHeader(): string {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (keyId && keySecret) {
    return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;
  }
  const token = process.env.RAZORPAY_ACCESS_TOKEN;
  if (!token) throw new Error("Razorpay credentials are not configured.");
  return `Bearer ${token}`;
}

async function razorpayFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: authHeader(),
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });

  if (!response.ok) {
    let code = String(response.status);
    let description = "Payment provider request failed.";
    try {
      const body = (await response.json()) as {
        error?: { code?: string; description?: string };
      };
      code = body.error?.code ?? code;
      description = body.error?.description ?? description;
    } catch {
      // keep the generic message
    }
    console.error(`[razorpay] ${path} failed: ${code} ${description}`);
    if (response.status === 401) throw new Error("Payment provider rejected the credentials.");
    throw new Error("Payment provider request failed.");
  }

  return (await response.json()) as T;
}

export async function createRazorpayOrder(input: {
  amountPaise: number;
  receipt: string;
  notes: Record<string, string>;
}): Promise<RazorpayOrder> {
  return razorpayFetch<RazorpayOrder>("/orders", {
    method: "POST",
    body: JSON.stringify({
      amount: input.amountPaise,
      currency: "INR",
      receipt: input.receipt,
      payment_capture: 1,
      notes: input.notes,
    }),
  });
}

export async function getRazorpayPayment(paymentId: string): Promise<RazorpayPayment> {
  return razorpayFetch<RazorpayPayment>(`/payments/${encodeURIComponent(paymentId)}`);
}

export async function listPaymentsForOrder(orderId: string): Promise<RazorpayPayment[]> {
  const result = await razorpayFetch<RazorpayPaymentList>(
    `/orders/${encodeURIComponent(orderId)}/payments`,
  );
  return result.items ?? [];
}

export function getPublicRazorpayKeyId(): string | null {
  return process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ?? process.env.RAZORPAY_KEY_ID ?? null;
}

export function isLiveKeyId(keyId: string | null | undefined): boolean {
  return Boolean(keyId?.startsWith("rzp_live_"));
}

export function getRazorpayMode(): "test" | "live" {
  return isLiveKeyId(getPublicRazorpayKeyId()) ? "live" : "test";
}

/**
 * A live key id without its secret would fall back to the (test) access token
 * and silently create test-mode orders, so refuse to start a checkout instead.
 */
export function assertRazorpayCredentials(): void {
  const keyId = getPublicRazorpayKeyId();
  if (!keyId) throw new Error("Razorpay is not configured.");
  if (isLiveKeyId(keyId) && !process.env.RAZORPAY_KEY_SECRET) {
    throw new Error("Live Razorpay key is configured without RAZORPAY_KEY_SECRET.");
  }
}
