import { z } from 'zod';
import {
  CANONICAL_EMOTIONS,
  DIFFICULTY_LEVELS,
  normalizeDifficultyLevel,
  normalizeEmotion,
} from '../config/constants.js';

export const manifestQuerySchema = z.object({
  currentVersion: z.coerce.number().int().min(0).optional(),
});

export const expressionsQuerySchema = z.object({
  version: z.coerce.number().int().min(1).optional(),
  emotion: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? normalizeEmotion(v) : undefined))
    .refine(
      (v) => !v || (CANONICAL_EMOTIONS as readonly string[]).includes(v),
      'Emoção inválida. Use uma das 8 emoções canônicas.'
    ),
  level: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? normalizeDifficultyLevel(v) : undefined))
    .refine(
      (v) => !v || (DIFFICULTY_LEVELS as readonly string[]).includes(v),
      'Nível inválido. Use nivel1..nivel4 ou apice..minima.'
    ),
  targetUsage: z.enum(['game_phases', 'assessment']).optional(),
});

export const mediaPackQuerySchema = z.object({
  version: z.coerce.number().int().min(1).optional(),
});
