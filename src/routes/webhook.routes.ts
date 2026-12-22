import { Router } from 'express';
import { mediaWebhookController } from '../controllers/webhook.controller';
import { verifyWebhookSecret } from '../middlewares/auth';
import { createDistributedRateLimiter } from '../middlewares/distributedRateLimit';
import { validateBody } from '../middlewares/validate';
import { mediaWebhookSchema } from '../schemas/webhook.schema';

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
