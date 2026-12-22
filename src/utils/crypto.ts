import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { AuthRole } from '../config/constants.js';
import { env } from '../config/env.js';

const scryptAsync = promisify(crypto.scrypt);
const SCRYPT_KEY_LENGTH = 64;

export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: AuthRole;
  jti: string;
  iat: number;
  exp: number;
}

export async function hashPassword(plainPassword: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = (await scryptAsync(plainPassword, salt, SCRYPT_KEY_LENGTH)) as Buffer;
  return `scrypt$${salt}$${derivedKey.toString('hex')}`;
}

export async function verifyPassword(plainPassword: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, keyHex] = parts;
  if (!salt || !keyHex) return false;

  const derivedKey = (await scryptAsync(plainPassword, salt, SCRYPT_KEY_LENGTH)) as Buffer;
  const storedKey = Buffer.from(keyHex, 'hex');
  if (derivedKey.length !== storedKey.length) return false;
  return crypto.timingSafeEqual(derivedKey, storedKey);
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

function signHs256(signingInput: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(signingInput).digest('base64url');
}

export function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function signAccessToken(input: {
  sub: string;
  email: string;
  role: AuthRole;
  ttlSeconds?: number;
}): { token: string; expiresInSeconds: number; payload: AccessTokenPayload } {
  const nowSec = Math.floor(Date.now() / 1000);
  const ttlSeconds = input.ttlSeconds ?? env.JWT_ACCESS_TTL_SECONDS;
  const header = { alg: 'HS256', typ: 'JWT' };
  const payload: AccessTokenPayload = {
    sub: input.sub,
    email: input.email,
    role: input.role,
    jti: crypto.randomUUID(),
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = signHs256(`${encodedHeader}.${encodedPayload}`, env.JWT_ACCESS_SECRET);

  return {
    token: `${encodedHeader}.${encodedPayload}.${signature}`,
    expiresInSeconds: ttlSeconds,
    payload,
  };
}

export function verifyAccessToken(token: string): AccessTokenPayload | null {
  const segments = token.split('.');
  if (segments.length !== 3) return null;
  const [encodedHeader, encodedPayload, providedSig] = segments;
  if (!encodedHeader || !encodedPayload || !providedSig) return null;

  const expectedSig = signHs256(`${encodedHeader}.${encodedPayload}`, env.JWT_ACCESS_SECRET);
  if (!safeCompare(providedSig, expectedSig)) return null;

  try {
    const header = JSON.parse(base64UrlDecode(encodedHeader)) as { alg?: string; typ?: string };
    if (header.alg !== 'HS256') return null;

    const payload = JSON.parse(base64UrlDecode(encodedPayload)) as AccessTokenPayload;
    if (!payload.sub || !payload.email || !payload.role || typeof payload.exp !== 'number') {
      return null;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.exp <= nowSec) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

export function generateRefreshToken(): string {
  return `rt_${crypto.randomBytes(36).toString('hex')}`;
}

export function hashToken(token: string): string {
  return crypto
    .createHmac('sha256', env.JWT_REFRESH_SECRET)
    .update(token)
    .digest('hex');
}

export function generateAccessCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(4);
  let suffix = '';
  for (let i = 0; i < 4; i += 1) {
    suffix += alphabet[bytes[i]! % alphabet.length];
  }
  return `GRIM-${suffix}`;
}

export function generatePrefixedId(prefix: string): string {
  return `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
}

export function computeWeakEtag(payload: unknown): string {
  const digest = crypto
    .createHash('sha256')
    .update(JSON.stringify(payload))
    .digest('base64url')
    .slice(0, 24);
  return `W/"${digest}"`;
}
