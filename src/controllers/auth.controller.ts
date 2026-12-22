import type { Request, Response } from 'express';
import { type AuthRole } from '../config/constants.js';
import { ForbiddenError, UnauthorizedError } from '../errors/AppError.js';
import { hasValidInternalApiKey } from '../middlewares/auth.js';
import * as authService from '../services/auth.service.js';

export async function registerController(req: Request, res: Response): Promise<void> {
  const body = req.body as {
    name: string;
    email: string;
    password: string;
    institution?: string;
    role?: AuthRole;
    deviceInfo?: { platform: 'android' | 'ios' | 'web'; appVersion?: string; deviceId?: string };
  };

  let requestedRole: AuthRole = 'parent';
  if (body.role && body.role !== 'parent') {
    const canAssignPrivilegedRole = req.user?.role === 'admin' || hasValidInternalApiKey(req);
    if (!canAssignPrivilegedRole) {
      throw new ForbiddenError(
        'A criação de contas specialist/admin requer autenticação administrativa ou X-API-Key válida.'
      );
    }
    requestedRole = body.role;
  }

  const result = await authService.registerGuardian({
    name: body.name,
    email: body.email,
    password: body.password,
    institution: body.institution,
    role: requestedRole,
    deviceInfo: body.deviceInfo ?? { platform: 'web', appVersion: '1.0.0', deviceId: '' },
  });

  res.status(201).json(result);
}

export async function loginController(req: Request, res: Response): Promise<void> {
  const body = req.body as {
    email: string;
    password: string;
    deviceInfo?: { platform: 'android' | 'ios' | 'web'; appVersion?: string; deviceId?: string };
  };

  const result = await authService.loginGuardian({
    email: body.email,
    password: body.password,
    deviceInfo: body.deviceInfo ?? { platform: 'web', appVersion: '1.0.0', deviceId: '' },
  });

  res.status(200).json(result);
}

export async function refreshController(req: Request, res: Response): Promise<void> {
  const { refreshToken } = req.body as { refreshToken: string };
  const result = await authService.refreshSession(refreshToken);
  res.status(200).json(result);
}

export async function logoutController(req: Request, res: Response): Promise<void> {
  const { refreshToken, allDevices } = req.body as {
    refreshToken?: string;
    allDevices?: boolean;
  };

  await authService.logoutSession({
    refreshToken,
    guardianId: req.user?.id,
    allDevices,
  });

  res.status(200).json({ ok: true });
}

export async function meController(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new UnauthorizedError();
  }
  const result = await authService.getGuardianMe(req.user.id);
  res.status(200).json(result);
}

export async function updateMeController(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new UnauthorizedError();
  }
  const updates = req.body as { name?: string; institution?: string };
  const result = await authService.updateGuardianMe(req.user.id, updates);
  res.status(200).json(result);
}
