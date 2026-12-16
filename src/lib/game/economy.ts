import "server-only";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { user } from "@/lib/schema/auth-schema";
import {
  gameRuns,
  gemTransactions,
  profiles,
  purchases,
  type Profile,
} from "@/lib/schema/game";
import {
  GEM_COLOR_BY_ID,
  REVIVE_CURRENCY,
  SHIP_BY_ID,
  UPGRADE_BY_ID,
  reviveCost,
  runGemRewards,
  upgradeCost,
  type GemBalances,
  type GemColor,
  type ShipId,
  type UpgradeId,
} from "./config";

function clampInt(value: unknown, min: number, max: number): number {
  const n = typeof value === "number" && Number.isFinite(value) ? Math.floor(value) : min;
  return Math.max(min, Math.min(max, n));
}

export function normalizeGemColor(value: string | null | undefined): GemColor {
  return value === "black" || value === "green" || value === "white" ? value : "white";
}

export function balanceOf(profile: Profile, color: GemColor): number {
  switch (color) {
    case "white":
      return profile.whiteGems;
    case "black":
      return profile.blackGems;
    case "green":
      return profile.greenGems;
  }
}

export function balancesOf(profile: Profile): GemBalances {
  return {
    white: profile.whiteGems,
    black: profile.blackGems,
    green: profile.greenGems,
  };
}

export function gemColorLabel(color: GemColor): string {
  return GEM_COLOR_BY_ID[color].name.toLowerCase();
}

export async function ensureProfile(userId: string): Promise<Profile> {
  await db.insert(profiles).values({ userId }).onConflictDoNothing({ target: profiles.userId });
  const [profile] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);
  return profile;
}

export interface RunStats {
  score: number;
  wave: number;
  gemsCollected: number;
  durationMs: number;
}

export interface RunResult {
  gemsEarned: number;
  earned: GemBalances;
  balances: GemBalances;
  balance: number;
  highScore: number;
  isNewHighScore: boolean;
  score: number;
  wave: number;
}

export async function recordRun(
  userId: string,
  input: RunStats,
  options?: { elapsedMs?: number },
): Promise<RunResult> {
  const serverElapsed =
    typeof options?.elapsedMs === "number" && Number.isFinite(options.elapsedMs)
      ? Math.max(0, Math.floor(options.elapsedMs))
      : null;
  const durationMs = clampInt(
    serverElapsed === null ? input.durationMs : Math.min(input.durationMs, serverElapsed),
    0,
    6 * 60 * 60 * 1000,
  );
  const seconds = Math.max(1, Math.floor(durationMs / 1000));
  const score = clampInt(input.score, 0, seconds * 2500 + 5000);
  const wave = clampInt(input.wave, 1, Math.floor(seconds / 7) + 2);
  const gemsCollected = clampInt(input.gemsCollected, 0, Math.floor(score / 12) + 60);

  await ensureProfile(userId);

  return db.transaction(async (tx) => {
    const [profile] = await tx
      .select()
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .for("update");
    if (!profile) throw new Error("Profile not found.");

    const { total, earned } = runGemRewards({
      score,
      wave,
      gemsCollected,
      gemBoostLevel: profile.upgrades.gemBoost ?? 0,
    });
    const isNewHighScore = score > profile.highScore;
    const highScore = Math.max(profile.highScore, score);
    const balances: GemBalances = {
      white: profile.whiteGems + earned.white,
      black: profile.blackGems + earned.black,
      green: profile.greenGems + earned.green,
    };

    const [updated] = await tx
      .update(profiles)
      .set({
        whiteGems: balances.white,
        blackGems: balances.black,
        greenGems: balances.green,
        totalGemsEarned: profile.totalGemsEarned + total,
        highScore,
        gamesPlayed: profile.gamesPlayed + 1,
        updatedAt: new Date(),
      })
      .where(eq(profiles.userId, userId))
      .returning();

    const [run] = await tx
      .insert(gameRuns)
      .values({ userId, score, wave, gemsEarned: total, durationMs })
      .returning({ id: gameRuns.id });

    for (const color of ["white", "black", "green"] as const) {
      const delta = earned[color];
      if (delta <= 0) continue;
      await tx.insert(gemTransactions).values({
        userId,
        color,
        delta,
        reason: `Run reward — wave ${wave}`,
        balanceAfter: updated[`${color}Gems` as const],
        reference: run.id,
      });
    }

    return {
      gemsEarned: total,
      earned,
      balances,
      balance: updated.whiteGems,
      highScore,
      isNewHighScore,
      score,
      wave,
    };
  });
}

export type EconomyResult<T> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

export async function buyUpgrade(
  userId: string,
  upgradeId: string,
): Promise<
  EconomyResult<{ balances: GemBalances; balance: number; currency: GemColor; level: number; cost: number }>
> {
  const def = UPGRADE_BY_ID[upgradeId as UpgradeId];
  if (!def) return { ok: false, error: "Unknown upgrade." };
  const currency = def.currency;

  await ensureProfile(userId);

  return db.transaction(async (tx) => {
    const [profile] = await tx
      .select()
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .for("update");
    if (!profile) return { ok: false as const, error: "Profile not found." };

    const level = profile.upgrades[upgradeId] ?? 0;
    if (level >= def.maxLevel) {
      return { ok: false as const, error: `${def.name} is already fully upgraded.` };
    }
    const cost = upgradeCost(def, level);
    const have = balanceOf(profile, currency);
    if (have < cost) {
      return {
        ok: false as const,
        error: `You need ${cost - have} more ${gemColorLabel(currency)} for ${def.name}.`,
      };
    }

    const balances = balancesOf(profile);
    balances[currency] = have - cost;

    const [updated] = await tx
      .update(profiles)
      .set({
        whiteGems: balances.white,
        blackGems: balances.black,
        greenGems: balances.green,
        upgrades: { ...profile.upgrades, [upgradeId]: level + 1 },
        updatedAt: new Date(),
      })
      .where(eq(profiles.userId, userId))
      .returning();

    await tx.insert(gemTransactions).values({
      userId,
      color: currency,
      delta: -cost,
      reason: `Upgrade — ${def.name} Lv ${level + 1}`,
      balanceAfter: balanceOf(updated, currency),
    });

    return {
      ok: true as const,
      balances: balancesOf(updated),
      balance: balanceOf(updated, currency),
      currency,
      level: level + 1,
      cost,
    };
  });
}

export async function buyShip(
  userId: string,
  shipId: string,
): Promise<EconomyResult<{ balances: GemBalances; balance: number; currency: GemColor; cost: number }>> {
  const ship = SHIP_BY_ID[shipId as ShipId];
  if (!ship) return { ok: false, error: "Unknown ship." };
  const currency = ship.currency;

  await ensureProfile(userId);

  return db.transaction(async (tx) => {
    const [profile] = await tx
      .select()
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .for("update");
    if (!profile) return { ok: false as const, error: "Profile not found." };
    if (profile.ownedShips.includes(ship.id)) {
      return { ok: false as const, error: `${ship.name} is already in your hangar.` };
    }
    const have = balanceOf(profile, currency);
    if (have < ship.cost) {
      return {
        ok: false as const,
        error: `You need ${ship.cost - have} more ${gemColorLabel(currency)} for ${ship.name}.`,
      };
    }

    const balances = balancesOf(profile);
    balances[currency] = have - ship.cost;

    const [updated] = await tx
      .update(profiles)
      .set({
        whiteGems: balances.white,
        blackGems: balances.black,
        greenGems: balances.green,
        ownedShips: [...profile.ownedShips, ship.id],
        selectedShip: ship.id,
        updatedAt: new Date(),
      })
      .where(eq(profiles.userId, userId))
      .returning();

    await tx.insert(gemTransactions).values({
      userId,
      color: currency,
      delta: -ship.cost,
      reason: `Ship unlocked — ${ship.name}`,
      balanceAfter: balanceOf(updated, currency),
    });

    return {
      ok: true as const,
      balances: balancesOf(updated),
      balance: balanceOf(updated, currency),
      currency,
      cost: ship.cost,
    };
  });
}

export async function selectShip(
  userId: string,
  shipId: string,
): Promise<EconomyResult<{ shipId: ShipId }>> {
  const ship = SHIP_BY_ID[shipId as ShipId];
  if (!ship) return { ok: false, error: "Unknown ship." };

  const profile = await ensureProfile(userId);
  if (!profile.ownedShips.includes(ship.id)) {
    return { ok: false, error: `Unlock ${ship.name} first.` };
  }

  await db
    .update(profiles)
    .set({ selectedShip: ship.id, updatedAt: new Date() })
    .where(eq(profiles.userId, userId));

  return { ok: true, shipId: ship.id };
}

export async function buyRevive(
  userId: string,
  revives: number,
): Promise<EconomyResult<{ balances: GemBalances; balance: number; currency: GemColor; cost: number }>> {
  const cost = reviveCost(revives);
  const currency = REVIVE_CURRENCY;
  await ensureProfile(userId);

  return db.transaction(async (tx) => {
    const [profile] = await tx
      .select()
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .for("update");
    if (!profile) return { ok: false as const, error: "Profile not found." };
    const have = balanceOf(profile, currency);
    if (have < cost) {
      return {
        ok: false as const,
        error: `You need ${cost - have} more ${gemColorLabel(currency)} to revive.`,
      };
    }

    const balances = balancesOf(profile);
    balances[currency] = have - cost;

    const [updated] = await tx
      .update(profiles)
      .set({
        whiteGems: balances.white,
        blackGems: balances.black,
        greenGems: balances.green,
        updatedAt: new Date(),
      })
      .where(eq(profiles.userId, userId))
      .returning();

    await tx.insert(gemTransactions).values({
      userId,
      color: currency,
      delta: -cost,
      reason: "In-run revive",
      balanceAfter: balanceOf(updated, currency),
    });

    return {
      ok: true as const,
      balances: balancesOf(updated),
      balance: balanceOf(updated, currency),
      currency,
      cost,
    };
  });
}

export async function getRecentRuns(userId: string, limit = 5) {
  return db
    .select()
    .from(gameRuns)
    .where(eq(gameRuns.userId, userId))
    .orderBy(desc(gameRuns.createdAt))
    .limit(limit);
}

export async function getGemHistory(userId: string, limit = 12) {
  return db
    .select()
    .from(gemTransactions)
    .where(eq(gemTransactions.userId, userId))
    .orderBy(desc(gemTransactions.createdAt))
    .limit(limit);
}

export async function getPurchaseHistory(userId: string, limit = 20) {
  return db
    .select()
    .from(purchases)
    .where(eq(purchases.userId, userId))
    .orderBy(desc(purchases.createdAt))
    .limit(limit);
}

export async function getLeaderboard(limit = 20) {
  const bestScore = sql<number>`max(${gameRuns.score})`.mapWith(Number);
  return db
    .select({
      userId: gameRuns.userId,
      name: user.name,
      score: bestScore,
      bestWave: sql<number>`max(${gameRuns.wave})`.mapWith(Number),
    })
    .from(gameRuns)
    .innerJoin(user, eq(user.id, gameRuns.userId))
    .groupBy(gameRuns.userId, user.name)
    .orderBy(desc(bestScore))
    .limit(limit);
}

export async function getUserRank(userId: string, score: number): Promise<number> {
  if (score <= 0) return 0;
  const result = await db.execute<{ count: number }>(sql`
    select count(*)::int as count from (
      select user_id, max(score) as best from ${gameRuns} group by user_id
    ) ranked where best > ${score}
  `);
  return Number(result.rows[0]?.count ?? 0) + 1;
}
