import { z } from 'zod';

export const weeklyRankingQuerySchema = z.object({
  weekKey: z
    .string()
    .trim()
    .regex(/^\d{4}-W\d{2}$/, 'weekKey deve seguir o padrão ISO YYYY-Www (ex.: 2026-W52).')
    .optional(),
  profileId: z.string().trim().max(128).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const submitWeeklyScoreSchema = z.object({
  profileId: z.string().trim().min(2).max(128),
  accessCode: z.string().trim().toUpperCase().max(32).optional(),
  nickname: z.string().trim().min(1).max(80),
  avatarIcon: z.string().trim().max(16).optional().default('🦁'),
  weeklyScore: z.number().int().min(0).max(1_000_000),
  totalScore: z.number().int().min(0).max(10_000_000).optional().default(0),
  playerLevel: z.number().int().min(1).max(10).optional().default(1),
  weekKey: z
    .string()
    .trim()
    .regex(/^\d{4}-W\d{2}$/, 'weekKey deve seguir o padrão ISO YYYY-Www.')
    .optional(),
});
