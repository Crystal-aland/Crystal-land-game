"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LogOut, Save } from "lucide-react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AccountSettings({ name }: { name: string }) {
  const router = useRouter();
  const [value, setValue] = useState(name);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (value.trim().length < 2) {
      setError("Use at least 2 characters.");
      return;
    }
    setPending(true);
    try {
      const { error: updateError } = await authClient.updateUser({ name: value.trim() });
      if (updateError) {
        setError(updateError.message || "Could not update your name.");
        setPending(false);
        return;
      }
      toast.success("Pilot name updated.");
      router.refresh();
    } catch {
      setError("Network error. Try again.");
    } finally {
      setPending(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    const { error: signOutError } = await authClient.signOut();
    if (signOutError) {
      toast.error("Could not sign out. Try again.");
      setSigningOut(false);
      return;
    }
    router.replace("/auth/sign-in");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleSave} className="space-y-3">
        <div className="space-y-2">
          <Label htmlFor="pilot-name">Pilot name</Label>
          <Input
            id="pilot-name"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            autoComplete="nickname"
            className="h-11 max-w-sm bg-white/[0.03]"
          />
          <p className="text-xs text-muted-foreground">
            This is the name shown on the leaderboard.
          </p>
        </div>
        {error && (
          <p role="alert" className="text-sm text-rose-300">
            {error}
          </p>
        )}
        <Button type="submit" disabled={pending} className="rounded-lg bg-fuchsia-300 text-[#19021c] hover:bg-fuchsia-200">
          {pending ? <Loader2 className="animate-spin" /> : <Save />}
          {pending ? "Saving…" : "Save name"}
        </Button>
      </form>

      <div id="security" className="border-t border-white/10 pt-5">
        <h3 className="text-sm font-semibold">Session</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Signing out ends this session on this device. Your gems and upgrades stay saved.
        </p>
        <Button
          type="button"
          variant="outline"
          onClick={() => void handleSignOut()}
          disabled={signingOut}
          className="mt-3 rounded-lg border-white/15 bg-white/[0.03]"
        >
          {signingOut ? <Loader2 className="animate-spin" /> : <LogOut />}
          {signingOut ? "Signing out…" : "Sign out"}
        </Button>
      </div>
    </div>
  );
}
