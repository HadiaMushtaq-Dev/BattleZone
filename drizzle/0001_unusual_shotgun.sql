CREATE TABLE `achievements` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`achievementId` varchar(64) NOT NULL,
	`achievementName` varchar(128) NOT NULL,
	`unlockedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `achievements_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `match_analysis` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`matchId` varchar(64) NOT NULL,
	`llmAnalysis` text,
	`tacticalTips` json DEFAULT ('[]'),
	`performanceScore` float DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `match_analysis_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `match_players` (
	`id` int AUTO_INCREMENT NOT NULL,
	`matchId` varchar(64) NOT NULL,
	`userId` int,
	`playerName` varchar(128) NOT NULL,
	`isBot` boolean NOT NULL DEFAULT false,
	`placement` int,
	`kills` int NOT NULL DEFAULT 0,
	`damageDealt` float NOT NULL DEFAULT 0,
	`damageTaken` float NOT NULL DEFAULT 0,
	`headshotKills` int NOT NULL DEFAULT 0,
	`survivalTimeSeconds` int NOT NULL DEFAULT 0,
	`distanceTraveled` float NOT NULL DEFAULT 0,
	`longestKill` float NOT NULL DEFAULT 0,
	`weaponsUsed` json DEFAULT ('[]'),
	`xpEarned` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `match_players_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `matches` (
	`id` int AUTO_INCREMENT NOT NULL,
	`matchId` varchar(64) NOT NULL,
	`status` enum('waiting','starting','active','ended') NOT NULL DEFAULT 'waiting',
	`mode` enum('solo','duo','squad','bot_training') NOT NULL DEFAULT 'solo',
	`maxPlayers` int NOT NULL DEFAULT 100,
	`currentPlayers` int NOT NULL DEFAULT 0,
	`winnerId` int,
	`winnerName` varchar(128),
	`mapSeed` int NOT NULL DEFAULT 0,
	`duration` int DEFAULT 0,
	`startedAt` timestamp,
	`endedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `matches_id` PRIMARY KEY(`id`),
	CONSTRAINT `matches_matchId_unique` UNIQUE(`matchId`)
);
--> statement-breakpoint
CREATE TABLE `player_loadouts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`primaryWeapon` varchar(64) DEFAULT 'AR_M416',
	`secondaryWeapon` varchar(64) DEFAULT 'PISTOL_P18C',
	`characterSkin` varchar(64) DEFAULT 'default',
	`helmetLevel` int NOT NULL DEFAULT 0,
	`vestLevel` int NOT NULL DEFAULT 0,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `player_loadouts_id` PRIMARY KEY(`id`),
	CONSTRAINT `player_loadouts_userId_unique` UNIQUE(`userId`)
);
--> statement-breakpoint
CREATE TABLE `player_stats` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`totalKills` int NOT NULL DEFAULT 0,
	`totalDeaths` int NOT NULL DEFAULT 0,
	`totalWins` int NOT NULL DEFAULT 0,
	`totalMatches` int NOT NULL DEFAULT 0,
	`totalDamageDealt` float NOT NULL DEFAULT 0,
	`totalDamageTaken` float NOT NULL DEFAULT 0,
	`totalDistanceTraveled` float NOT NULL DEFAULT 0,
	`longestKill` float NOT NULL DEFAULT 0,
	`highestKillsInMatch` int NOT NULL DEFAULT 0,
	`level` int NOT NULL DEFAULT 1,
	`xp` int NOT NULL DEFAULT 0,
	`rank` varchar(32) NOT NULL DEFAULT 'Bronze',
	`rankPoints` int NOT NULL DEFAULT 0,
	`headshotKills` int NOT NULL DEFAULT 0,
	`survivalTime` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `player_stats_id` PRIMARY KEY(`id`)
);
