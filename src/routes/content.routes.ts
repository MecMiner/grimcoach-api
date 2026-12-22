import { Router } from 'express';
import { getManifestController } from '../controllers/content.controller';
import { validateQuery } from '../middlewares/validate';
import { manifestQuerySchema } from '../schemas/content.schema';

const contentRouter = Router();

contentRouter.get('/manifest', validateQuery(manifestQuerySchema), getManifestController);

export default contentRouter;
