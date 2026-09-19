// src/config/env.ts
import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3333),
  MONGO_URI: z
    .string()
    .regex(/^mongodb(\+srv)?:\/\/.+/, {
      message: 'MONGO_URI deve iniciar com mongodb:// ou mongodb+srv://',
    }),
});

const _env = envSchema.safeParse(process.env);

if (!_env.success) {
  console.error('❌ Configuração inválida de variáveis de ambiente:', _env.error.format());
  process.exit(1);
}

export const env = _env.data;