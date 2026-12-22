import { Router } from 'express';
import { getAssessmentProtocolController } from '../controllers/content.controller.js';
import { validateQuery } from '../middlewares/validate.js';
import { mediaPackQuerySchema } from '../schemas/content.schema.js';

const assessmentsRouter = Router();

assessmentsRouter.get('/protocol', validateQuery(mediaPackQuerySchema), getAssessmentProtocolController);

export default assessmentsRouter;
