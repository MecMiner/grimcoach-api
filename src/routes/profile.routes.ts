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
} from '../controllers/profile.controller.js';
import { authenticate } from '../middlewares/auth.js';
import { createDistributedRateLimiter, getClientIp } from '../middlewares/distributedRateLimit.js';
import { validateBody, validateParams } from '../middlewares/validate.js';
import {
  assessmentSchema,
  createProfileSchema,
  linkProfileSchema,
  profileIdParamsSchema,
  purchaseSchema,
  sessionSchema,
  updateProfileSchema,
} from '../schemas/profile.schema.js';

const profileRouter = Router();

profileRouter.use(authenticate);

// Limita tentativas de adivinhação de código GRIM-XXXX (proteção contra brute-force entre instâncias)
const linkCodeDistributedLimit = createDistributedRateLimiter({
  keyPrefix: 'rl_profile_link',
  windowSeconds: 15 * 60,
  max: 10,
  keyExtractor: (req) => `${req.user?.id ?? 'anon'}:${getClientIp(req)}`,
});

profileRouter.get('/', listProfilesController);
profileRouter.post('/', validateBody(createProfileSchema), createProfileController);
profileRouter.post('/link', linkCodeDistributedLimit, validateBody(linkProfileSchema), linkProfileController);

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
