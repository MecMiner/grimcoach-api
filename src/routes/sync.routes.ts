import { Router } from 'express';
import { syncBatchController } from '../controllers/sync.controller';
import { authenticate } from '../middlewares/auth';
import { validateBody } from '../middlewares/validate';
import { syncBatchSchema } from '../schemas/sync.schema';

const syncRouter = Router();

syncRouter.post('/batch', authenticate, validateBody(syncBatchSchema), syncBatchController);

export default syncRouter;
