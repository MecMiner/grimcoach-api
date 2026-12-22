import { Router } from 'express';
import { env } from '../config/env.js';
import {
  loginController,
  logoutController,
  meController,
  refreshController,
  registerController,
  updateMeController,
} from '../controllers/auth.controller.js';
import { authenticate, optionalAuthenticate } from '../middlewares/auth.js';
import { createDistributedRateLimiter, getClientIp } from '../middlewares/distributedRateLimit.js';
import { createRateLimiter } from '../middlewares/security.js';
import { validateBody } from '../middlewares/validate.js';
import {
  loginSchema,
  logoutSchema,
  refreshSchema,
  registerSchema,
  updateMeSchema,
} from '../schemas/auth.schema.js';

const authRouter = Router();

// L1 em memória (proteção instantânea contra rajadas)
const authMemoryLimit = createRateLimiter({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.AUTH_RATE_LIMIT_MAX,
  keyPrefix: 'auth',
});

// L2 distribuído no MongoDB (persiste entre instâncias Vercel Serverless)
const loginDistributedLimit = createDistributedRateLimiter({
  keyPrefix: 'rl_login',
  windowSeconds: 15 * 60,
  max: 15,
  keyExtractor: (req) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    return `${getClientIp(req)}:${email}`;
  },
});

const registerDistributedLimit = createDistributedRateLimiter({
  keyPrefix: 'rl_register',
  windowSeconds: 60 * 60,
  max: 12,
});

const refreshDistributedLimit = createDistributedRateLimiter({
  keyPrefix: 'rl_refresh',
  windowSeconds: 15 * 60,
  max: 40,
});

authRouter.post(
  '/register',
  authMemoryLimit,
  registerDistributedLimit,
  optionalAuthenticate,
  validateBody(registerSchema),
  registerController
);
authRouter.post(
  '/login',
  authMemoryLimit,
  validateBody(loginSchema),
  loginDistributedLimit,
  loginController
);
authRouter.post(
  '/refresh',
  authMemoryLimit,
  refreshDistributedLimit,
  validateBody(refreshSchema),
  refreshController
);
authRouter.post('/logout', optionalAuthenticate, validateBody(logoutSchema), logoutController);
authRouter.get('/me', authenticate, meController);
authRouter.patch('/me', authenticate, validateBody(updateMeSchema), updateMeController);

export default authRouter;
