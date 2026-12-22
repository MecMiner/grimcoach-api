import { Router } from 'express';
import { mediaWebhookController } from '../controllers/webhook.controller.js';
import { verifyWebhookSecret } from '../middlewares/auth.js';
import { createDistributedRateLimiter } from '../middlewares/distributedRateLimit.js';
import { validateBody } from '../middlewares/validate.js';
import { mediaWebhookSchema } from '../schemas/webhook.schema.js';

const webhookRouter = Router();

const webhookLimit = createDistributedRateLimiter({
  keyPrefix: 'rl_webhook_media',
  windowSeconds: 60,
  max: 60,
});

webhookRouter.post(
  '/media',
  webhookLimit,
  verifyWebhookSecret,
  validateBody(mediaWebhookSchema),
  mediaWebhookController
);

export default webhookRouter;
