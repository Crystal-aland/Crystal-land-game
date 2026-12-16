import { redirect } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { getSession } from "@/lib/session";
import { ensureProfile } from "@/lib/game/economy";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/auth/sign-in?redirectTo=/play");

  const profile = await ensureProfile(session.user.id);

  return (
    <div className="min-h-dvh">
      <AppHeader
        name={session.user.name}
        email={session.user.email}
        balances={{
          white: profile.whiteGems,
          black: profile.blackGems,
          green: profile.greenGems,
        }}
      />
      <main className="mx-auto w-full max-w-6xl px-4 pb-[calc(4.5rem+env(safe-area-inset-bottom))] pt-5 sm:px-6 md:pb-14 md:pt-8">
        {children}
      </main>
    </div>
  );
}
