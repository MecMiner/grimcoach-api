import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { AppError, NotFoundError } from '../errors/AppError.js';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new NotFoundError(`Rota não encontrada: ${req.method} ${req.originalUrl}`, 'ROUTE_NOT_FOUND'));
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const requestId = req.requestId;

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.message,
      message: err.message,
      code: err.code,
      ...(err.details !== undefined ? { details: err.details } : {}),
      requestId,
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Erro de validação nos dados enviados.',
      message: 'Erro de validação nos dados enviados.',
      code: 'VALIDATION_ERROR',
      details: err.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
        code: issue.code,
      })),
      requestId,
    });
    return;
  }

  if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
    res.status(400).json({
      error: 'JSON malformado no corpo da requisição.',
      message: 'JSON malformado no corpo da requisição.',
      code: 'INVALID_JSON',
      requestId,
    });
    return;
  }

  if (err instanceof mongoose.Error.ValidationError) {
    res.status(400).json({
      error: 'Falha na validação dos dados no banco.',
      message: 'Falha na validação dos dados no banco.',
      code: 'DB_VALIDATION_ERROR',
      details: Object.values(err.errors).map((e) => ({
        path: e.path,
        message: e.message,
      })),
      requestId,
    });
    return;
  }

  if (err instanceof mongoose.Error.CastError) {
    res.status(400).json({
      error: `Identificador inválido para o campo '${err.path}'.`,
      message: `Identificador inválido para o campo '${err.path}'.`,
      code: 'INVALID_IDENTIFIER',
      requestId,
    });
    return;
  }

  const mongoErr = err as { code?: number; keyValue?: Record<string, unknown> };
  if (mongoErr && mongoErr.code === 11000) {
    res.status(409).json({
      error: 'Registro duplicado já existente.',
      message: 'Registro duplicado já existente.',
      code: 'DUPLICATE_KEY',
      details: mongoErr.keyValue,
      requestId,
    });
    return;
  }

  console.error('[grimcoach-api] Erro interno não tratado:', {
    requestId,
    method: req.method,
    path: req.originalUrl,
    error: err,
  });

  res.status(500).json({
    error: env.IS_PRODUCTION
      ? 'Erro interno do servidor.'
      : err instanceof Error
        ? err.message
        : 'Erro interno do servidor.',
    message: env.IS_PRODUCTION
      ? 'Erro interno do servidor.'
      : err instanceof Error
        ? err.message
        : 'Erro interno do servidor.',
    code: 'INTERNAL_SERVER_ERROR',
    requestId,
  });
}
