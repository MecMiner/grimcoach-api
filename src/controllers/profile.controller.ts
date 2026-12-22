import type { Request, Response } from 'express';
import { UnauthorizedError } from '../errors/AppError.js';
import * as profileService from '../services/profile.service.js';

export async function listProfilesController(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new UnauthorizedError();
  const profiles = await profileService.listProfilesForUser(req.user);
  res.status(200).json({ profiles });
}

export async function createProfileController(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new UnauthorizedError();
  const profile = await profileService.createChildProfile(req.user, req.body);
  res.status(201).json(profile);
}

export async function linkProfileController(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new UnauthorizedError();
  const { accessCode } = req.body as { accessCode: string };
  const result = await profileService.linkChildProfileByCode(req.user, accessCode);
  res.status(200).json(result);
}

export async function getProfileController(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new UnauthorizedError();
  const { profileId } = res.locals.validatedParams as { profileId: string };
  const profile = await profileService.getAuthorizedProfile(profileId, req.user);
  res.status(200).json(profileService.serializeChildProfile(profile));
}

export async function updateProfileController(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new UnauthorizedError();
  const { profileId } = res.locals.validatedParams as { profileId: string };
  const updated = await profileService.updateChildProfile(profileId, req.user, req.body);
  res.status(200).json(updated);
}

export async function purchaseItemController(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new UnauthorizedError();
  const { profileId } = res.locals.validatedParams as { profileId: string };
  const profile = await profileService.getAuthorizedProfile(profileId, req.user);
  const result = await profileService.purchaseShopItem(profile, req.body);

  res.status(result.duplicate ? 200 : 201).json({
    success: true,
    duplicate: result.duplicate,
    itemId: result.itemId,
    priceCharged: result.priceCharged,
    serverProfileSnapshot: profileService.buildServerProfileSnapshot(result.profile),
  });
}

export async function createAssessmentController(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new UnauthorizedError();
  const { profileId } = res.locals.validatedParams as { profileId: string };
  const profile = await profileService.getAuthorizedProfile(profileId, req.user);
  const result = await profileService.recordClinicalAssessment(profile, req.body);

  res.status(result.duplicate ? 200 : 201).json({
    saved: true,
    duplicate: result.duplicate,
    assessment: result.assessment,
    serverProfileSnapshot: profileService.buildServerProfileSnapshot(result.profile),
  });
}

export async function listAssessmentsController(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new UnauthorizedError();
  const { profileId } = res.locals.validatedParams as { profileId: string };
  const items = await profileService.listProfileAssessments(profileId, req.user);
  res.status(200).json({ profileId, items });
}

export async function createSessionController(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new UnauthorizedError();
  const { profileId } = res.locals.validatedParams as { profileId: string };
  const profile = await profileService.getAuthorizedProfile(profileId, req.user);
  const result = await profileService.recordGameSession(profile, req.body);

  res.status(result.duplicate ? 200 : 201).json({
    saved: true,
    duplicate: result.duplicate,
    session: result.session,
    serverProfileSnapshot: profileService.buildServerProfileSnapshot(result.profile),
  });
}

export async function listSessionsController(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new UnauthorizedError();
  const { profileId } = res.locals.validatedParams as { profileId: string };
  const rawLimit = Number(req.query.limit ?? 50);
  const items = await profileService.listProfileSessions(
    profileId,
    req.user,
    Number.isFinite(rawLimit) ? rawLimit : 50
  );
  res.status(200).json({ profileId, items });
}
