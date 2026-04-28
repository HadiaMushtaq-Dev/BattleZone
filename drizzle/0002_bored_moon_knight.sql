ALTER TABLE `match_analysis` MODIFY COLUMN `tacticalTips` text DEFAULT ('[]');--> statement-breakpoint
ALTER TABLE `match_players` MODIFY COLUMN `weaponsUsed` text DEFAULT ('[]');