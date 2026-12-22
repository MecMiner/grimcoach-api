import cors from 'cors';
import express from 'express';
import { CONTRACT_VERSION } from './config/constants.js';
import { connectDatabase, pingDatabase } from './config/database.js';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import { requestLogger } from './middlewares/requestLogger.js';
import { requireJsonContentType, sanitizeRequestInput } from './middlewares/sanitize.js';
import {
  buildCorsOptions,
  createRateLimiter,
  noStoreCache,
  securityHeaders,
} from './middlewares/security.js';
import apiRouter from './routes/index.js';

const app = express();

app.disable('x-powered-by');
if (env.TRUST_PROXY || process.env.VERCEL === '1') {
  app.set('trust proxy', 1);
}

app.use(securityHeaders);
app.use(noStoreCache);
app.use(cors(buildCorsOptions()));
app.use(requireJsonContentType);
app.use(express.json({ limit: '512kb' }));
app.use(express.urlencoded({ extended: false, limit: '128kb' }));
app.use(sanitizeRequestInput);
app.use(requestLogger);

// Raiz minimalista e robots.txt para impedir indexação da API por buscadores
app.get('/', (_req, res) => {
  res.status(200).json({
    service: 'grimcoach-api',
    status: 'ok',
    contractVersion: CONTRACT_VERSION,
  });
});

app.get('/robots.txt', (_req, res) => {
  res.type('text/plain').status(200).send('User-agent: *\nDisallow: /\n');
});

// Health check detalhado (omite detalhes internos em produção)
app.get('/health', async (_req, res) => {
  const mongoConnected = await pingDatabase();
  const statusCode = mongoConnected ? 200 : 503;

  res.status(statusCode).json({
    status: mongoConnected ? 'ok' : 'degraded',
    service: 'grimcoach-api',
    contractVersion: CONTRACT_VERSION,
    mongoConnected,
    ...(!env.IS_PRODUCTION
      ? {
          mongoDbName: env.MONGO_DB_NAME,
          environment: env.NODE_ENV,
          serverless: Boolean(process.env.VERCEL),
          uptimeSeconds: Math.round(process.uptime()),
        }
      : {}),
    timestamp: new Date().toISOString(),
  });
});

// Rate limit global na API
app.use(
  '/api',
  createRateLimiter({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    max: env.RATE_LIMIT_MAX,
    keyPrefix: 'api',
  })
);

// Garante conexão reutilizável com MongoDB antes de atender rotas de negócio (Serverless + local)
app.use('/api', async (_req, _res, next) => {
  try {
    await connectDatabase();
    next();
  } catch (error) {
    next(error);
  }
});

// Rotas principais do contrato GrimCoach
app.use('/api', apiRouter);

// 404 e tratamento global de erros
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
