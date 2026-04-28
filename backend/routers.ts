import { z } from "zod";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { invokeLLM } from "./_core/llm";
import { transcribeAudio } from "./_core/voiceTranscription";
import {
  getPlayerStats,
  getLeaderboard,
  getMatchHistory,
  getPlayerLoadout,
  updatePlayerLoadout,
  getUserAchievements,
  getMatchAnalysis,
  saveMatchAnalysis,
  getUserByOpenId,
} from "./db";

export const appRouter = router({
  system: systemRouter,

  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  player: router({
    getStats: protectedProcedure.query(async ({ ctx }) => {
      const stats = await getPlayerStats(ctx.user.id);
      return stats;
    }),

    getProfile: protectedProcedure.query(async ({ ctx }) => {
      const stats = await getPlayerStats(ctx.user.id);
      const loadout = await getPlayerLoadout(ctx.user.id);
      const achievements = await getUserAchievements(ctx.user.id);
      return {
        user: ctx.user,
        stats,
        loadout,
        achievements,
      };
    }),

    getMatchHistory: protectedProcedure
      .input(z.object({ limit: z.number().min(1).max(50).default(10) }))
      .query(async ({ ctx, input }) => {
        return getMatchHistory(ctx.user.id, input.limit);
      }),

    updateLoadout: protectedProcedure
      .input(z.object({
        primaryWeapon: z.string().optional(),
        secondaryWeapon: z.string().optional(),
        characterSkin: z.string().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        await updatePlayerLoadout(ctx.user.id, input);
        return { success: true };
      }),
  }),

  leaderboard: router({
    getTop: publicProcedure
      .input(z.object({ limit: z.number().min(1).max(100).default(50) }))
      .query(async ({ input }) => {
        return getLeaderboard(input.limit);
      }),
  }),

  assistant: router({
    getTacticalTip: protectedProcedure
      .input(z.object({
        matchContext: z.object({
          health: z.number(),
          armor: z.number(),
          kills: z.number(),
          aliveCount: z.number(),
          zonePhase: z.number(),
          nearestEnemy: z.number().optional(),
          equippedWeapon: z.string().optional(),
          ammo: z.number().optional(),
        }),
      }))
      .mutation(async ({ ctx, input }) => {
        const stats = await getPlayerStats(ctx.user.id);
        const { matchContext } = input;

        const prompt = `You are a tactical AI assistant for a battle royale game. The player ${ctx.user.name} needs real-time tactical advice.

Current match state:
- Health: ${matchContext.health}/100
- Armor: ${matchContext.armor}
- Kills this match: ${matchContext.kills}
- Players alive: ${matchContext.aliveCount}
- Zone phase: ${matchContext.zonePhase}/7
- Nearest enemy: ${matchContext.nearestEnemy ? `${matchContext.nearestEnemy}m away` : "unknown"}
- Weapon: ${matchContext.equippedWeapon || "none"}
- Ammo: ${matchContext.ammo ?? "unknown"}

Player career stats:
- Total matches: ${stats?.totalMatches ?? 0}
- Win rate: ${stats?.totalMatches ? ((stats.totalWins / stats.totalMatches) * 100).toFixed(1) : 0}%
- K/D ratio: ${stats?.totalDeaths ? (stats.totalKills / stats.totalDeaths).toFixed(2) : stats?.totalKills ?? 0}
- Avg damage: ${stats?.totalMatches ? Math.floor((stats.totalDamageDealt ?? 0) / stats.totalMatches) : 0}

Give ONE short, specific, actionable tactical tip (max 2 sentences). Be direct and urgent. Focus on survival.`;

        const response = await invokeLLM({
          messages: [
            { role: "system", content: "You are a concise battle royale tactical AI. Give brief, actionable advice." },
            { role: "user", content: prompt },
          ],
        });

        return {
          tip: response.choices[0]?.message?.content || "Stay in cover and watch the zone.",
        };
      }),

    getPostMatchAnalysis: protectedProcedure
      .input(z.object({
        matchId: z.string(),
        matchStats: z.object({
          placement: z.number(),
          kills: z.number(),
          damageDealt: z.number(),
          headshotKills: z.number(),
          survivalTimeSeconds: z.number(),
          distanceTraveled: z.number(),
          longestKill: z.number(),
          weaponsUsed: z.array(z.string()),
        }),
      }))
      .mutation(async ({ ctx, input }) => {
        const existing = await getMatchAnalysis(ctx.user.id, input.matchId);
        if (existing) {
          return {
            analysis: existing.llmAnalysis || "",
            tips: JSON.parse(existing.tacticalTips || "[]"),
            performanceScore: existing.performanceScore || 0,
          };
        }

        const stats = await getPlayerStats(ctx.user.id);
        const { matchStats } = input;

        const performanceScore = Math.min(100, Math.round(
          (matchStats.kills * 10) +
          (matchStats.damageDealt / 10) +
          (matchStats.headshotKills * 5) +
          (matchStats.survivalTimeSeconds / 60 * 2) +
          (matchStats.placement === 1 ? 30 : Math.max(0, 20 - matchStats.placement))
        ));

        const prompt = `Analyze this battle royale match performance for player ${ctx.user.name}:

Match Results:
- Placement: #${matchStats.placement}
- Kills: ${matchStats.kills}
- Damage dealt: ${matchStats.damageDealt.toFixed(0)}
- Headshot kills: ${matchStats.headshotKills}
- Survival time: ${Math.floor(matchStats.survivalTimeSeconds / 60)}m ${matchStats.survivalTimeSeconds % 60}s
- Longest kill: ${matchStats.longestKill.toFixed(0)}m
- Weapons used: ${matchStats.weaponsUsed.join(", ")}
- Performance score: ${performanceScore}/100

Career context:
- Win rate: ${stats?.totalMatches ? ((stats.totalWins / stats.totalMatches) * 100).toFixed(1) : 0}%
- K/D: ${stats?.totalDeaths ? (stats.totalKills / stats.totalDeaths).toFixed(2) : stats?.totalKills ?? 0}
- Level: ${stats?.level ?? 1}

Provide:
1. A 3-4 sentence personalized analysis of this match performance
2. 3 specific improvement tips based on weaknesses shown
3. One thing they did well

Be specific, encouraging but honest. Reference their actual stats.`;

        const response = await invokeLLM({
          messages: [
            { role: "system", content: "You are an expert battle royale coach providing personalized post-match analysis." },
            { role: "user", content: prompt },
          ],
        });

        const rawContent = response.choices[0]?.message?.content;
        const analysis = typeof rawContent === 'string' ? rawContent : "Good match! Keep practicing.";
        const tips = [
          "Focus on positioning before engaging enemies",
          "Practice headshots in bot training mode",
          "Always loot armor early in the match",
        ];

        await saveMatchAnalysis({
          userId: ctx.user.id,
          matchId: input.matchId,
          llmAnalysis: analysis,
          tacticalTips: tips,
          performanceScore,
        });

        return { analysis, tips, performanceScore };
      }),
  }),

  voice: router({
    transcribe: protectedProcedure
      .input(z.object({
        audioUrl: z.string().url(),
        language: z.string().default("en"),
      }))
      .mutation(async ({ input }) => {
        const result = await transcribeAudio({
          audioUrl: input.audioUrl,
          language: input.language,
        });
        const text = 'text' in result ? result.text : '';
        const language = 'language' in result ? result.language : 'en';
        return { text, language };
      }),
  }),
});

export type AppRouter = typeof appRouter;
