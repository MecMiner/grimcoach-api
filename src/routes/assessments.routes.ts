import { Router } from 'express';
import { getAssessmentProtocolController } from '../controllers/content.controller';
import { validateQuery } from '../middlewares/validate';
import { mediaPackQuerySchema } from '../schemas/content.schema';

const assessmentsRouter = Router();

assessmentsRouter.get('/protocol', validateQuery(mediaPackQuerySchema), getAssessmentProtocolController);

export default assessmentsRouter;
