import { Router } from 'express';
import { getManifestController } from '../controllers/content.controller.js';
import { validateQuery } from '../middlewares/validate.js';
import { manifestQuerySchema } from '../schemas/content.schema.js';

const contentRouter = Router();

contentRouter.get('/manifest', validateQuery(manifestQuerySchema), getManifestController);

export default contentRouter;
