import { Router } from 'express';
import {
  getWeeklyRankingController,
  submitWeeklyScoreController,
} from '../controllers/ranking.controller';
import { optionalAuthenticate } from '../middlewares/auth';
import { validateBody, validateQuery } from '../middlewares/validate';
import {
  submitWeeklyScoreSchema,
  weeklyRankingQuerySchema,
} from '../schemas/ranking.schema';

const rankingRouter = Router();

rankingRouter.get('/weekly', validateQuery(weeklyRankingQuerySchema), getWeeklyRankingController);
rankingRouter.post(
  '/weekly/score',
  optionalAuthenticate,
  validateBody(submitWeeklyScoreSchema),
  submitWeeklyScoreController
);

export default rankingRouter;
