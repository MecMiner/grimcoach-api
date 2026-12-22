import type { NextFunction, Request, Response } from 'express';
import { AuthRole } from '../config/constants.js';
import { env } from '../config/env.js';
import {
  ForbiddenError,
  ServiceUnavailableError,
  UnauthorizedError,
} from '../errors/AppError.js';
import { safeCompare, verifyAccessToken } from '../utils/crypto.js';

function extractBearerToken(req: Request): string | null {
  const authHeader = req.header('authorization');
  if (!authHeader) return null;
  const [scheme, token] = authHeader.split(' ');
  if (!scheme || scheme.toLowerCase() !== 'bearer' || !token) {
    return null;
  }
  return token.trim();
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    next(new UnauthorizedError('Token de autenticação ausente. Envie Authorization: Bearer <token>.'));
    return;
  }

  const payload = verifyAccessToken(token);
  if (!payload) {
    next(new UnauthorizedError('Token de acesso inválido ou expirado.'));
    return;
  }

  req.user = {
    id: payload.sub,
    email: payload.email,
    role: payload.role,
    jti: payload.jti,
  };

  next();
}

export function optionalAuthenticate(req: Request, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (token) {
    const payload = verifyAccessToken(token);
    if (payload) {
      req.user = {
        id: payload.sub,
        email: payload.email,
        role: payload.role,
        jti: payload.jti,
      };
    }
  }
  next();
}

export function requireRole(...allowedRoles: AuthRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError());
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(new ForbiddenError('Perfil sem permissão para executar esta ação.'));
      return;
    }
    next();
  };
}

export function verifyWebhookSecret(req: Request, _res: Response, next: NextFunction): void {
  if (!env.WEBHOOK_SECRET) {
    if (env.IS_PRODUCTION) {
      next(
        new ServiceUnavailableError(
          'WEBHOOK_SECRET não configurada no servidor em produção.',
          'WEBHOOK_NOT_CONFIGURED'
        )
      );
      return;
    }
    // Modo transição em desenvolvimento local
    next();
    return;
  }

  const provided = req.header('x-webhook-secret')?.trim() ?? '';
  if (!provided || !safeCompare(provided, env.WEBHOOK_SECRET)) {
    next(new UnauthorizedError('Header X-Webhook-Secret ausente ou inválido.', 'INVALID_WEBHOOK_SECRET'));
    return;
  }

  next();
}

export function hasValidInternalApiKey(req: Request): boolean {
  if (!env.INTERNAL_API_KEY) return false;
  const provided = req.header('x-api-key')?.trim() ?? '';
  return Boolean(provided) && safeCompare(provided, env.INTERNAL_API_KEY);
}
