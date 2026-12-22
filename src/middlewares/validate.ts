import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { BadRequestError } from '../errors/AppError.js';

function formatZodIssues(error: z.ZodError) {
  return error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
    code: issue.code,
  }));
}

export function validateBody<T extends z.ZodTypeAny>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      next(new BadRequestError('Dados do corpo da requisição inválidos.', formatZodIssues(result.error), 'VALIDATION_ERROR'));
      return;
    }
    req.body = result.data;
    next();
  };
}

export function validateQuery<T extends z.ZodTypeAny>(schema: T) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      next(new BadRequestError('Parâmetros de consulta inválidos.', formatZodIssues(result.error), 'VALIDATION_ERROR'));
      return;
    }
    res.locals.validatedQuery = result.data;
    next();
  };
}

export function validateParams<T extends z.ZodTypeAny>(schema: T) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      next(new BadRequestError('Parâmetros de rota inválidos.', formatZodIssues(result.error), 'VALIDATION_ERROR'));
      return;
    }
    res.locals.validatedParams = result.data;
    next();
  };
}
