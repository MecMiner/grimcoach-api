import { Router } from 'express';
import { getShopCatalogController } from '../controllers/content.controller.js';
import { validateQuery } from '../middlewares/validate.js';
import { mediaPackQuerySchema } from '../schemas/content.schema.js';

const shopRouter = Router();

shopRouter.get('/catalog', validateQuery(mediaPackQuerySchema), getShopCatalogController);

export default shopRouter;
