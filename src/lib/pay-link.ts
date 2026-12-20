const DEFAULT_PAYMENT_LINK = "https://razorpay.me/@ashupt";
const DEFAULT_UPI_VPA = "ashupt509490.rzp@rxairtel";
const DEFAULT_UPI_NAME = "Ashupt";
const UPI_MERCHANT_CODE = "7372";

export const RAZORPAY_PAYMENT_LINK =
  process.env.NEXT_PUBLIC_RAZORPAY_PAYMENT_LINK?.trim() || DEFAULT_PAYMENT_LINK;

export const RAZORPAY_UPI_VPA =
  process.env.NEXT_PUBLIC_RAZORPAY_UPI_VPA?.trim() || DEFAULT_UPI_VPA;

export const RAZORPAY_UPI_NAME =
  process.env.NEXT_PUBLIC_RAZORPAY_UPI_NAME?.trim() || DEFAULT_UPI_NAME;

export const RAZORPAY_QR_IMAGE = "/gems-upi-qr.png";

export function isValidUpiAmount(paise: number): boolean {
  return Number.isInteger(paise) && paise >= 100 && paise <= 10_000_000;
}

/**
 * Builds a standard NPCI UPI deep link. Values are percent-encoded with %20
 * (not "+") because several UPI apps reject "+" inside `tn`/`pn`, and "@" is
 * left literal in VPAs to match the format Razorpay's own QR codes emit.
 */
export function buildUpiUri(input: {
  amountPaise: number;
  note?: string;
  reference?: string;
}): string {
  const encode = (value: string) => encodeURIComponent(value).replace(/%40/g, "@");
  const note = (input.note ?? "Payment for gems")
    .replace(/[^\x20-\x7e]/g, "-")
    .slice(0, 50);

  const fields: [string, string][] = [
    ["pa", RAZORPAY_UPI_VPA],
    ["pn", RAZORPAY_UPI_NAME],
    ["mc", UPI_MERCHANT_CODE],
    ["am", (input.amountPaise / 100).toFixed(2)],
    ["cu", "INR"],
    ["tn", note],
  ];
  if (input.reference) {
    fields.push(["tr", input.reference.replace(/[^A-Za-z0-9]/g, "").slice(0, 35)]);
  }

  return `upi://pay?${fields.map(([key, value]) => `${key}=${encode(value)}`).join("&")}`;
}
