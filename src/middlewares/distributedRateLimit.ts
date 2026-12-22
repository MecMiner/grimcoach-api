import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { isDatabaseConnected } from '../config/database.js';
import { env } from '../config/env.js';
import { TooManyRequestsError } from '../errors/AppError.js';
import { RateLimitBucketModel } from '../models/RateLimitBucket.js';

function hashKeySegment(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 24);
}

export function getClientIp(req: Request): string {
  const vercelForwarded = req.header('x-vercel-forwarded-for')?.split(',')[0]?.trim();
  if (vercelForwarded) return vercelForwarded;

  const forwarded = req.header('x-forwarded-for')?.split(',')[0]?.trim();
  if (forwarded && (env.TRUST_PROXY || process.env.VERCEL === '1')) {
    return forwarded;
  }

  return req.ip || req.socket.remoteAddress || 'unknown';
}

/**
 * Rate limiter distribuído respaldado por MongoDB (janela fixa com TTL automático),
 * garantindo proteção real contra brute-force entre múltiplas instâncias Vercel Serverless.
 */
export function createDistributedRateLimiter(options: {
  keyPrefix: string;
  windowSeconds: number;
  max: number;
  keyExtractor?: (req: Request) => string;
  skipInTest?: boolean;
}) {
  const skipInTest = options.skipInTest ?? true;

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (env.IS_TEST && skipInTest) {
      next();
      return;
    }

    if (!isDatabaseConnected()) {
      next();
      return;
    }

    const windowMs = options.windowSeconds * 1000;
    const windowSlot = Math.floor(Date.now() / windowMs);
    const expiresAt = new Date((windowSlot + 1) * windowMs + 5000);
    const subject = options.keyExtractor ? options.keyExtractor(req) : getClientIp(req);
    const bucketKey = `${options.keyPrefix}:${windowSlot}:${hashKeySegment(subject)}`;

    try {
      const bucket = await RateLimitBucketModel.findOneAndUpdate(
        { key: bucketKey },
        {
          $inc: { count: 1 },
          $setOnInsert: { expiresAt },
        },
        { upsert: true, returnDocument: 'after' }
      ).lean();

      const count = bucket?.count ?? 1;
      const remaining = Math.max(0, options.max - count);
      const retryAfterSeconds = Math.max(1, Math.ceil((expiresAt.getTime() - Date.now()) / 1000));

      res.setHeader('X-RateLimit-Limit', String(options.max));
      res.setHeader('X-RateLimit-Remaining', String(remaining));
      res.setHeader('X-RateLimit-Reset', String(Math.ceil(expiresAt.getTime() / 1000)));

      if (count > options.max) {
        res.setHeader('Retry-After', String(retryAfterSeconds));
        next(new TooManyRequestsError());
        return;
      }

      next();
    } catch {
      // Fail-open controlado se o MongoDB tiver oscilação momentânea (L1 em memória continua ativo)
      next();
    }
  };
}
