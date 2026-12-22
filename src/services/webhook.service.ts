import { MediaWebhookEventModel, type WebhookEventType } from '../models/MediaWebhookEvent.js';
import { invalidateContentCache } from './content.service.js';

export async function handleMediaWebhook(input: {
  event: WebhookEventType;
  occurredAt?: string;
  data: Record<string, unknown>;
  requestId?: string;
}) {
  const receivedAt = new Date();
  const occurredAt = input.occurredAt ? new Date(input.occurredAt) : receivedAt;

  await MediaWebhookEventModel.create({
    event: input.event,
    occurredAt: Number.isNaN(occurredAt.getTime()) ? receivedAt : occurredAt,
    receivedAt,
    requestId: input.requestId,
    data: input.data,
  });

  // Invalida imediatamente o cache de manifest e expressões para refletir curadoria/novos recortes
  const clearedCacheEntries = invalidateContentCache();

  return {
    received: true,
    event: input.event,
    clearedCacheEntries,
    processedAt: receivedAt.toISOString(),
  };
}
