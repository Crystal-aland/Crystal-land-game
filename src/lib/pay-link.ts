const DEFAULT_PAYMENT_LINK = "https://razorpay.me/@ashupt";

export const RAZORPAY_PAYMENT_LINK =
  process.env.NEXT_PUBLIC_RAZORPAY_PAYMENT_LINK?.trim() || DEFAULT_PAYMENT_LINK;

export const RAZORPAY_QR_IMAGE = "/gems-upi-qr.png";
