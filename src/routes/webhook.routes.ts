import { Router } from 'express';
import { mediaWebhookController } from '../controllers/webhook.controller';
import { verifyWebhookSecret } from '../middlewares/auth';
import { validateBody } from '../middlewares/validate';
import { mediaWebhookSchema } from '../schemas/webhook.schema';

const webhookRouter = Router();

webhookRouter.post('/media', verifyWebhookSecret, validateBody(mediaWebhookSchema), mediaWebhookController);

export default webhookRouter;
