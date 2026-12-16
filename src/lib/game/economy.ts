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
  SHIP_BY_ID,
  UPGRADE_BY_ID,
  reviveCost,
  runGemReward,
  upgradeCost,
  type ShipId,
  type UpgradeId,
} from "./config";

function clampInt(value: unknown, min: number, max: number): number {
  const n = typeof value === "number" && Number.isFinite(value) ? Math.floor(value) : min;
  return Math.max(min, Math.min(max, n));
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
  balance: number;
  highScore: number;
  isNewHighScore: boolean;
  score: number;
  wave: number;
}

export async function recordRun(userId: string, input: RunStats): Promise<RunResult> {
  const durationMs = clampInt(input.durationMs, 0, 6 * 60 * 60 * 1000);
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

    const earned = runGemReward({
      score,
      wave,
      gemsCollected,
      gemBoostLevel: profile.upgrades.gemBoost ?? 0,
    });
    const isNewHighScore = score > profile.highScore;
    const highScore = Math.max(profile.highScore, score);

    const [updated] = await tx
      .update(profiles)
      .set({
        gems: sql`${profiles.gems} + ${earned}`,
        totalGemsEarned: sql`${profiles.totalGemsEarned} + ${earned}`,
        highScore,
        gamesPlayed: sql`${profiles.gamesPlayed} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(profiles.userId, userId))
      .returning();

    const [run] = await tx
      .insert(gameRuns)
      .values({ userId, score, wave, gemsEarned: earned, durationMs })
      .returning({ id: gameRuns.id });

    if (earned > 0) {
      await tx.insert(gemTransactions).values({
        userId,
        delta: earned,
        reason: `Run reward — wave ${wave}`,
        balanceAfter: updated.gems,
        reference: run.id,
      });
    }

    return {
      gemsEarned: earned,
      balance: updated.gems,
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
): Promise<EconomyResult<{ balance: number; level: number; cost: number }>> {
  const def = UPGRADE_BY_ID[upgradeId as UpgradeId];
  if (!def) return { ok: false, error: "Unknown upgrade." };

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
    if (profile.gems < cost) {
      return {
        ok: false as const,
        error: `You need ${cost - profile.gems} more gems for ${def.name}.`,
      };
    }

    const [updated] = await tx
      .update(profiles)
      .set({
        gems: profile.gems - cost,
        upgrades: { ...profile.upgrades, [upgradeId]: level + 1 },
        updatedAt: new Date(),
      })
      .where(eq(profiles.userId, userId))
      .returning();

    await tx.insert(gemTransactions).values({
      userId,
      delta: -cost,
      reason: `Upgrade — ${def.name} Lv ${level + 1}`,
      balanceAfter: updated.gems,
    });

    return { ok: true as const, balance: updated.gems, level: level + 1, cost };
  });
}

export async function buyShip(
  userId: string,
  shipId: string,
): Promise<EconomyResult<{ balance: number; cost: number }>> {
  const ship = SHIP_BY_ID[shipId as ShipId];
  if (!ship) return { ok: false, error: "Unknown ship." };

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
    if (profile.gems < ship.cost) {
      return {
        ok: false as const,
        error: `You need ${ship.cost - profile.gems} more gems for ${ship.name}.`,
      };
    }

    const [updated] = await tx
      .update(profiles)
      .set({
        gems: profile.gems - ship.cost,
        ownedShips: [...profile.ownedShips, ship.id],
        selectedShip: ship.id,
        updatedAt: new Date(),
      })
      .where(eq(profiles.userId, userId))
      .returning();

    await tx.insert(gemTransactions).values({
      userId,
      delta: -ship.cost,
      reason: `Ship unlocked — ${ship.name}`,
      balanceAfter: updated.gems,
    });

    return { ok: true as const, balance: updated.gems, cost: ship.cost };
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
): Promise<EconomyResult<{ balance: number; cost: number }>> {
  const cost = reviveCost(revives);
  await ensureProfile(userId);

  return db.transaction(async (tx) => {
    const [profile] = await tx
      .select()
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .for("update");
    if (!profile) return { ok: false as const, error: "Profile not found." };
    if (profile.gems < cost) {
      return {
        ok: false as const,
        error: `You need ${cost - profile.gems} more gems to revive.`,
      };
    }

    const [updated] = await tx
      .update(profiles)
      .set({ gems: profile.gems - cost, updatedAt: new Date() })
      .where(eq(profiles.userId, userId))
      .returning();

    await tx.insert(gemTransactions).values({
      userId,
      delta: -cost,
      reason: "In-run revive",
      balanceAfter: updated.gems,
    });

    return { ok: true as const, balance: updated.gems, cost };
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
