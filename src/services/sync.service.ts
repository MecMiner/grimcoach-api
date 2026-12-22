import { z } from 'zod';
import type { AuthenticatedUser } from '../@types/express.js';
import { DEFAULT_MASCOT_CONFIG, MISSION_REWARDS } from '../config/constants.js';
import { AppError } from '../errors/AppError.js';
import { ChildProfileModel } from '../models/ChildProfile.js';
import { SyncEventModel, type SyncEventType } from '../models/SyncEvent.js';
import {
  assessmentSchema,
  mascotConfigSchema,
  purchaseSchema,
  sessionSchema,
} from '../schemas/profile.schema.js';
import { getLatestManifestVersion } from './content.service.js';
import {
  buildServerProfileSnapshot,
  getAuthorizedProfile,
  purchaseShopItem,
  recordClinicalAssessment,
  recordGameSession,
} from './profile.service.js';

export interface SyncBatchEventInput {
  clientEventId: string;
  type: SyncEventType;
  occurredAt: string;
  payload: Record<string, unknown>;
}

export interface RejectedSyncEvent {
  clientEventId: string;
  reason: string;
}

const missionClaimPayloadSchema = z.object({
  missionId: z.string().trim().min(1).max(100),
  rewardStars: z.number().int().min(0).max(200).optional(),
});

const mascotUpdatedPayloadSchema = z.object({
  currentConfig: mascotConfigSchema,
});

export async function processSyncBatch(
  user: AuthenticatedUser,
  input: {
    deviceId: string;
    syncedAtClient?: string;
    profileId: string;
    events: SyncBatchEventInput[];
  }
) {
  let profile = await getAuthorizedProfile(input.profileId, user);

  const processedEventIds: string[] = [];
  const duplicateEventIds: string[] = [];
  const rejectedEvents: RejectedSyncEvent[] = [];

  // Processa em ordem cronológica para preservar causalidade offline (ex.: ganhar estrelas antes de comprar item)
  const orderedEvents = [...input.events].sort(
    (a, b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime()
  );

  for (const event of orderedEvents) {
    try {
      const alreadyProcessed = await SyncEventModel.exists({
        clientEventId: event.clientEventId,
      });
      if (alreadyProcessed) {
        duplicateEventIds.push(event.clientEventId);
        continue;
      }

      // Garante estado mais recente do perfil antes de cada mutação
      const latestProfile = await ChildProfileModel.findOne({ id: profile.id });
      if (latestProfile) profile = latestProfile;

      switch (event.type) {
        case 'ASSESSMENT_COMPLETED': {
          const parsed = assessmentSchema.safeParse({
            ...event.payload,
            clientEventId: event.clientEventId,
            profileId: profile.id,
          });
          if (!parsed.success) {
            rejectedEvents.push({
              clientEventId: event.clientEventId,
              reason: `Payload de avaliação inválido: ${parsed.error.issues[0]?.message ?? 'erro de schema'}`,
            });
            continue;
          }
          const res = await recordClinicalAssessment(profile, {
            ...parsed.data,
            clientEventId: event.clientEventId,
            deviceId: input.deviceId,
          });
          profile = res.profile;
          if (res.duplicate) {
            duplicateEventIds.push(event.clientEventId);
          } else {
            processedEventIds.push(event.clientEventId);
          }
          break;
        }

        case 'PHASE_SESSION_COMPLETED': {
          const parsed = sessionSchema.safeParse({
            ...event.payload,
            clientEventId: event.clientEventId,
            profileId: profile.id,
          });
          if (!parsed.success) {
            rejectedEvents.push({
              clientEventId: event.clientEventId,
              reason: `Payload de sessão inválido: ${parsed.error.issues[0]?.message ?? 'erro de schema'}`,
            });
            continue;
          }
          const res = await recordGameSession(profile, {
            ...parsed.data,
            clientEventId: event.clientEventId,
            deviceId: input.deviceId,
          });
          profile = res.profile;
          if (res.duplicate) {
            duplicateEventIds.push(event.clientEventId);
          } else {
            processedEventIds.push(event.clientEventId);
          }
          break;
        }

        case 'SHOP_PURCHASE': {
          const parsed = purchaseSchema.safeParse({
            ...event.payload,
            clientEventId: event.clientEventId,
            purchasedAt: event.occurredAt,
          });
          if (!parsed.success) {
            rejectedEvents.push({
              clientEventId: event.clientEventId,
              reason: `Payload de compra inválido: ${parsed.error.issues[0]?.message ?? 'erro de schema'}`,
            });
            continue;
          }
          const res = await purchaseShopItem(profile, {
            ...parsed.data,
            clientEventId: event.clientEventId,
            deviceId: input.deviceId,
          });
          profile = res.profile;
          if (res.duplicate) {
            duplicateEventIds.push(event.clientEventId);
          } else {
            processedEventIds.push(event.clientEventId);
          }
          break;
        }

        case 'MISSION_CLAIMED': {
          const parsed = missionClaimPayloadSchema.safeParse(event.payload);
          if (!parsed.success) {
            rejectedEvents.push({
              clientEventId: event.clientEventId,
              reason: 'Payload de missão inválido (missionId obrigatório).',
            });
            continue;
          }

          const { missionId, rewardStars } = parsed.data;
          const authoritativeReward = MISSION_REWARDS[missionId] ?? rewardStars ?? 0;

          if (profile.claimedMissionIds.includes(missionId)) {
            await SyncEventModel.create({
              clientEventId: event.clientEventId,
              profileId: profile.id,
              deviceId: input.deviceId,
              type: 'MISSION_CLAIMED',
              status: 'processed',
              occurredAt: new Date(event.occurredAt),
              processedAt: new Date(),
              payload: { missionId, alreadyClaimed: true },
            });
            processedEventIds.push(event.clientEventId);
            continue;
          }

          const updated = await ChildProfileModel.findOneAndUpdate(
            { id: profile.id, claimedMissionIds: { $ne: missionId } },
            {
              $addToSet: { claimedMissionIds: missionId },
              $inc: { stars: authoritativeReward },
              $set: { lastSyncedAt: new Date() },
            },
            { returnDocument: 'after' }
          );
          if (updated) profile = updated;

          await SyncEventModel.create({
            clientEventId: event.clientEventId,
            profileId: profile.id,
            deviceId: input.deviceId,
            type: 'MISSION_CLAIMED',
            status: 'processed',
            occurredAt: new Date(event.occurredAt),
            processedAt: new Date(),
            payload: { missionId, rewardStars: authoritativeReward },
          });
          processedEventIds.push(event.clientEventId);
          break;
        }

        case 'MASCOT_UPDATED': {
          const parsed = mascotUpdatedPayloadSchema.safeParse(event.payload);
          if (!parsed.success) {
            rejectedEvents.push({
              clientEventId: event.clientEventId,
              reason: 'Payload de personalização do mascote inválido.',
            });
            continue;
          }

          const mergedConfig = {
            ...DEFAULT_MASCOT_CONFIG,
            ...(profile.currentConfig ?? {}),
            ...parsed.data.currentConfig,
          };

          const updated = await ChildProfileModel.findOneAndUpdate(
            { id: profile.id },
            {
              $set: {
                currentConfig: mergedConfig,
                hasCustomizedMascot: true,
                lastSyncedAt: new Date(),
              },
            },
            { returnDocument: 'after' }
          );
          if (updated) profile = updated;

          await SyncEventModel.create({
            clientEventId: event.clientEventId,
            profileId: profile.id,
            deviceId: input.deviceId,
            type: 'MASCOT_UPDATED',
            status: 'processed',
            occurredAt: new Date(event.occurredAt),
            processedAt: new Date(),
            payload: { currentConfig: mergedConfig },
          });
          processedEventIds.push(event.clientEventId);
          break;
        }
      }
    } catch (error) {
      const reason =
        error instanceof AppError
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Falha desconhecida ao processar evento.';
      rejectedEvents.push({
        clientEventId: event.clientEventId,
        reason,
      });
    }
  }

  const [finalProfile, latestManifestVersion] = await Promise.all([
    ChildProfileModel.findOne({ id: profile.id }),
    getLatestManifestVersion(),
  ]);

  const snapshotProfile = finalProfile ?? profile;

  return {
    processedEventIds,
    duplicateEventIds,
    rejectedEvents,
    serverProfileSnapshot: buildServerProfileSnapshot(snapshotProfile),
    latestManifestVersion,
    serverTime: new Date().toISOString(),
  };
}
