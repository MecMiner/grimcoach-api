import { z } from 'zod';
import {
  DEVICE_PLATFORMS,
  DIFFICULTY_LEVELS,
  normalizeDifficultyLevel,
  normalizeEmotion,
} from '../config/constants.js';

export const mascotConfigSchema = z.object({
  bodyKey: z.string().trim().min(1).max(64).optional(),
  eyeKey: z.string().trim().min(1).max(64).optional(),
  mouthKey: z.string().trim().min(1).max(64).optional(),
  armKey: z.string().trim().min(1).max(64).optional(),
  legKey: z.string().trim().min(1).max(64).optional(),
  detailKey: z.string().trim().min(1).max(64).optional(),
});

export const createProfileSchema = z.object({
  name: z.string().trim().min(2, 'Nome da criança é obrigatório.').max(100),
  nickname: z.string().trim().max(60).optional(),
  birthDate: z.string().trim().max(20).optional().default(''),
  avatarIcon: z.string().trim().max(16).optional().default('🦁'),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  nickname: z.string().trim().min(1).max(60).optional(),
  birthDate: z.string().trim().max(20).optional(),
  avatarIcon: z.string().trim().max(16).optional(),
  currentConfig: mascotConfigSchema.optional(),
  hasCustomizedMascot: z.boolean().optional(),
  phase10UnlockedByServer: z.boolean().optional(),
});

export const linkProfileSchema = z.object({
  accessCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^GRIM-[A-Z0-9]{4,8}$/, 'Código de vínculo inválido. Use o formato GRIM-XXXX.'),
});

export const purchaseSchema = z.object({
  clientEventId: z.string().trim().min(3).max(128).optional(),
  itemId: z.string().trim().min(1, 'itemId é obrigatório.').max(100),
  pricePaid: z.number().min(0).optional(),
  purchasedAt: z.string().datetime({ offset: true }).optional(),
});

const recognitionTrialSchema = z.object({
  trialNumber: z.number().int().min(1),
  taskType: z.enum(['compare', 'identify', 'impostor', 'video_identify', 'video_compare']).optional(),
  assetIds: z.array(z.string()).optional(),
  videoAssetId: z.string().nullable().optional(),
  videoReplaysCount: z.number().int().min(0).optional(),
  targetEmotion: z.string().transform((v) => (v === 'equal' || v === 'different' ? v : normalizeEmotion(v))),
  selectedEmotion: z.string().transform((v) => (v === 'equal' || v === 'different' ? v : normalizeEmotion(v))),
  options: z.array(z.string()).default([]),
  isCorrect: z.boolean(),
  reactionTimeMs: z.number().min(0),
});

const productionTrialSchema = z.object({
  trialNumber: z.number().int().min(1),
  taskType: z.enum(['camera_imitate', 'video_imitate']).optional(),
  videoAssetId: z.string().nullable().optional(),
  targetEmotion: z.string().min(1),
  success: z.boolean(),
  skipped: z.boolean().default(false),
  reactionTimeMs: z.number().min(0),
  peakConfidence: z.number().min(0).max(1.5),
});

export const assessmentSchema = z.object({
  clientEventId: z.string().trim().min(3).max(128).optional(),
  profileId: z.string().trim().optional(),
  protocolVersion: z.number().int().min(1).default(2),
  mode: z.enum(['pre_test', 'post_test']),
  startedAt: z.string().datetime({ offset: true }),
  finishedAt: z.string().datetime({ offset: true }),
  totalDurationSeconds: z.number().min(0),
  recognitionHits: z.number().int().min(0),
  recognitionTotal: z.number().int().min(0),
  recognitionAccuracyPct: z.number().min(0).max(100),
  avgRecognitionTimeMs: z.number().min(0),
  productionHits: z.number().int().min(0),
  productionTotal: z.number().int().min(0),
  productionAccuracyPct: z.number().min(0).max(100),
  avgProductionTimeMs: z.number().min(0),
  overallAccuracyPct: z.number().min(0).max(100),
  recognitionTrials: z.array(recognitionTrialSchema).default([]),
  productionTrials: z.array(productionTrialSchema).default([]),
});

export const sessionSchema = z.object({
  clientEventId: z.string().trim().min(3).max(128).optional(),
  profileId: z.string().trim().optional(),
  phaseId: z.number().int().min(1).max(9),
  phaseKey: z.string().trim().min(2).max(64),
  level: z
    .string()
    .transform((v) => normalizeDifficultyLevel(v))
    .refine((v) => (DIFFICULTY_LEVELS as readonly string[]).includes(v), 'Nível inválido.'),
  devicePlatform: z.enum(DEVICE_PLATFORMS).default('android'),
  startedAt: z.string().datetime({ offset: true }),
  finishedAt: z.string().datetime({ offset: true }),
  totalTimeSeconds: z.number().min(0),
  totalHits: z.number().int().min(0),
  totalErrors: z.number().int().min(0),
  accuracyPercentage: z.number().min(0).max(100),
  averageReactionTimeSeconds: z.number().min(0).default(0),
  pointsEarned: z.number().int().min(0),
  starsEarned: z.number().int().min(0),
  starsRating: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  rounds: z.array(z.record(z.string(), z.unknown())).default([]),
});

export const profileIdParamsSchema = z.object({
  profileId: z.string().trim().min(2).max(128),
});
