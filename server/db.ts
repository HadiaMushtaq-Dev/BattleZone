import { eq, desc, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  users,
  playerStats,
  matches,
  matchPlayers,
  playerLoadouts,
  achievements,
  matchAnalysis,
  type InsertUser,
  type PlayerStats,
  type Match,
  type MatchPlayer,
} from "../drizzle/schema";
import { ENV } from "./_core/env";

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) return;

  try {
    const values: InsertUser = { openId: user.openId };
    const updateSet: Record<string, unknown> = {};
    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];
    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };
    textFields.forEach(assignNullable);
    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = "admin";
      updateSet.role = "admin";
    }
    if (!values.lastSignedIn) values.lastSignedIn = new Date();
    if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();
    await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });

    // Ensure player stats exist
    const existingStats = await db.select().from(playerStats).where(eq(playerStats.userId, 0)).limit(1);
    const dbUser = await getUserByOpenId(user.openId);
    if (dbUser) {
      const stats = await db.select().from(playerStats).where(eq(playerStats.userId, dbUser.id)).limit(1);
      if (stats.length === 0) {
        await db.insert(playerStats).values({ userId: dbUser.id });
      }
      const loadout = await db.select().from(playerLoadouts).where(eq(playerLoadouts.userId, dbUser.id)).limit(1);
      if (loadout.length === 0) {
        await db.insert(playerLoadouts).values({ userId: dbUser.id });
      }
    }
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getPlayerStats(userId: number) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select().from(playerStats).where(eq(playerStats.userId, userId)).limit(1);
  return result.length > 0 ? result[0] : null;
}

export async function updatePlayerStats(
  userId: number,
  updates: Partial<PlayerStats>
) {
  const db = await getDb();
  if (!db) return;
  await db.update(playerStats).set(updates).where(eq(playerStats.userId, userId));
}

export async function getLeaderboard(limit = 50) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      userId: playerStats.userId,
      name: users.name,
      totalKills: playerStats.totalKills,
      totalWins: playerStats.totalWins,
      totalMatches: playerStats.totalMatches,
      level: playerStats.level,
      rank: playerStats.rank,
      rankPoints: playerStats.rankPoints,
      totalDamageDealt: playerStats.totalDamageDealt,
      highestKillsInMatch: playerStats.highestKillsInMatch,
    })
    .from(playerStats)
    .leftJoin(users, eq(playerStats.userId, users.id))
    .orderBy(desc(playerStats.rankPoints))
    .limit(limit);
}

export async function createMatch(matchData: {
  matchId: string;
  mode: "solo" | "duo" | "squad" | "bot_training";
  maxPlayers: number;
  mapSeed: number;
}) {
  const db = await getDb();
  if (!db) return;
  await db.insert(matches).values({
    matchId: matchData.matchId,
    mode: matchData.mode,
    maxPlayers: matchData.maxPlayers,
    mapSeed: matchData.mapSeed,
    status: "waiting",
  });
}

export async function updateMatch(matchId: string, updates: Partial<Match>) {
  const db = await getDb();
  if (!db) return;
  await db.update(matches).set(updates).where(eq(matches.matchId, matchId));
}

export async function getMatch(matchId: string) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select().from(matches).where(eq(matches.matchId, matchId)).limit(1);
  return result.length > 0 ? result[0] : null;
}

export async function addMatchPlayer(data: {
  matchId: string;
  userId?: number;
  playerName: string;
  isBot: boolean;
}) {
  const db = await getDb();
  if (!db) return;
  await db.insert(matchPlayers).values({
    matchId: data.matchId,
    userId: data.userId,
    playerName: data.playerName,
    isBot: data.isBot,
  });
}

export async function updateMatchPlayer(
  matchId: string,
  playerName: string,
  updates: Partial<MatchPlayer>
) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(matchPlayers)
    .set(updates)
    .where(sql`${matchPlayers.matchId} = ${matchId} AND ${matchPlayers.playerName} = ${playerName}`);
}

export async function getMatchHistory(userId: number, limit = 10) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(matchPlayers)
    .where(eq(matchPlayers.userId, userId))
    .orderBy(desc(matchPlayers.createdAt))
    .limit(limit);
}

export async function getPlayerLoadout(userId: number) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select().from(playerLoadouts).where(eq(playerLoadouts.userId, userId)).limit(1);
  return result.length > 0 ? result[0] : null;
}

export async function updatePlayerLoadout(
  userId: number,
  updates: { primaryWeapon?: string; secondaryWeapon?: string; characterSkin?: string }
) {
  const db = await getDb();
  if (!db) return;
  await db.update(playerLoadouts).set(updates).where(eq(playerLoadouts.userId, userId));
}

export async function saveMatchAnalysis(data: {
  userId: number;
  matchId: string;
  llmAnalysis: string;
  tacticalTips: string[];
  performanceScore: number;
}) {
  const db = await getDb();
  if (!db) return;
  await db.insert(matchAnalysis).values({
    userId: data.userId,
    matchId: data.matchId,
    llmAnalysis: data.llmAnalysis,
    tacticalTips: JSON.stringify(data.tacticalTips),
    performanceScore: data.performanceScore,
  });
}

export async function getMatchAnalysis(userId: number, matchId: string) {
  const db = await getDb();
  if (!db) return null;
  const result = await db
    .select()
    .from(matchAnalysis)
    .where(sql`${matchAnalysis.userId} = ${userId} AND ${matchAnalysis.matchId} = ${matchId}`)
    .limit(1);
  return result.length > 0 ? result[0] : null;
}

export async function unlockAchievement(userId: number, achievementId: string, achievementName: string) {
  const db = await getDb();
  if (!db) return;
  try {
    await db.insert(achievements).values({ userId, achievementId, achievementName });
  } catch {
    // Already unlocked
  }
}

export async function getUserAchievements(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(achievements).where(eq(achievements.userId, userId));
}

export async function finalizeMatch(matchId: string, results: Array<{
  playerName: string;
  userId?: number;
  placement: number;
  kills: number;
  damageDealt: number;
  damageTaken: number;
  headshotKills: number;
  survivalTimeSeconds: number;
  distanceTraveled: number;
  longestKill: number;
  weaponsUsed: string[];
}>) {
  const db = await getDb();
  if (!db) return;
  const xpTable = [500, 400, 300, 250, 200, 150, 100, 75, 50, 25];
  for (const result of results) {
    const xpEarned = (xpTable[result.placement - 1] || 10) + result.kills * 50 + Math.floor(result.damageDealt / 10);
    await db.update(matchPlayers).set({
      placement: result.placement,
      kills: result.kills,
      damageDealt: result.damageDealt,
      damageTaken: result.damageTaken,
      headshotKills: result.headshotKills,
      survivalTimeSeconds: result.survivalTimeSeconds,
      distanceTraveled: result.distanceTraveled,
      longestKill: result.longestKill,
      weaponsUsed: JSON.stringify(result.weaponsUsed),
      xpEarned,
    }).where(sql`${matchPlayers.matchId} = ${matchId} AND ${matchPlayers.playerName} = ${result.playerName}`);

    if (result.userId) {
      const stats = await getPlayerStats(result.userId);
      if (stats) {
        const newXp = stats.xp + xpEarned;
        const newLevel = Math.floor(newXp / 1000) + 1;
        const newRankPoints = stats.rankPoints + (result.placement === 1 ? 50 : Math.max(0, 20 - result.placement));
        const newRank = getRankFromPoints(newRankPoints);
        await updatePlayerStats(result.userId, {
          totalKills: stats.totalKills + result.kills,
          totalDeaths: stats.totalDeaths + (result.placement !== 1 ? 1 : 0),
          totalWins: stats.totalWins + (result.placement === 1 ? 1 : 0),
          totalMatches: stats.totalMatches + 1,
          totalDamageDealt: stats.totalDamageDealt + result.damageDealt,
          totalDamageTaken: stats.totalDamageTaken + result.damageTaken,
          totalDistanceTraveled: stats.totalDistanceTraveled + result.distanceTraveled,
          longestKill: Math.max(stats.longestKill, result.longestKill),
          highestKillsInMatch: Math.max(stats.highestKillsInMatch, result.kills),
          headshotKills: stats.headshotKills + result.headshotKills,
          survivalTime: stats.survivalTime + result.survivalTimeSeconds,
          xp: newXp,
          level: newLevel,
          rank: newRank,
          rankPoints: newRankPoints,
        });
      }
    }
  }
}

function getRankFromPoints(points: number): string {
  if (points >= 2000) return "Conqueror";
  if (points >= 1500) return "Ace";
  if (points >= 1000) return "Diamond";
  if (points >= 700) return "Platinum";
  if (points >= 400) return "Gold";
  if (points >= 200) return "Silver";
  return "Bronze";
}
