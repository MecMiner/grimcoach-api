import type { NextFunction, Request, Response } from 'express';
import { AppError, BadRequestError } from '../errors/AppError.js';

const MAX_JSON_DEPTH = 12;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function assertSafeValue(value: unknown, depth = 0, path = 'body'): void {
  if (depth > MAX_JSON_DEPTH) {
    throw new BadRequestError(
      'Estrutura JSON excede a profundidade máxima permitida.',
      { path },
      'PAYLOAD_TOO_DEEP'
    );
  }

  if (value === null || typeof value !== 'object') {
    return;
  }

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      assertSafeValue(value[i], depth + 1, `${path}[${i}]`);
    }
    return;
  }

  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (FORBIDDEN_KEYS.has(key) || key.startsWith('$') || key.includes('\0')) {
      throw new BadRequestError(
        'Chave proibida detectada na requisição.',
        { field: key },
        'UNSAFE_INPUT_KEY'
      );
    }
    assertSafeValue(record[key], depth + 1, `${path}.${key}`);
  }
}

/**
 * Protege contra NoSQL Injection (operadores `$gt`, `$ne`, `$where`),
 * Prototype Pollution (`__proto__`, `constructor`, `prototype`), null bytes e JSON nesting DoS.
 */
export function sanitizeRequestInput(req: Request, _res: Response, next: NextFunction): void {
  try {
    if (req.body && typeof req.body === 'object') {
      assertSafeValue(req.body, 0, 'body');
    }
    if (req.query && typeof req.query === 'object') {
      assertSafeValue(req.query, 0, 'query');
    }
    if (req.params && typeof req.params === 'object') {
      assertSafeValue(req.params, 0, 'params');
    }
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Exige `Content-Type: application/json` em requisições de escrita com corpo não vazio,
 * bloqueando CSRF baseado em formulários HTML simples (`text/plain`, `application/x-www-form-urlencoded`).
 */
export function requireJsonContentType(req: Request, _res: Response, next: NextFunction): void {
  if (req.method !== 'POST' && req.method !== 'PUT' && req.method !== 'PATCH') {
    next();
    return;
  }

  const contentLength = Number(req.header('content-length') || '0');
  const hasTransferEncoding = Boolean(req.header('transfer-encoding'));
  if (contentLength === 0 && !hasTransferEncoding) {
    next();
    return;
  }

  const contentType = (req.header('content-type') || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    next(
      new AppError(
        'Content-Type não suportado. Envie requisições JSON com Content-Type: application/json.',
        415,
        'UNSUPPORTED_MEDIA_TYPE'
      )
    );
    return;
  }

  next();
}
