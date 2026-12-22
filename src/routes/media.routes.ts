import { Router } from 'express';
import {
  getAssessmentVideosController,
  getExpressionsController,
  getMediaOverviewController,
  getPhaseCoversController,
  getTutorialVideosController,
} from '../controllers/content.controller';
import { authenticate, requireRole } from '../middlewares/auth';
import { validateQuery } from '../middlewares/validate';
import { expressionsQuerySchema, mediaPackQuerySchema } from '../schemas/content.schema';

const mediaRouter = Router();

mediaRouter.get('/expressions', validateQuery(expressionsQuerySchema), getExpressionsController);
mediaRouter.get('/assessment-videos', validateQuery(mediaPackQuerySchema), getAssessmentVideosController);
mediaRouter.get('/tutorial-videos', validateQuery(mediaPackQuerySchema), getTutorialVideosController);
mediaRouter.get('/phase-covers', validateQuery(mediaPackQuerySchema), getPhaseCoversController);
mediaRouter.get('/overview', authenticate, requireRole('specialist', 'admin'), getMediaOverviewController);

export default mediaRouter;
