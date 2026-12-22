import { Router } from 'express';
import {
  getAssessmentVideosController,
  getExpressionsController,
  getMediaOverviewController,
  getPhaseCoversController,
  getTutorialVideosController,
} from '../controllers/content.controller.js';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { validateQuery } from '../middlewares/validate.js';
import { expressionsQuerySchema, mediaPackQuerySchema } from '../schemas/content.schema.js';

const mediaRouter = Router();

mediaRouter.get('/expressions', validateQuery(expressionsQuerySchema), getExpressionsController);
mediaRouter.get('/assessment-videos', validateQuery(mediaPackQuerySchema), getAssessmentVideosController);
mediaRouter.get('/tutorial-videos', validateQuery(mediaPackQuerySchema), getTutorialVideosController);
mediaRouter.get('/phase-covers', validateQuery(mediaPackQuerySchema), getPhaseCoversController);
mediaRouter.get('/overview', authenticate, requireRole('specialist', 'admin'), getMediaOverviewController);

export default mediaRouter;
