import { z } from 'zod';
import { AUTH_ROLES, DEVICE_PLATFORMS } from '../config/constants.js';

export const deviceInfoSchema = z
  .object({
    platform: z.enum(DEVICE_PLATFORMS).default('web'),
    appVersion: z.string().trim().max(40).default('1.0.0'),
    deviceId: z.string().trim().max(128).default(''),
  })
  .default({ platform: 'web', appVersion: '1.0.0', deviceId: '' });

export const loginSchema = z.object({
  email: z.string().trim().email('Informe um e-mail válido.').transform((v) => v.toLowerCase()),
  password: z.string().min(1, 'Informe sua senha.').max(128, 'Senha excede o tamanho máximo.'),
  deviceInfo: deviceInfoSchema.optional(),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Nome deve ter pelo menos 2 caracteres.').max(120),
  email: z.string().trim().email('Informe um e-mail válido.').transform((v) => v.toLowerCase()),
  password: z
    .string()
    .min(6, 'A senha deve ter pelo menos 6 caracteres.')
    .max(128, 'A senha deve ter no máximo 128 caracteres.'),
  institution: z.string().trim().max(120).optional().default(''),
  role: z.enum(AUTH_ROLES).optional(),
  deviceInfo: deviceInfoSchema.optional(),
});

export const refreshSchema = z.object({
  refreshToken: z.string().trim().min(10, 'refreshToken inválido.'),
});

export const logoutSchema = z.object({
  refreshToken: z.string().trim().optional(),
  allDevices: z.boolean().optional().default(false),
});

export const updateMeSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  institution: z.string().trim().max(120).optional(),
});
