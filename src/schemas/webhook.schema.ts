import { z } from 'zod';
import { WEBHOOK_EVENT_TYPES } from '../models/MediaWebhookEvent';

export const mediaWebhookSchema = z.object({
  event: z.enum(WEBHOOK_EVENT_TYPES),
  occurredAt: z.string().datetime({ offset: true }).optional(),
  data: z.record(z.string(), z.unknown()).default({}),
});
