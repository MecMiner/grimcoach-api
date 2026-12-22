import { Router } from 'express';
import assessmentsRouter from './assessments.routes.js';
import authRouter from './auth.routes.js';
import contentRouter from './content.routes.js';
import mediaRouter from './media.routes.js';
import profileRouter from './profile.routes.js';
import rankingRouter from './ranking.routes.js';
import shopRouter from './shop.routes.js';
import syncRouter from './sync.routes.js';
import webhookRouter from './webhook.routes.js';

const apiRouter = Router();

apiRouter.use('/auth', authRouter);
apiRouter.use('/profiles', profileRouter);
apiRouter.use('/content', contentRouter);
apiRouter.use('/media', mediaRouter);
apiRouter.use('/shop', shopRouter);
apiRouter.use('/assessments', assessmentsRouter);
apiRouter.use('/ranking', rankingRouter);
apiRouter.use('/sync', syncRouter);
apiRouter.use('/webhooks', webhookRouter);

export default apiRouter;
