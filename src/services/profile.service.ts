import type { AuthenticatedUser } from '../@types/express.js';
import {
  calculatePlayerLevel,
  DEFAULT_MASCOT_CONFIG,
  DEFAULT_UNLOCKED_ITEMS,
  getIsoWeekKey,
  normalizeDifficultyLevel,
  normalizeEmotion,
} from '../config/constants.js';
import { buildDefaultShopItems } from '../data/defaultCatalog.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../errors/AppError.js';
import { AssessmentProtocolModel } from '../models/AssessmentProtocol.js';
import {
  ChildProfileModel,
  type IChildProfile,
  type MascotConfig,
} from '../models/ChildProfile.js';
import { ClinicalAssessmentModel } from '../models/ClinicalAssessment.js';
import { GameSessionModel } from '../models/GameSession.js';
import { ShopItemModel } from '../models/ShopItem.js';
import { SyncEventModel } from '../models/SyncEvent.js';
import { WeeklyRankingModel } from '../models/WeeklyRanking.js';
import { generateAccessCode, generatePrefixedId } from '../utils/crypto.js';
import { serializeLinkedProfileSummary } from './auth.service.js';

const EMOTION_ROUND_KEYS = [
  'emotion1',
  'emotion2',
  'targetEmotion',
  'selectedEmotion',
  'dominantEmotion',
  'impostorEmotion',
  'leftEmotion',
  'rightEmotion',
] as const;

export function normalizeRoundEmotions(round: Record<string, unknown>): Record<string, unknown> {
  const normalized: Record<string, unknown> = { ...round };

  for (const key of EMOTION_ROUND_KEYS) {
    if (typeof normalized[key] === 'string') {
      normalized[key] = normalizeEmotion(normalized[key] as string);
    }
  }

  if (Array.isArray(normalized.emotionsInRound)) {
    normalized.emotionsInRound = normalized.emotionsInRound.map((e) =>
      typeof e === 'string' ? normalizeEmotion(e) : e
    );
  }

  if (Array.isArray(normalized.optionsDisplayed)) {
    normalized.optionsDisplayed = normalized.optionsDisplayed.map((e) =>
      typeof e === 'string' ? normalizeEmotion(e) : e
    );
  }

  if (Array.isArray(normalized.pairsMade)) {
    normalized.pairsMade = normalized.pairsMade.map((pair) => {
      if (pair && typeof pair === 'object') {
        return normalizeRoundEmotions(pair as Record<string, unknown>);
      }
      return pair;
    });
  }

  return normalized;
}

export function serializeChildProfile(profile: IChildProfile) {
  return {
    schemaVersion: profile.schemaVersion ?? 1,
    id: profile.id,
    guardianId: profile.guardianId,
    name: profile.name,
    nickname: profile.nickname || profile.name,
    birthDate: profile.birthDate || '',
    accessCode: profile.accessCode,
    createdAt: profile.createdAt.toISOString(),
    updatedAt: profile.updatedAt.toISOString(),
    lastSyncedAt: profile.lastSyncedAt ? profile.lastSyncedAt.toISOString() : null,
    needsSync: false,
    avatarIcon: profile.avatarIcon || '🦁',

    stars: profile.stars ?? 0,
    score: profile.score ?? 0,
    weeklyScore: profile.weeklyScore ?? 0,
    weekKey: profile.weekKey || getIsoWeekKey(),
    playerLevel: profile.playerLevel ?? 1,

    unlockedItemIds: profile.unlockedItemIds ?? [...DEFAULT_UNLOCKED_ITEMS],
    currentConfig: {
      ...DEFAULT_MASCOT_CONFIG,
      ...(profile.currentConfig ?? {}),
    },

    totalSessionsPlayed: profile.totalSessionsPlayed ?? 0,
    playedPhaseIds: profile.playedPhaseIds ?? [],
    phaseStars: (profile.phaseStars as Record<string, number>) ?? {},
    claimedMissionIds: profile.claimedMissionIds ?? [],
    hasCustomizedMascot: Boolean(profile.hasCustomizedMascot),

    phase10Config: {
      unlockMinPoints: profile.phase10Config?.unlockMinPoints ?? 500,
      unlockMinDaysSincePreTest: profile.phase10Config?.unlockMinDaysSincePreTest ?? 14,
      unlockedByServer: Boolean(profile.phase10Config?.unlockedByServer),
    },

    preTestResult: profile.preTestResult ?? null,
    postTestResult: profile.postTestResult ?? null,
    sessionHistory: profile.sessionHistory ?? [],
  };
}

export function buildServerProfileSnapshot(profile: IChildProfile) {
  return {
    stars: profile.stars ?? 0,
    score: profile.score ?? 0,
    weeklyScore: profile.weeklyScore ?? 0,
    playerLevel: profile.playerLevel ?? 1,
    unlockedItemIds: profile.unlockedItemIds ?? [...DEFAULT_UNLOCKED_ITEMS],
    phase10UnlockedByServer: Boolean(profile.phase10Config?.unlockedByServer),
  };
}

export async function getAuthorizedProfile(
  profileId: string,
  user: AuthenticatedUser
): Promise<IChildProfile> {
  const profile = await ChildProfileModel.findOne({ id: profileId });
  if (!profile) {
    throw new NotFoundError('Perfil de criança não encontrado.', 'PROFILE_NOT_FOUND');
  }

  const isPrivileged = user.role === 'admin' || user.role === 'specialist';
  const isLinked =
    profile.guardianId === user.id ||
    (profile.linkedGuardianIds ?? []).includes(user.id);

  if (!isPrivileged && !isLinked) {
    throw new ForbiddenError('Você não tem permissão para acessar este perfil.');
  }

  return profile;
}

async function generateUniqueAccessCode(): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const code = generateAccessCode();
    const exists = await ChildProfileModel.exists({ accessCode: code });
    if (!exists) return code;
  }
  throw new ConflictError('Não foi possível gerar um código de vínculo único.');
}

export async function listProfilesForUser(user: AuthenticatedUser) {
  const query =
    user.role === 'admin' || user.role === 'specialist'
      ? {}
      : { $or: [{ guardianId: user.id }, { linkedGuardianIds: user.id }] };

  const profiles = await ChildProfileModel.find(query).sort({ createdAt: -1 });
  return profiles.map(serializeChildProfile);
}

export async function createChildProfile(
  user: AuthenticatedUser,
  input: {
    name: string;
    nickname?: string;
    birthDate?: string;
    avatarIcon?: string;
  }
) {
  const accessCode = await generateUniqueAccessCode();
  const profile = await ChildProfileModel.create({
    schemaVersion: 1,
    id: generatePrefixedId('child'),
    guardianId: user.id,
    linkedGuardianIds: [user.id],
    name: input.name,
    nickname: input.nickname?.trim() || input.name,
    birthDate: input.birthDate || '',
    accessCode,
    avatarIcon: input.avatarIcon || '🦁',
    weekKey: getIsoWeekKey(),
    unlockedItemIds: [...DEFAULT_UNLOCKED_ITEMS],
    currentConfig: { ...DEFAULT_MASCOT_CONFIG },
    lastSyncedAt: new Date(),
  });

  return serializeChildProfile(profile);
}

export async function linkChildProfileByCode(user: AuthenticatedUser, accessCode: string) {
  const normalizedCode = accessCode.trim().toUpperCase();
  const profile = await ChildProfileModel.findOne({ accessCode: normalizedCode });

  if (!profile) {
    throw new NotFoundError(
      `Nenhum perfil encontrado com o código ${normalizedCode}.`,
      'ACCESS_CODE_NOT_FOUND'
    );
  }

  const updated = await ChildProfileModel.findOneAndUpdate(
    { id: profile.id },
    { $addToSet: { linkedGuardianIds: user.id } },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw new NotFoundError('Perfil não encontrado.', 'PROFILE_NOT_FOUND');
  }

  return {
    linked: true,
    summary: serializeLinkedProfileSummary(updated),
    profile: serializeChildProfile(updated),
  };
}

export async function updateChildProfile(
  profileId: string,
  user: AuthenticatedUser,
  input: {
    name?: string;
    nickname?: string;
    birthDate?: string;
    avatarIcon?: string;
    currentConfig?: Partial<MascotConfig>;
    hasCustomizedMascot?: boolean;
    phase10UnlockedByServer?: boolean;
  }
) {
  const profile = await getAuthorizedProfile(profileId, user);
  const updateSet: Record<string, unknown> = {
    lastSyncedAt: new Date(),
  };

  if (input.name !== undefined) updateSet.name = input.name;
  if (input.nickname !== undefined) updateSet.nickname = input.nickname;
  if (input.birthDate !== undefined) updateSet.birthDate = input.birthDate;
  if (input.avatarIcon !== undefined) updateSet.avatarIcon = input.avatarIcon;

  if (input.currentConfig) {
    updateSet.currentConfig = {
      ...DEFAULT_MASCOT_CONFIG,
      ...(profile.currentConfig ?? {}),
      ...input.currentConfig,
    };
    updateSet.hasCustomizedMascot = true;
  }

  if (input.hasCustomizedMascot !== undefined) {
    updateSet.hasCustomizedMascot = input.hasCustomizedMascot;
  }

  if (input.phase10UnlockedByServer !== undefined) {
    if (user.role !== 'specialist' && user.role !== 'admin') {
      throw new ForbiddenError(
        'Apenas especialistas ou administradores podem alterar o desbloqueio remoto da Fase 10.'
      );
    }
    updateSet['phase10Config.unlockedByServer'] = input.phase10UnlockedByServer;
  }

  const updated = await ChildProfileModel.findOneAndUpdate(
    { id: profileId },
    { $set: updateSet },
    { returnDocument: 'after' }
  );

  return serializeChildProfile(updated ?? profile);
}

async function resolveShopItem(itemId: string) {
  const dbItem = await ShopItemModel.findOne({ id: itemId }).lean();
  if (dbItem) return dbItem;

  const fallback = buildDefaultShopItems().find((item) => item.id === itemId);
  return fallback ?? null;
}

export async function purchaseShopItem(
  profile: IChildProfile,
  input: {
    clientEventId?: string;
    itemId: string;
    pricePaid?: number;
    purchasedAt?: string;
    deviceId?: string;
  }
): Promise<{
  duplicate: boolean;
  itemId: string;
  priceCharged: number;
  profile: IChildProfile;
}> {
  const eventId = input.clientEventId || generatePrefixedId('evt_buy');

  if (input.clientEventId) {
    const existingEvent = await SyncEventModel.findOne({ clientEventId: input.clientEventId }).lean();
    if (existingEvent) {
      const fresh = (await ChildProfileModel.findOne({ id: profile.id })) ?? profile;
      return {
        duplicate: true,
        itemId: input.itemId,
        priceCharged: 0,
        profile: fresh,
      };
    }
  }

  const item = await resolveShopItem(input.itemId);
  if (!item || !item.active) {
    throw new NotFoundError(`Item '${input.itemId}' não encontrado ou inativo na loja.`, 'SHOP_ITEM_NOT_FOUND');
  }

  // Se o item já está desbloqueado, registra idempotência sem cobrar novamente
  if (profile.unlockedItemIds.includes(item.id)) {
    await SyncEventModel.updateOne(
      { clientEventId: eventId },
      {
        $setOnInsert: {
          clientEventId: eventId,
          profileId: profile.id,
          deviceId: input.deviceId ?? '',
          type: 'SHOP_PURCHASE',
          status: 'processed',
          occurredAt: input.purchasedAt ? new Date(input.purchasedAt) : new Date(),
          processedAt: new Date(),
          payload: { itemId: item.id, pricePaid: 0, alreadyUnlocked: true },
        },
      },
      { upsert: true }
    );
    return {
      duplicate: false,
      itemId: item.id,
      priceCharged: 0,
      profile,
    };
  }

  if ((profile.playerLevel ?? 1) < item.levelRequired) {
    throw new BadRequestError(
      `Nível insuficiente para desbloquear '${item.name}'. Nível necessário: ${item.levelRequired}.`,
      undefined,
      'LEVEL_REQUIREMENT_NOT_MET'
    );
  }

  // Atualização atômica protegida contra concorrência (double-spend)
  const updated = await ChildProfileModel.findOneAndUpdate(
    {
      id: profile.id,
      stars: { $gte: item.price },
      unlockedItemIds: { $ne: item.id },
    },
    {
      $inc: { stars: -item.price },
      $addToSet: { unlockedItemIds: item.id },
      $set: { lastSyncedAt: new Date() },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw new ConflictError(
      `Saldo de estrelas insuficiente para comprar '${item.name}' (preço: ${item.price} estrelas).`,
      undefined,
      'INSUFFICIENT_STARS'
    );
  }

  await SyncEventModel.create({
    clientEventId: eventId,
    profileId: profile.id,
    deviceId: input.deviceId ?? '',
    type: 'SHOP_PURCHASE',
    status: 'processed',
    occurredAt: input.purchasedAt ? new Date(input.purchasedAt) : new Date(),
    processedAt: new Date(),
    payload: { itemId: item.id, pricePaid: item.price },
  });

  return {
    duplicate: false,
    itemId: item.id,
    priceCharged: item.price,
    profile: updated,
  };
}

export async function evaluatePhase10Eligibility(profile: IChildProfile): Promise<boolean> {
  if (profile.phase10Config?.unlockedByServer) {
    return true;
  }

  const activeProtocol = await AssessmentProtocolModel.findOne({ active: true })
    .sort({ protocolVersion: -1 })
    .lean();

  const minPoints =
    profile.phase10Config?.unlockMinPoints ??
    activeProtocol?.phase10UnlockRules?.minPoints ??
    500;
  const minDays =
    profile.phase10Config?.unlockMinDaysSincePreTest ??
    activeProtocol?.phase10UnlockRules?.minDaysAfterPreTest ??
    14;
  const minSessions = activeProtocol?.phase10UnlockRules?.minSessionsPlayed ?? 10;

  const hasEnoughPoints = (profile.score ?? 0) >= minPoints;
  const hasEnoughSessions = (profile.totalSessionsPlayed ?? 0) >= minSessions;

  let daysSincePreTest = 0;
  const preFinishedAt = (profile.preTestResult as { finishedAt?: string } | null)?.finishedAt;
  if (preFinishedAt) {
    const preDate = new Date(preFinishedAt);
    if (!Number.isNaN(preDate.getTime())) {
      daysSincePreTest = (Date.now() - preDate.getTime()) / 86_400_000;
    }
  }

  return Boolean(preFinishedAt && hasEnoughPoints && hasEnoughSessions && daysSincePreTest >= minDays);
}

export async function recordClinicalAssessment(
  profile: IChildProfile,
  input: {
    clientEventId?: string;
    protocolVersion: number;
    mode: 'pre_test' | 'post_test';
    startedAt: string;
    finishedAt: string;
    totalDurationSeconds: number;
    recognitionHits: number;
    recognitionTotal: number;
    recognitionAccuracyPct: number;
    avgRecognitionTimeMs: number;
    productionHits: number;
    productionTotal: number;
    productionAccuracyPct: number;
    avgProductionTimeMs: number;
    overallAccuracyPct: number;
    recognitionTrials: Record<string, unknown>[];
    productionTrials: Record<string, unknown>[];
    deviceId?: string;
  }
) {
  const clientEventId = input.clientEventId || generatePrefixedId(`evt_assess_${input.mode}`);

  const existing = await ClinicalAssessmentModel.findOne({ clientEventId }).lean();
  if (existing) {
    const fresh = (await ChildProfileModel.findOne({ id: profile.id })) ?? profile;
    return { duplicate: true, assessment: existing, profile: fresh };
  }

  const assessmentDoc = await ClinicalAssessmentModel.create({
    clientEventId,
    profileId: profile.id,
    protocolVersion: input.protocolVersion,
    mode: input.mode,
    startedAt: new Date(input.startedAt),
    finishedAt: new Date(input.finishedAt),
    totalDurationSeconds: input.totalDurationSeconds,
    recognitionHits: input.recognitionHits,
    recognitionTotal: input.recognitionTotal,
    recognitionAccuracyPct: input.recognitionAccuracyPct,
    avgRecognitionTimeMs: input.avgRecognitionTimeMs,
    productionHits: input.productionHits,
    productionTotal: input.productionTotal,
    productionAccuracyPct: input.productionAccuracyPct,
    avgProductionTimeMs: input.avgProductionTimeMs,
    overallAccuracyPct: input.overallAccuracyPct,
    recognitionTrials: input.recognitionTrials,
    productionTrials: input.productionTrials,
  });

  const summaryPayload = {
    clientEventId,
    protocolVersion: input.protocolVersion,
    mode: input.mode,
    startedAt: input.startedAt,
    finishedAt: input.finishedAt,
    totalDurationSeconds: input.totalDurationSeconds,
    recognitionHits: input.recognitionHits,
    recognitionTotal: input.recognitionTotal,
    recognitionAccuracyPct: input.recognitionAccuracyPct,
    avgRecognitionTimeMs: input.avgRecognitionTimeMs,
    productionHits: input.productionHits,
    productionTotal: input.productionTotal,
    productionAccuracyPct: input.productionAccuracyPct,
    avgProductionTimeMs: input.avgProductionTimeMs,
    overallAccuracyPct: input.overallAccuracyPct,
    recognitionTrials: input.recognitionTrials,
    productionTrials: input.productionTrials,
  };

  const targetField = input.mode === 'pre_test' ? 'preTestResult' : 'postTestResult';
  const updatedProfile = await ChildProfileModel.findOneAndUpdate(
    { id: profile.id },
    {
      $set: {
        [targetField]: summaryPayload,
        lastSyncedAt: new Date(),
      },
    },
    { returnDocument: 'after' }
  );

  await SyncEventModel.updateOne(
    { clientEventId },
    {
      $setOnInsert: {
        clientEventId,
        profileId: profile.id,
        deviceId: input.deviceId ?? '',
        type: 'ASSESSMENT_COMPLETED',
        status: 'processed',
        occurredAt: new Date(input.finishedAt),
        processedAt: new Date(),
        payload: { mode: input.mode, overallAccuracyPct: input.overallAccuracyPct },
      },
    },
    { upsert: true }
  );

  return {
    duplicate: false,
    assessment: assessmentDoc.toObject(),
    profile: updatedProfile ?? profile,
  };
}

export async function listProfileAssessments(profileId: string, user: AuthenticatedUser) {
  await getAuthorizedProfile(profileId, user);
  return ClinicalAssessmentModel.find({ profileId })
    .sort({ finishedAt: -1 })
    .limit(50)
    .lean();
}

export async function recordGameSession(
  profile: IChildProfile,
  input: {
    clientEventId?: string;
    phaseId: number;
    phaseKey: string;
    level: string;
    devicePlatform: 'android' | 'ios' | 'web';
    startedAt: string;
    finishedAt: string;
    totalTimeSeconds: number;
    totalHits: number;
    totalErrors: number;
    accuracyPercentage: number;
    averageReactionTimeSeconds: number;
    pointsEarned: number;
    starsEarned: number;
    starsRating: 1 | 2 | 3;
    rounds: Record<string, unknown>[];
    deviceId?: string;
  }
) {
  const clientEventId = input.clientEventId || generatePrefixedId('evt_sess');

  const existing = await GameSessionModel.findOne({ clientEventId }).lean();
  if (existing) {
    const fresh = (await ChildProfileModel.findOne({ id: profile.id })) ?? profile;
    return { duplicate: true, session: existing, profile: fresh };
  }

  const normalizedLevel = normalizeDifficultyLevel(input.level);
  const normalizedRounds = (input.rounds ?? []).map(normalizeRoundEmotions);

  const sessionDoc = await GameSessionModel.create({
    clientEventId,
    profileId: profile.id,
    phaseId: input.phaseId,
    phaseKey: input.phaseKey,
    level: normalizedLevel,
    devicePlatform: input.devicePlatform,
    startedAt: new Date(input.startedAt),
    finishedAt: new Date(input.finishedAt),
    totalTimeSeconds: input.totalTimeSeconds,
    totalHits: input.totalHits,
    totalErrors: input.totalErrors,
    accuracyPercentage: input.accuracyPercentage,
    averageReactionTimeSeconds: input.averageReactionTimeSeconds,
    pointsEarned: input.pointsEarned,
    starsEarned: input.starsEarned,
    starsRating: input.starsRating,
    rounds: normalizedRounds,
  });

  const sessionWeekKey = getIsoWeekKey(new Date(input.finishedAt));
  const currentWeekKey = profile.weekKey || sessionWeekKey;
  const newScore = (profile.score ?? 0) + input.pointsEarned;
  const newStars = (profile.stars ?? 0) + input.starsEarned;
  const newWeeklyScore =
    currentWeekKey === sessionWeekKey
      ? (profile.weeklyScore ?? 0) + input.pointsEarned
      : sessionWeekKey > currentWeekKey
        ? input.pointsEarned
        : profile.weeklyScore ?? 0;
  const activeWeekKey = sessionWeekKey >= currentWeekKey ? sessionWeekKey : currentWeekKey;
  const newPlayerLevel = calculatePlayerLevel(newScore);

  const phaseKeyRating = `${input.phaseId}_${normalizedLevel}`;
  const currentPhaseStars: Record<string, number> = {
    ...((profile.phaseStars as Record<string, number>) ?? {}),
  };
  currentPhaseStars[phaseKeyRating] = Math.max(
    currentPhaseStars[phaseKeyRating] ?? 0,
    input.starsRating
  );

  const sessionSummary = {
    id: clientEventId,
    phaseId: input.phaseId,
    phaseKey: input.phaseKey,
    level: normalizedLevel,
    pointsEarned: input.pointsEarned,
    starsEarned: input.starsEarned,
    starsRating: input.starsRating,
    accuracyPercentage: input.accuracyPercentage,
    totalTimeSeconds: input.totalTimeSeconds,
    finishedAt: input.finishedAt,
  };

  const updatedProfile = await ChildProfileModel.findOneAndUpdate(
    { id: profile.id },
    {
      $set: {
        score: newScore,
        stars: newStars,
        weeklyScore: newWeeklyScore,
        weekKey: activeWeekKey,
        playerLevel: newPlayerLevel,
        phaseStars: currentPhaseStars,
        lastSyncedAt: new Date(),
      },
      $inc: { totalSessionsPlayed: 1 },
      $addToSet: { playedPhaseIds: input.phaseId },
      $push: {
        sessionHistory: {
          $each: [sessionSummary],
          $position: 0,
          $slice: 50,
        },
      },
    },
    { returnDocument: 'after' }
  );

  // Sincroniza ranking semanal automaticamente com a nova pontuação
  if (updatedProfile) {
    const shouldUnlockPhase10 = await evaluatePhase10Eligibility(updatedProfile);
    if (shouldUnlockPhase10 && !updatedProfile.phase10Config?.unlockedByServer) {
      updatedProfile.phase10Config.unlockedByServer = true;
      await updatedProfile.save();
    }

    await WeeklyRankingModel.findOneAndUpdate(
      { weekKey: activeWeekKey, profileId: updatedProfile.id },
      {
        $set: {
          name: updatedProfile.nickname || updatedProfile.name,
          avatarIcon: updatedProfile.avatarIcon || '🦁',
          accessCode: updatedProfile.accessCode,
        },
        $max: {
          weeklyPoints: updatedProfile.weeklyScore,
          totalScore: updatedProfile.score,
          playerLevel: updatedProfile.playerLevel,
        },
      },
      { upsert: true }
    );
  }

  await SyncEventModel.updateOne(
    { clientEventId },
    {
      $setOnInsert: {
        clientEventId,
        profileId: profile.id,
        deviceId: input.deviceId ?? '',
        type: 'PHASE_SESSION_COMPLETED',
        status: 'processed',
        occurredAt: new Date(input.finishedAt),
        processedAt: new Date(),
        payload: {
          phaseId: input.phaseId,
          level: normalizedLevel,
          pointsEarned: input.pointsEarned,
          starsEarned: input.starsEarned,
        },
      },
    },
    { upsert: true }
  );

  return {
    duplicate: false,
    session: sessionDoc.toObject(),
    profile: updatedProfile ?? profile,
  };
}

export async function listProfileSessions(
  profileId: string,
  user: AuthenticatedUser,
  limit = 50
) {
  await getAuthorizedProfile(profileId, user);
  return GameSessionModel.find({ profileId })
    .sort({ finishedAt: -1 })
    .limit(Math.max(1, Math.min(200, limit)))
    .lean();
}
