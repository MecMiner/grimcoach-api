import 'dotenv/config';
import { z } from 'zod';

const DEV_ACCESS_FALLBACK = 'grimcoach-dev-jwt-access-secret-change-in-production-32chars';
const DEV_REFRESH_FALLBACK = 'grimcoach-dev-jwt-refresh-secret-change-in-production-32chars';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3333),
  TRUST_PROXY: z
    .enum(['true', 'false', '1', '0', ''])
    .optional()
    .transform((v) => v === 'true' || v === '1'),

  // MongoDB Atlas compartilhado com a grimcoach-media-api
  MONGO_URI: z
    .string()
    .regex(/^mongodb(\+srv)?:\/\/.+/, {
      message: 'MONGO_URI deve iniciar com mongodb:// ou mongodb+srv://',
    }),
  MONGO_DB_NAME: z.string().trim().min(1).default('grimcoach'),
  MONGO_TIMEOUT_MS: z.coerce.number().int().min(1000).default(8000),

  // CORS
  CORS_ALLOWED_ORIGINS: z
    .string()
    .default('http://localhost:3000,http://localhost:5173,https://grimcoach.com.br,https://www.grimcoach.com.br'),

  // JWT & Sessões
  JWT_ACCESS_SECRET: z.string().trim().optional(),
  JWT_REFRESH_SECRET: z.string().trim().optional(),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(300).default(86400),
  JWT_REFRESH_TTL_SECONDS: z.coerce.number().int().min(3600).default(1209600),

  // Mídias / CDN / Manifest
  CDN_BASE_URL: z.string().trim().default('https://cdn.grimcoach.com'),
  PUBLIC_MEDIA_BASE_URL: z.string().trim().default('http://localhost:8000/static'),
  MIN_SUPPORTED_APP_VERSION: z.string().trim().default('1.0.0'),
  MANIFEST_CACHE_TTL_SECONDS: z.coerce.number().int().min(0).default(30),

  // Segurança entre serviços (Python Webhook + API Key opcional)
  WEBHOOK_SECRET: z.string().trim().default(''),
  INTERNAL_API_KEY: z.string().trim().default(''),

  // Rate limiting
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(60_000),
  RATE_LIMIT_MAX: z.coerce.number().int().min(10).default(240),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(5).default(30),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Configuração inválida de variáveis de ambiente:', parsed.error.format());
  process.exit(1);
}

const raw = parsed.data;
const isProduction = raw.NODE_ENV === 'production';

if (isProduction) {
  if (!raw.JWT_ACCESS_SECRET || raw.JWT_ACCESS_SECRET.length < 32) {
    console.error('❌ Em produção, JWT_ACCESS_SECRET é obrigatória e deve ter pelo menos 32 caracteres.');
    process.exit(1);
  }
  if (!raw.JWT_REFRESH_SECRET || raw.JWT_REFRESH_SECRET.length < 32) {
    console.error('❌ Em produção, JWT_REFRESH_SECRET é obrigatória e deve ter pelo menos 32 caracteres.');
    process.exit(1);
  }
  if (raw.JWT_ACCESS_SECRET === raw.JWT_REFRESH_SECRET) {
    console.error('❌ Em produção, JWT_ACCESS_SECRET e JWT_REFRESH_SECRET devem ser chaves distintas.');
    process.exit(1);
  }
}

const corsOrigins = raw.CORS_ALLOWED_ORIGINS.split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

if (isProduction) {
  if (corsOrigins.includes('*')) {
    console.error('❌ Em produção, CORS_ALLOWED_ORIGINS não pode conter wildcard (*).');
    process.exit(1);
  }
  if (!raw.INTERNAL_API_KEY) {
    console.warn('⚠️  [Segurança] INTERNAL_API_KEY não configurada em produção — cadastro de especialistas via Portal Web ficará bloqueado.');
  }
  if (!raw.WEBHOOK_SECRET) {
    console.warn('⚠️  [Segurança] WEBHOOK_SECRET não configurada em produção — POST /api/webhooks/media retornará 503.');
  }
  if (!/^https:\/\//i.test(raw.PUBLIC_MEDIA_BASE_URL)) {
    console.warn('⚠️  [Produção] PUBLIC_MEDIA_BASE_URL não usa HTTPS — o App Mobile em release aceita apenas URLs https://.');
  }
}

export const env = {
  ...raw,
  IS_PRODUCTION: isProduction,
  IS_TEST: raw.NODE_ENV === 'test',
  JWT_ACCESS_SECRET:
    raw.JWT_ACCESS_SECRET && raw.JWT_ACCESS_SECRET.length >= 16
      ? raw.JWT_ACCESS_SECRET
      : DEV_ACCESS_FALLBACK,
  JWT_REFRESH_SECRET:
    raw.JWT_REFRESH_SECRET && raw.JWT_REFRESH_SECRET.length >= 16
      ? raw.JWT_REFRESH_SECRET
      : DEV_REFRESH_FALLBACK,
  CORS_ORIGINS: corsOrigins,
  CDN_BASE_URL: raw.CDN_BASE_URL.replace(/\/+$/, ''),
  PUBLIC_MEDIA_BASE_URL: raw.PUBLIC_MEDIA_BASE_URL.replace(/\/+$/, ''),
} as const;
