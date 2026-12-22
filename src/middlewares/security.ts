import crypto from 'node:crypto';
import type { CorsOptions } from 'cors';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { TooManyRequestsError } from '../errors/AppError.js';
import { getClientIp } from './distributedRateLimit.js';

export function securityHeaders(req: Request, res: Response, next: NextFunction): void {
  const incomingId = req.header('x-request-id')?.trim();
  const requestId =
    incomingId && /^[a-zA-Z0-9._-]{4,64}$/.test(incomingId)
      ? incomingId
      : crypto.randomUUID();

  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');

  if (env.IS_PRODUCTION) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  }

  next();
}

export function noStoreCache(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  next();
}

export function buildCorsOptions(): CorsOptions {
  const allowAll = env.CORS_ORIGINS.includes('*');

  return {
    origin(origin, callback) {
      // Apps mobile nativos, curl e server-to-server não enviam header Origin
      if (!origin || allowAll) {
        callback(null, true);
        return;
      }

      const normalized = origin.replace(/\/+$/, '');
      if (env.CORS_ORIGINS.includes(normalized)) {
        callback(null, true);
        return;
      }

      if (!env.IS_PRODUCTION && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(normalized)) {
        callback(null, true);
        return;
      }

      callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-API-Key',
      'X-Webhook-Secret',
      'X-Request-Id',
      'If-None-Match',
    ],
    exposedHeaders: ['X-Request-Id', 'ETag', 'X-RateLimit-Limit', 'X-RateLimit-Remaining'],
    maxAge: 86400,
  };
}

interface RateBucket {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: {
  windowMs: number;
  max: number;
  keyPrefix: string;
}) {
  const buckets = new Map<string, RateBucket>();

  return (req: Request, res: Response, next: NextFunction): void => {
    if (env.IS_TEST) {
      next();
      return;
    }

    const now = Date.now();
    // Limpeza oportunista para evitar crescimento infinito de memória
    if (buckets.size > 5000) {
      for (const [k, v] of buckets.entries()) {
        if (v.resetAt <= now) buckets.delete(k);
      }
    }

    const clientIp = getClientIp(req);
    const key = `${options.keyPrefix}:${clientIp}`;
    let bucket = buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + options.windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;

    const remaining = Math.max(0, options.max - bucket.count);
    res.setHeader('X-RateLimit-Limit', String(options.max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)));

    if (bucket.count > options.max) {
      next(new TooManyRequestsError());
      return;
    }

    next();
  };
}
