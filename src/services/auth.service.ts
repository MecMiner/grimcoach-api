import crypto from 'node:crypto';
import { type AuthRole, type DevicePlatform } from '../config/constants.js';
import { env } from '../config/env.js';
import { ConflictError, NotFoundError, UnauthorizedError } from '../errors/AppError.js';
import { ChildProfileModel, type IChildProfile } from '../models/ChildProfile.js';
import { GuardianModel, type IGuardian } from '../models/Guardian.js';
import { RefreshTokenModel } from '../models/RefreshToken.js';
import {
  generatePrefixedId,
  generateRefreshToken,
  hashPassword,
  hashToken,
  signAccessToken,
  verifyPassword,
} from '../utils/crypto.js';

export interface LinkedProfileSummary {
  id: string;
  accessCode: string;
  name: string;
  nickname: string;
  avatarIcon: string;
}

export interface AuthGuardianDto {
  id: string;
  name: string;
  email: string;
  role: AuthRole;
  institution?: string;
}

export interface AuthSessionResponse {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
  guardian: AuthGuardianDto;
  linkedProfiles: LinkedProfileSummary[];
}

function serializeGuardian(doc: IGuardian): AuthGuardianDto {
  return {
    id: doc.guardianId,
    name: doc.name,
    email: doc.email,
    role: doc.role,
    ...(doc.institution ? { institution: doc.institution } : {}),
  };
}

export function serializeLinkedProfileSummary(doc: Pick<IChildProfile, 'id' | 'accessCode' | 'name' | 'nickname' | 'avatarIcon'>): LinkedProfileSummary {
  return {
    id: doc.id,
    accessCode: doc.accessCode,
    name: doc.name,
    nickname: doc.nickname || doc.name,
    avatarIcon: doc.avatarIcon || '🦁',
  };
}

export async function getLinkedProfilesForGuardian(guardianId: string): Promise<LinkedProfileSummary[]> {
  const profiles = await ChildProfileModel.find({
    $or: [{ guardianId }, { linkedGuardianIds: guardianId }],
  })
    .select('id accessCode name nickname avatarIcon')
    .sort({ createdAt: 1 })
    .lean();

  return profiles.map(serializeLinkedProfileSummary);
}

async function issueSessionTokens(
  guardian: IGuardian,
  deviceInfo: { platform: DevicePlatform; appVersion?: string; deviceId?: string },
  existingFamilyId?: string
): Promise<{ accessToken: string; refreshToken: string; expiresInSeconds: number; refreshTokenHash: string }> {
  const { token: accessToken, expiresInSeconds } = signAccessToken({
    sub: guardian.guardianId,
    email: guardian.email,
    role: guardian.role,
  });

  const refreshToken = generateRefreshToken();
  const refreshTokenHash = hashToken(refreshToken);
  const familyId = existingFamilyId ?? crypto.randomUUID();
  const expiresAt = new Date(Date.now() + env.JWT_REFRESH_TTL_SECONDS * 1000);

  await RefreshTokenModel.create({
    tokenHash: refreshTokenHash,
    familyId,
    guardianId: guardian.guardianId,
    deviceInfo: {
      platform: deviceInfo.platform,
      appVersion: deviceInfo.appVersion ?? '1.0.0',
      deviceId: deviceInfo.deviceId ?? '',
    },
    expiresAt,
  });

  return { accessToken, refreshToken, expiresInSeconds, refreshTokenHash };
}

export async function registerGuardian(input: {
  name: string;
  email: string;
  password: string;
  institution?: string;
  role: AuthRole;
  deviceInfo: { platform: DevicePlatform; appVersion?: string; deviceId?: string };
}): Promise<AuthSessionResponse> {
  const existing = await GuardianModel.findOne({ email: input.email }).lean();
  if (existing) {
    throw new ConflictError('Já existe uma conta cadastrada com este e-mail.', undefined, 'EMAIL_ALREADY_EXISTS');
  }

  const passwordHash = await hashPassword(input.password);
  const guardian = await GuardianModel.create({
    guardianId: generatePrefixedId('guard'),
    name: input.name,
    email: input.email,
    passwordHash,
    role: input.role,
    institution: input.institution ?? '',
    active: true,
    lastLoginAt: new Date(),
  });

  const tokens = await issueSessionTokens(guardian, input.deviceInfo);

  return {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    expiresInSeconds: tokens.expiresInSeconds,
    guardian: serializeGuardian(guardian),
    linkedProfiles: [],
  };
}

const DUMMY_PASSWORD_HASH =
  'scrypt$00112233445566778899aabbccddeeff$' + '0'.repeat(128);

export async function loginGuardian(input: {
  email: string;
  password: string;
  deviceInfo: { platform: DevicePlatform; appVersion?: string; deviceId?: string };
}): Promise<AuthSessionResponse> {
  const guardian = await GuardianModel.findOne({ email: input.email }).select('+passwordHash');

  if (!guardian || !guardian.active) {
    // Executa scrypt fictício para manter tempo de resposta constante (previne enumeração de e-mail)
    await verifyPassword(input.password, DUMMY_PASSWORD_HASH);
    throw new UnauthorizedError('E-mail ou senha inválidos.', 'INVALID_CREDENTIALS');
  }

  const valid = await verifyPassword(input.password, guardian.passwordHash);
  if (!valid) {
    throw new UnauthorizedError('E-mail ou senha inválidos.', 'INVALID_CREDENTIALS');
  }

  guardian.lastLoginAt = new Date();
  await guardian.save();

  const [tokens, linkedProfiles] = await Promise.all([
    issueSessionTokens(guardian, input.deviceInfo),
    getLinkedProfilesForGuardian(guardian.guardianId),
  ]);

  return {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    expiresInSeconds: tokens.expiresInSeconds,
    guardian: serializeGuardian(guardian),
    linkedProfiles,
  };
}

export async function refreshSession(refreshToken: string): Promise<{
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
}> {
  const tokenHash = hashToken(refreshToken);
  const stored = await RefreshTokenModel.findOne({ tokenHash });

  if (!stored) {
    throw new UnauthorizedError('Refresh token inválido ou expirado.', 'INVALID_REFRESH_TOKEN');
  }

  // Proteção contra reuso de refresh token já rotacionado (token theft detection)
  if (stored.revokedAt) {
    await RefreshTokenModel.updateMany(
      { familyId: stored.familyId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    throw new UnauthorizedError(
      'Sessão revogada por segurança (reuso de token detectado). Faça login novamente.',
      'REFRESH_TOKEN_REUSED'
    );
  }

  if (stored.expiresAt.getTime() <= Date.now()) {
    stored.revokedAt = new Date();
    await stored.save();
    throw new UnauthorizedError('Refresh token expirado. Faça login novamente.', 'REFRESH_TOKEN_EXPIRED');
  }

  const guardian = await GuardianModel.findOne({ guardianId: stored.guardianId, active: true });
  if (!guardian) {
    stored.revokedAt = new Date();
    await stored.save();
    throw new UnauthorizedError('Conta não encontrada ou inativa.', 'ACCOUNT_INACTIVE');
  }

  const rotated = await issueSessionTokens(
    guardian,
    {
      platform: stored.deviceInfo?.platform ?? 'web',
      appVersion: stored.deviceInfo?.appVersion,
      deviceId: stored.deviceInfo?.deviceId,
    },
    stored.familyId
  );

  stored.revokedAt = new Date();
  stored.replacedByTokenHash = rotated.refreshTokenHash;
  await stored.save();

  return {
    accessToken: rotated.accessToken,
    refreshToken: rotated.refreshToken,
    expiresInSeconds: rotated.expiresInSeconds,
  };
}

export async function logoutSession(input: {
  refreshToken?: string;
  guardianId?: string;
  allDevices?: boolean;
}): Promise<void> {
  const now = new Date();

  if (input.allDevices && input.guardianId) {
    await RefreshTokenModel.updateMany(
      { guardianId: input.guardianId, revokedAt: null },
      { $set: { revokedAt: now } }
    );
    return;
  }

  if (input.refreshToken) {
    const tokenHash = hashToken(input.refreshToken);
    await RefreshTokenModel.updateOne(
      { tokenHash, revokedAt: null },
      { $set: { revokedAt: now } }
    );
  }
}

export async function getGuardianMe(guardianId: string): Promise<{
  guardian: AuthGuardianDto;
  linkedProfiles: LinkedProfileSummary[];
}> {
  const guardian = await GuardianModel.findOne({ guardianId, active: true });
  if (!guardian) {
    throw new NotFoundError('Usuário autenticado não encontrado.', 'GUARDIAN_NOT_FOUND');
  }

  const linkedProfiles = await getLinkedProfilesForGuardian(guardianId);
  return {
    guardian: serializeGuardian(guardian),
    linkedProfiles,
  };
}

export async function updateGuardianMe(
  guardianId: string,
  updates: { name?: string; institution?: string }
): Promise<{
  guardian: AuthGuardianDto;
  linkedProfiles: LinkedProfileSummary[];
}> {
  const updateSet: Record<string, unknown> = {};
  if (updates.name !== undefined) updateSet.name = updates.name;
  if (updates.institution !== undefined) updateSet.institution = updates.institution;

  const guardian = await GuardianModel.findOneAndUpdate(
    { guardianId, active: true },
    { $set: updateSet },
    { returnDocument: 'after' }
  );

  if (!guardian) {
    throw new NotFoundError('Usuário autenticado não encontrado.', 'GUARDIAN_NOT_FOUND');
  }

  const linkedProfiles = await getLinkedProfilesForGuardian(guardianId);
  return {
    guardian: serializeGuardian(guardian),
    linkedProfiles,
  };
}
