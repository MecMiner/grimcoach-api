import {
  calculatePlayerLevel,
  formatWeekLabel,
  getIsoWeekKey,
} from '../config/constants.js';
import { ForbiddenError, UnauthorizedError } from '../errors/AppError.js';
import { ChildProfileModel } from '../models/ChildProfile.js';
import { WeeklyRankingModel } from '../models/WeeklyRanking.js';
import type { AuthenticatedUser } from '../@types/express.js';

export interface WeeklyRankingEntryDto {
  profileId: string;
  position: number;
  name: string;
  avatarIcon: string;
  weeklyPoints: number;
  playerLevel: number;
  isCurrentUser: boolean;
}

export interface WeeklyRankingResponseDto {
  weekKey: string;
  weekLabel: string;
  source: 'server';
  updatedAt: string;
  entries: WeeklyRankingEntryDto[];
}

export async function getWeeklyRanking(input: {
  weekKey?: string;
  profileId?: string;
  limit?: number;
}): Promise<WeeklyRankingResponseDto> {
  const weekKey = input.weekKey || getIsoWeekKey();
  const limit = Math.max(1, Math.min(100, input.limit ?? 50));

  const topDocs = await WeeklyRankingModel.find({ weekKey })
    .sort({ weeklyPoints: -1, playerLevel: -1, updatedAt: 1 })
    .limit(limit)
    .lean();

  const entries: WeeklyRankingEntryDto[] = topDocs.map((doc, idx) => ({
    profileId: doc.profileId,
    position: idx + 1,
    name: doc.name,
    avatarIcon: doc.avatarIcon || '🦁',
    weeklyPoints: doc.weeklyPoints,
    playerLevel: doc.playerLevel || 1,
    isCurrentUser: Boolean(input.profileId && doc.profileId === input.profileId),
  }));

  // Se o profileId requisitado não estiver no top N, inclui a posição real dele ao final
  if (input.profileId && !entries.some((e) => e.profileId === input.profileId)) {
    const userDoc = await WeeklyRankingModel.findOne({
      weekKey,
      profileId: input.profileId,
    }).lean();

    if (userDoc) {
      const aheadCount = await WeeklyRankingModel.countDocuments({
        weekKey,
        $or: [
          { weeklyPoints: { $gt: userDoc.weeklyPoints } },
          {
            weeklyPoints: userDoc.weeklyPoints,
            playerLevel: { $gt: userDoc.playerLevel },
          },
          {
            weeklyPoints: userDoc.weeklyPoints,
            playerLevel: userDoc.playerLevel,
            updatedAt: { $lt: userDoc.updatedAt },
          },
        ],
      });

      entries.push({
        profileId: userDoc.profileId,
        position: aheadCount + 1,
        name: userDoc.name,
        avatarIcon: userDoc.avatarIcon || '🦁',
        weeklyPoints: userDoc.weeklyPoints,
        playerLevel: userDoc.playerLevel || 1,
        isCurrentUser: true,
      });
    }
  }

  return {
    weekKey,
    weekLabel: formatWeekLabel(weekKey),
    source: 'server',
    updatedAt: new Date().toISOString(),
    entries,
  };
}

export async function upsertWeeklyRankingEntry(input: {
  profileId: string;
  accessCode?: string;
  nickname: string;
  avatarIcon?: string;
  weeklyScore: number;
  totalScore?: number;
  playerLevel?: number;
  weekKey?: string;
  user?: AuthenticatedUser;
}) {
  const weekKey = input.weekKey || getIsoWeekKey();
  const profile = await ChildProfileModel.findOne({ id: input.profileId }).lean();

  if (!profile && !input.user) {
    throw new UnauthorizedError(
      'Autenticação obrigatória para enviar pontuação de um perfil não registrado.',
      'RANKING_AUTH_REQUIRED'
    );
  }

  if (profile) {
    if (input.user) {
      const isPrivileged = input.user.role === 'admin' || input.user.role === 'specialist';
      const isLinked =
        profile.guardianId === input.user.id ||
        (profile.linkedGuardianIds ?? []).includes(input.user.id);
      if (!isPrivileged && !isLinked) {
        throw new ForbiddenError('Você não tem permissão para atualizar o ranking deste perfil.');
      }
    } else if (
      !input.accessCode ||
      input.accessCode.toUpperCase() !== profile.accessCode.toUpperCase()
    ) {
      throw new ForbiddenError(
        'Autenticação ou código de acesso (accessCode) válido obrigatório para atualizar o ranking deste perfil.'
      );
    }
  }

  const resolvedTotalScore = Math.max(input.totalScore ?? 0, profile?.score ?? 0);
  const resolvedLevel = Math.max(
    input.playerLevel ?? 1,
    calculatePlayerLevel(resolvedTotalScore)
  );

  const updated = await WeeklyRankingModel.findOneAndUpdate(
    { weekKey, profileId: input.profileId },
    {
      $set: {
        name: input.nickname.trim(),
        avatarIcon: input.avatarIcon || profile?.avatarIcon || '🦁',
        accessCode: (input.accessCode || profile?.accessCode || '').toUpperCase(),
      },
      $max: {
        weeklyPoints: Math.max(0, input.weeklyScore),
        totalScore: resolvedTotalScore,
        playerLevel: resolvedLevel,
      },
    },
    { upsert: true, returnDocument: 'after' }
  ).lean();

  const aheadCount = await WeeklyRankingModel.countDocuments({
    weekKey,
    $or: [
      { weeklyPoints: { $gt: updated.weeklyPoints } },
      {
        weeklyPoints: updated.weeklyPoints,
        playerLevel: { $gt: updated.playerLevel },
      },
      {
        weeklyPoints: updated.weeklyPoints,
        playerLevel: updated.playerLevel,
        updatedAt: { $lt: updated.updatedAt },
      },
    ],
  });

  return {
    weekKey,
    weekLabel: formatWeekLabel(weekKey),
    entry: {
      profileId: updated.profileId,
      position: aheadCount + 1,
      name: updated.name,
      avatarIcon: updated.avatarIcon,
      weeklyPoints: updated.weeklyPoints,
      playerLevel: updated.playerLevel,
      isCurrentUser: true,
    },
    updatedAt: updated.updatedAt.toISOString(),
  };
}
