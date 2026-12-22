import { Router } from 'express';
import { env } from '../config/env';
import {
  loginController,
  logoutController,
  meController,
  refreshController,
  registerController,
  updateMeController,
} from '../controllers/auth.controller';
import { authenticate, optionalAuthenticate } from '../middlewares/auth';
import { createRateLimiter } from '../middlewares/security';
import { validateBody } from '../middlewares/validate';
import {
  loginSchema,
  logoutSchema,
  refreshSchema,
  registerSchema,
  updateMeSchema,
} from '../schemas/auth.schema';

const authRouter = Router();

const authRateLimit = createRateLimiter({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.AUTH_RATE_LIMIT_MAX,
  keyPrefix: 'auth',
});

authRouter.post('/register', authRateLimit, optionalAuthenticate, validateBody(registerSchema), registerController);
authRouter.post('/login', authRateLimit, validateBody(loginSchema), loginController);
authRouter.post('/refresh', authRateLimit, validateBody(refreshSchema), refreshController);
authRouter.post('/logout', optionalAuthenticate, validateBody(logoutSchema), logoutController);
authRouter.get('/me', authenticate, meController);
authRouter.patch('/me', authenticate, validateBody(updateMeSchema), updateMeController);

export default authRouter;
