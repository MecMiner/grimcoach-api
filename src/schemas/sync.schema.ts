import { z } from 'zod';
import { SYNC_EVENT_TYPES } from '../models/SyncEvent.js';

export const syncBatchEventSchema = z.object({
  clientEventId: z.string().trim().min(3).max(128),
  type: z.enum(SYNC_EVENT_TYPES),
  occurredAt: z.string().datetime({ offset: true }),
  payload: z.record(z.string(), z.unknown()),
});

export const syncBatchSchema = z.object({
  deviceId: z.string().trim().max(128).default(''),
  syncedAtClient: z.string().datetime({ offset: true }).optional(),
  profileId: z.string().trim().min(2).max(128),
  events: z.array(syncBatchEventSchema).max(200),
});
