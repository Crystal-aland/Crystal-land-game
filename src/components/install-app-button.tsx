"use client";

import { useEffect, useState } from "react";
import { Download, Loader2, Share, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallAppButton() {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    setInstalled(standalone);

    function onBeforeInstall(event: Event) {
      event.preventDefault();
      setPromptEvent(event as BeforeInstallPromptEvent);
    }
    function onInstalled() {
      setInstalled(true);
      setPromptEvent(null);
      toast.success("Crystal Land is installed.");
    }

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function install() {
    if (!promptEvent || installing) return;
    setInstalling(true);
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === "accepted") setInstalled(true);
      setPromptEvent(null);
    } catch {
      toast.error("Could not open the install prompt. Use your browser menu instead.");
    } finally {
      setInstalling(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-fuchsia-300/20 bg-fuchsia-400/10 text-fuchsia-300">
          <Smartphone className="size-5" />
        </span>
        <div>
          <h2 className="font-display text-base font-semibold tracking-wide">Play as an app</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Install Crystal Land for a full-screen, offline-aware app. Works on Android, desktop and
            iPhone.
          </p>
        </div>
      </div>

      {installed ? (
        <span className="shrink-0 rounded-full border border-emerald-300/30 bg-emerald-400/10 px-3 py-1.5 text-xs font-semibold text-emerald-200">
          Installed on this device
        </span>
      ) : promptEvent ? (
        <Button
          type="button"
          onClick={() => void install()}
          disabled={installing}
          className="shrink-0 rounded-lg bg-fuchsia-300 text-[#19021c] hover:bg-fuchsia-200"
        >
          {installing ? <Loader2 className="animate-spin" /> : <Download />}
          {installing ? "Opening…" : "Install app"}
        </Button>
      ) : (
        <p className="flex shrink-0 items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-muted-foreground">
          <Share className="size-3.5" />
          Use your browser menu → Add to Home Screen
        </p>
      )}
    </div>
  );
}
