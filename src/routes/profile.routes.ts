import { Router } from 'express';
import {
  createAssessmentController,
  createProfileController,
  createSessionController,
  getProfileController,
  linkProfileController,
  listAssessmentsController,
  listProfilesController,
  listSessionsController,
  purchaseItemController,
  updateProfileController,
} from '../controllers/profile.controller';
import { authenticate } from '../middlewares/auth';
import { validateBody, validateParams } from '../middlewares/validate';
import {
  assessmentSchema,
  createProfileSchema,
  linkProfileSchema,
  profileIdParamsSchema,
  purchaseSchema,
  sessionSchema,
  updateProfileSchema,
} from '../schemas/profile.schema';

const profileRouter = Router();

profileRouter.use(authenticate);

profileRouter.get('/', listProfilesController);
profileRouter.post('/', validateBody(createProfileSchema), createProfileController);
profileRouter.post('/link', validateBody(linkProfileSchema), linkProfileController);

profileRouter.get('/:profileId', validateParams(profileIdParamsSchema), getProfileController);
profileRouter.patch(
  '/:profileId',
  validateParams(profileIdParamsSchema),
  validateBody(updateProfileSchema),
  updateProfileController
);

profileRouter.post(
  '/:profileId/purchase',
  validateParams(profileIdParamsSchema),
  validateBody(purchaseSchema),
  purchaseItemController
);

profileRouter.get(
  '/:profileId/assessments',
  validateParams(profileIdParamsSchema),
  listAssessmentsController
);
profileRouter.post(
  '/:profileId/assessments',
  validateParams(profileIdParamsSchema),
  validateBody(assessmentSchema),
  createAssessmentController
);

profileRouter.get(
  '/:profileId/sessions',
  validateParams(profileIdParamsSchema),
  listSessionsController
);
profileRouter.post(
  '/:profileId/sessions',
  validateParams(profileIdParamsSchema),
  validateBody(sessionSchema),
  createSessionController
);

export default profileRouter;
