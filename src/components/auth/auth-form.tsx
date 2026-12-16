"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, LockKeyhole, Mail, UserRound } from "lucide-react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AuthForm({
  mode,
  redirectTo,
}: {
  mode: "sign-in" | "sign-up";
  redirectTo: string;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSignUp = mode === "sign-up";

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    if (isSignUp && name.trim().length < 2) {
      setError("Enter the name you want on the leaderboard.");
      return;
    }
    if (password.length < 8) {
      setError("Use at least 8 characters for your password.");
      return;
    }

    setPending(true);
    try {
      const result = isSignUp
        ? await authClient.signUp.email({
            name: name.trim(),
            email: trimmedEmail,
            password,
          })
        : await authClient.signIn.email({
            email: trimmedEmail,
            password,
          });

      if (result.error) {
        setError(
          result.error.message ||
            (isSignUp
              ? "Could not create your account. Try a different email."
              : "Email or password is incorrect."),
        );
        setPending(false);
        return;
      }

      toast.success(isSignUp ? "Account created. Welcome to Crystal Land." : "Welcome back, pilot.");
      router.replace(redirectTo);
      router.refresh();
    } catch {
      setError("Network error. Check your connection and try again.");
      setPending(false);
    }
  }

  const otherHref = isSignUp
    ? `/auth/sign-in?redirectTo=${encodeURIComponent(redirectTo)}`
    : `/auth/sign-up?redirectTo=${encodeURIComponent(redirectTo)}`;

  return (
    <div className="w-full">
      <div className="mb-8">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.22em] text-fuchsia-300/80">
          {isSignUp ? "New pilot" : "Pilot access"}
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">
          {isSignUp ? "Join Crystal Land" : "Welcome back"}
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          {isSignUp
            ? "Create your pilot account to save gems, upgrades and high scores."
            : "Sign in to fly, spend gems and climb the leaderboard."}
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {isSignUp && (
          <div className="space-y-2">
            <Label htmlFor="name">Pilot name</Label>
            <div className="relative">
              <UserRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="name"
                name="name"
                autoComplete="nickname"
                placeholder="Ace"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="h-11 bg-white/[0.03] pl-9"
                required
              />
            </div>
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="pilot@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="h-11 bg-white/[0.03] pl-9"
              required
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete={isSignUp ? "new-password" : "current-password"}
              placeholder={isSignUp ? "At least 8 characters" : "Your password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="h-11 bg-white/[0.03] pl-9 pr-11"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground"
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
          {isSignUp && (
            <p className="text-xs text-muted-foreground">Use 8 or more characters.</p>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2.5 text-sm text-rose-200"
          >
            {error}
          </div>
        )}

        <Button
          type="submit"
          disabled={pending}
          className="h-11 w-full rounded-lg bg-fuchsia-300 text-[#19021c] shadow-[0_0_30px_-8px_rgba(255,70,210,0.8)] hover:bg-fuchsia-200"
        >
          {pending ? (
            <>
              <Loader2 className="animate-spin" />
              {isSignUp ? "Creating account…" : "Signing in…"}
            </>
          ) : isSignUp ? (
            "Create pilot"
          ) : (
            "Sign in"
          )}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        {isSignUp ? "Already flying?" : "New to Crystal Land?"}{" "}
        <Link href={otherHref} className="font-medium text-fuchsia-300 hover:text-fuchsia-200">
          {isSignUp ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </div>
  );
}
