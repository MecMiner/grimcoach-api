import { Router } from 'express';
import { getShopCatalogController } from '../controllers/content.controller';
import { validateQuery } from '../middlewares/validate';
import { mediaPackQuerySchema } from '../schemas/content.schema';

const shopRouter = Router();

shopRouter.get('/catalog', validateQuery(mediaPackQuerySchema), getShopCatalogController);

export default shopRouter;
