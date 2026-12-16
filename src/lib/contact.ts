const telegramUrl = process.env.NEXT_PUBLIC_TELEGRAM_URL?.trim();
const telegramUsername = process.env.NEXT_PUBLIC_TELEGRAM_USERNAME?.trim().replace(/^@/, "");

export const TELEGRAM_USERNAME = telegramUsername || "your_telegram_username";

export const TELEGRAM_URL =
  telegramUrl || `https://t.me/${TELEGRAM_USERNAME}`;
