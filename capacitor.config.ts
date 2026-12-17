import type { CapacitorConfig } from "@capacitor/cli";

const previewUrl = process.env.E2B_SANDBOX_ID
  ? `https://4000-${process.env.E2B_SANDBOX_ID}.e2b.app`
  : "";
const serverUrl = (process.env.CAPACITOR_SERVER_URL || previewUrl).trim().replace(/\/+$/, "");

const config: CapacitorConfig = {
  appId: "ai.crystalland.app",
  appName: "Crystal Land",
  webDir: "android-shell/www",
  backgroundColor: "#05060f",
  server: serverUrl
    ? {
        url: serverUrl,
        androidScheme: "https",
        cleartext: false,
        errorPath: "error.html",
      }
    : undefined,
  plugins: {
    SystemBars: {
      insetsHandling: "css",
      initialViewportFitValueHint: "cover",
      style: "DARK",
    },
  },
};

export default config;
