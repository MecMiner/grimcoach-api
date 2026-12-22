import { Router } from 'express';
import assessmentsRouter from './assessments.routes';
import authRouter from './auth.routes';
import contentRouter from './content.routes';
import mediaRouter from './media.routes';
import profileRouter from './profile.routes';
import rankingRouter from './ranking.routes';
import shopRouter from './shop.routes';
import syncRouter from './sync.routes';
import webhookRouter from './webhook.routes';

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
