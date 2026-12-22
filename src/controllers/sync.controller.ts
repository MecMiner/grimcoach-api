import type { Request, Response } from 'express';
import { UnauthorizedError } from '../errors/AppError.js';
import * as syncService from '../services/sync.service.js';

export async function syncBatchController(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new UnauthorizedError();
  const result = await syncService.processSyncBatch(req.user, req.body);
  res.status(200).json(result);
}
