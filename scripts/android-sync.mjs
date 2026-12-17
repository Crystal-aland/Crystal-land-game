import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const previewUrl = process.env.E2B_SANDBOX_ID
  ? `https://4000-${process.env.E2B_SANDBOX_ID}.e2b.app`
  : "";
const serverUrl = (process.env.CAPACITOR_SERVER_URL || previewUrl).trim().replace(/\/+$/, "");

if (!serverUrl) {
  console.error(
    "CAPACITOR_SERVER_URL is not set. Pass the deployed HTTPS URL of the Crystal Land app, e.g.\n" +
      "  CAPACITOR_SERVER_URL=https://your-domain.com bun run android:build",
  );
  process.exit(1);
}

process.env.CAPACITOR_SERVER_URL = serverUrl;

const capBin = process.platform === "win32" ? "npx.cmd" : "npx";
execFileSync(capBin, ["cap", "sync", "android"], {
  stdio: "inherit",
  env: process.env,
});

for (const file of ["index.html", "error.html"]) {
  const fallback = resolve(`android/app/src/main/assets/public/${file}`);
  if (existsSync(fallback)) {
    const html = readFileSync(fallback, "utf8").replaceAll("__APP_URL__", serverUrl);
    writeFileSync(fallback, html);
  }
}

console.log(`Android app points to ${serverUrl}`);
