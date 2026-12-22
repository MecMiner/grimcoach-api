import cors from 'cors';
import express from 'express';
import { CONTRACT_VERSION } from './config/constants';
import { connectDatabase, pingDatabase } from './config/database';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler';
import { requestLogger } from './middlewares/requestLogger';
import {
  buildCorsOptions,
  createRateLimiter,
  securityHeaders,
} from './middlewares/security';
import apiRouter from './routes';

const app = express();

app.disable('x-powered-by');
if (env.TRUST_PROXY || process.env.VERCEL === '1') {
  app.set('trust proxy', 1);
}

app.use(securityHeaders);
app.use(cors(buildCorsOptions()));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '256kb' }));
app.use(requestLogger);

// Health check detalhado (sem derrubar se o banco estiver indisponível)
app.get('/health', async (_req, res) => {
  const mongoConnected = await pingDatabase();
  const statusCode = mongoConnected ? 200 : 503;

  res.status(statusCode).json({
    status: mongoConnected ? 'ok' : 'degraded',
    service: 'grimcoach-api',
    contractVersion: CONTRACT_VERSION,
    mongoConnected,
    mongoDbName: env.MONGO_DB_NAME,
    environment: env.NODE_ENV,
    serverless: Boolean(process.env.VERCEL),
    uptimeSeconds: Math.round(process.uptime()),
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

// Garante conexão reutilizável com MongoDB antes de atender rotas de negócio (compatível com Serverless + local)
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
