import type { Metadata } from "next";
import { getSession } from "@/lib/session";
import { ensureProfile } from "@/lib/game/economy";
import { SHIP_BY_ID } from "@/lib/game/config";
import { PlayScreen } from "@/components/game/play-screen";

export const metadata: Metadata = {
  title: "Play — Crystal Land",
};

export default async function PlayPage({
  searchParams,
}: {
  searchParams: Promise<{ start?: string }>;
}) {
  const session = await getSession();
  if (!session) return null;
  const params = await searchParams;
  const profile = await ensureProfile(session.user.id);
  const ship = SHIP_BY_ID[profile.selectedShip as keyof typeof SHIP_BY_ID] ?? SHIP_BY_ID.interceptor;

  return (
    <PlayScreen
      upgrades={profile.upgrades}
      ship={ship}
      initialBalances={{
        white: profile.whiteGems,
        black: profile.blackGems,
        green: profile.greenGems,
      }}
      initialHighScore={profile.highScore}
      autoStart={params.start === "1"}
    />
  );
}
