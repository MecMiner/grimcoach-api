import { Router } from 'express';
import { syncBatchController } from '../controllers/sync.controller.js';
import { authenticate } from '../middlewares/auth.js';
import { validateBody } from '../middlewares/validate.js';
import { syncBatchSchema } from '../schemas/sync.schema.js';

const syncRouter = Router();

syncRouter.post('/batch', authenticate, validateBody(syncBatchSchema), syncBatchController);

export default syncRouter;
