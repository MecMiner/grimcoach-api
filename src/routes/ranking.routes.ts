import { Router } from 'express';
import {
  getWeeklyRankingController,
  submitWeeklyScoreController,
} from '../controllers/ranking.controller.js';
import { optionalAuthenticate } from '../middlewares/auth.js';
import { validateBody, validateQuery } from '../middlewares/validate.js';
import {
  submitWeeklyScoreSchema,
  weeklyRankingQuerySchema,
} from '../schemas/ranking.schema.js';

const rankingRouter = Router();

rankingRouter.get('/weekly', validateQuery(weeklyRankingQuerySchema), getWeeklyRankingController);
rankingRouter.post(
  '/weekly/score',
  optionalAuthenticate,
  validateBody(submitWeeklyScoreSchema),
  submitWeeklyScoreController
);

export default rankingRouter;
