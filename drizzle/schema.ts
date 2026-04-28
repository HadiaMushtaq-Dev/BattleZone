import {
  int,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  varchar,
  float,
  boolean,
  json,
} from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export const playerStats = mysqlTable("player_stats", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  totalKills: int("totalKills").default(0).notNull(),
  totalDeaths: int("totalDeaths").default(0).notNull(),
  totalWins: int("totalWins").default(0).notNull(),
  totalMatches: int("totalMatches").default(0).notNull(),
  totalDamageDealt: float("totalDamageDealt").default(0).notNull(),
  totalDamageTaken: float("totalDamageTaken").default(0).notNull(),
  totalDistanceTraveled: float("totalDistanceTraveled").default(0).notNull(),
  longestKill: float("longestKill").default(0).notNull(),
  highestKillsInMatch: int("highestKillsInMatch").default(0).notNull(),
  level: int("level").default(1).notNull(),
  xp: int("xp").default(0).notNull(),
  rank: varchar("rank", { length: 32 }).default("Bronze").notNull(),
  rankPoints: int("rankPoints").default(0).notNull(),
  headshotKills: int("headshotKills").default(0).notNull(),
  survivalTime: int("survivalTime").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const matches = mysqlTable("matches", {
  id: int("id").autoincrement().primaryKey(),
  matchId: varchar("matchId", { length: 64 }).notNull().unique(),
  status: mysqlEnum("status", ["waiting", "starting", "active", "ended"]).default("waiting").notNull(),
  mode: mysqlEnum("mode", ["solo", "duo", "squad", "bot_training"]).default("solo").notNull(),
  maxPlayers: int("maxPlayers").default(100).notNull(),
  currentPlayers: int("currentPlayers").default(0).notNull(),
  winnerId: int("winnerId"),
  winnerName: varchar("winnerName", { length: 128 }),
  mapSeed: int("mapSeed").default(0).notNull(),
  duration: int("duration").default(0),
  startedAt: timestamp("startedAt"),
  endedAt: timestamp("endedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const matchPlayers = mysqlTable("match_players", {
  id: int("id").autoincrement().primaryKey(),
  matchId: varchar("matchId", { length: 64 }).notNull(),
  userId: int("userId"),
  playerName: varchar("playerName", { length: 128 }).notNull(),
  isBot: boolean("isBot").default(false).notNull(),
  placement: int("placement"),
  kills: int("kills").default(0).notNull(),
  damageDealt: float("damageDealt").default(0).notNull(),
  damageTaken: float("damageTaken").default(0).notNull(),
  headshotKills: int("headshotKills").default(0).notNull(),
  survivalTimeSeconds: int("survivalTimeSeconds").default(0).notNull(),
  distanceTraveled: float("distanceTraveled").default(0).notNull(),
  longestKill: float("longestKill").default(0).notNull(),
  weaponsUsed: text("weaponsUsed"),
  xpEarned: int("xpEarned").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const playerLoadouts = mysqlTable("player_loadouts", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().unique(),
  primaryWeapon: varchar("primaryWeapon", { length: 64 }).default("AR_M416"),
  secondaryWeapon: varchar("secondaryWeapon", { length: 64 }).default("PISTOL_P18C"),
  characterSkin: varchar("characterSkin", { length: 64 }).default("default"),
  helmetLevel: int("helmetLevel").default(0).notNull(),
  vestLevel: int("vestLevel").default(0).notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const achievements = mysqlTable("achievements", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  achievementId: varchar("achievementId", { length: 64 }).notNull(),
  achievementName: varchar("achievementName", { length: 128 }).notNull(),
  unlockedAt: timestamp("unlockedAt").defaultNow().notNull(),
});

export const matchAnalysis = mysqlTable("match_analysis", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  matchId: varchar("matchId", { length: 64 }).notNull(),
  llmAnalysis: text("llmAnalysis"),
  tacticalTips: text("tacticalTips"),
  performanceScore: float("performanceScore").default(0),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type PlayerStats = typeof playerStats.$inferSelect;
export type Match = typeof matches.$inferSelect;
export type MatchPlayer = typeof matchPlayers.$inferSelect;
export type PlayerLoadout = typeof playerLoadouts.$inferSelect;
