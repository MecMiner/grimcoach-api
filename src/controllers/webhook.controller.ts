import type { Request, Response } from 'express';
import type { WebhookEventType } from '../models/MediaWebhookEvent.js';
import * as webhookService from '../services/webhook.service.js';

export async function mediaWebhookController(req: Request, res: Response): Promise<void> {
  const body = req.body as {
    event: WebhookEventType;
    occurredAt?: string;
    data: Record<string, unknown>;
  };

  const result = await webhookService.handleMediaWebhook({
    ...body,
    requestId: req.requestId,
  });

  res.status(200).json(result);
}
